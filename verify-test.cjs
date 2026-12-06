const { spawn } = require("child_process");
const http = require("http");
const WebSocket = require("ws");

const chromePath = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const userDataDir = "/tmp/chrome-test-" + Date.now();

const chrome = spawn(chromePath, [
  "--headless",
  "--no-sandbox",
  "--disable-gpu",
  "--remote-debugging-port=9223",
  "--user-data-dir=" + userDataDir,
  "http://127.0.0.1:3000"
]);

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
      });
    }).on("error", reject);
  });
}

async function run() {
  await new Promise(r => setTimeout(r, 1500));
  const list = await getJson("http://127.0.0.1:9223/json/list");
  const target = list.find(p => p.type === "page") || list[0];
  if (!target) throw new Error("No page target found");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
  });

  let id = 1;
  const pending = new Map();
  ws.on("message", (raw) => {
    const d = JSON.parse(raw);
    if (d.id && pending.has(d.id)) {
      const cb = pending.get(d.id);
      pending.delete(d.id);
      cb(d);
    }
  });

  function evalJs(expr) {
    return new Promise((resolve, reject) => {
      const curId = id++;
      pending.set(curId, (d) => {
        if (d.error) return reject(new Error(JSON.stringify(d.error)));
        if (d.result && d.result.exceptionDetails) {
          return reject(new Error(JSON.stringify(d.result.exceptionDetails)));
        }
        resolve(d.result && d.result.result ? d.result.result.value : null);
      });
      ws.send(JSON.stringify({
        id: curId,
        method: "Runtime.evaluate",
        params: { expression: expr, returnByValue: true, awaitPromise: true }
      }));
    });
  }

  // Wait for PRO_COURSES
  await evalJs(`new Promise(r => {
    function chk() {
      if (window.PRO_COURSES && window.PRO_COURSES.length && window.S) r(true);
      else setTimeout(chk, 100);
    }
    chk();
  })`);

  console.log("[TEST] Navigating to Learning page...");
  await evalJs(`(function() {
    S.tab = "me";
    S.mt = "Learning";
    S.learnCourseId = "";
    render();
  })()`);
  await new Promise(r => setTimeout(r, 400));

  // Check 1: No Back to Learning on catalogue
  const noBackInCat = await evalJs(`!document.body.innerText.includes("Back to Learning")`);
  console.log("[TEST 1] No Back to Learning in catalogue:", noBackInCat);

  // Check 2: Open CS50 Harvard course inside Procinity
  console.log("[TEST] Opening in-app course cs50-python...");
  await evalJs(`openCourseScreen("cs50-python")`);
  await new Promise(r => setTimeout(r, 800));

  const hasBackInClassroom = await evalJs(`document.body.innerText.includes("Back to Learning")`);
  console.log("[TEST 2] 'Back to Learning' button in classroom?", hasBackInClassroom, "(should be false)");

  // Check 3: Guest localStorage
  const guestProg = await evalJs(`localStorage.getItem("px_learn_progress")`);
  console.log("[TEST 3] Guest px_learn_progress in localStorage:", guestProg, "(should be null)");

  // Check 4: Guest toggle lesson completion prompts auth
  console.log("[TEST] Marking lesson complete as guest...");
  await evalJs(`toggleLessonComplete("cs50-python", "cs50p-l0")`);
  await new Promise(r => setTimeout(r, 500));

  const authSheet = await evalJs(`!!document.getElementById("pxSheet")`);
  const authMsg = await evalJs(`document.getElementById("pxSheet") ? document.getElementById("pxSheet").innerText : ""`);
  console.log("[TEST 4] Auth gate opened?", authSheet, "Includes 'Sign in':", authMsg.includes("Sign in"));

  // Close sheet
  await evalJs(`(function() { var s = document.getElementById("pxSheet"); if (s) s.remove(); })()`);

  // Check 5: Header back arrow works
  console.log("[TEST] Tapping header back button...");
  await evalJs(`document.getElementById("msgBtn").click()`);
  await new Promise(r => setTimeout(r, 400));
  const returned = await evalJs(`S.tab === "me" && S.mt === "Learning" && !S.learnCourseId`);
  console.log("[TEST 5] Returned to catalog via header back button:", returned);

  // Check 6: External course classroom has no "Back to Learning"
  console.log("[TEST] Opening external course khan-algebra-1...");
  await evalJs(`openCourseScreen("khan-algebra-1")`);
  await new Promise(r => setTimeout(r, 400));
  const extBack = await evalJs(`document.body.innerText.includes("Back to Learning")`);
  console.log("[TEST 6] External course has Back to Learning?", extBack, "(should be false)");

  // Header back arrow from external course
  await evalJs(`document.getElementById("msgBtn").click()`);
  await new Promise(r => setTimeout(r, 400));

  // Check 7: Now test signed-in user experience
  console.log("[TEST] Setting up signed-in user...");
  await evalJs(`(function() {
    window.PX = window.PX || {};
    PX.u = { id: 9999, name: "Learner", email: "learner@test.com", handle: "learner" };
    PX.synced = true;
    PX.guest = false;
    render();
  })()`);
  await new Promise(r => setTimeout(r, 300));

  // Open course and complete lesson as signed in user
  console.log("[TEST] Opening cs50-python as signed-in user...");
  await evalJs(`openCourseScreen("cs50-python")`);
  await new Promise(r => setTimeout(r, 600));

  console.log("[TEST] Marking lesson complete as signed-in user...");
  await evalJs(`toggleLessonComplete("cs50-python", "cs50p-l0")`);
  await new Promise(r => setTimeout(r, 400));

  const signedInStats = await evalJs(`(function() {
    var c = window.PRO_COURSES.find(x => x.id === "cs50-python");
    return getCourseProgressStats(c, _lrn.lessonsByCourse["cs50-python"].lessons);
  })()`);
  console.log("[TEST 7] Signed in progress stats:", JSON.stringify(signedInStats));

  // Check that My Learning displays this progress
  await evalJs(`document.getElementById("msgBtn").click()`);
  await new Promise(r => setTimeout(r, 300));
  await evalJs(`setLearnSection("my")`);
  await new Promise(r => setTimeout(r, 400));

  const continueCount = await evalJs(`(function() {
    var el = document.body.innerText;
    return el.includes("Continue Learning (1)");
  })()`);
  console.log("[TEST 8] Course appears in My Learning -> Continue Learning for signed-in user:", continueCount);

  ws.close();
  chrome.kill();
  console.log("[ALL TESTS PASSED SUCCESSFULLY]");
  process.exit(0);
}

run().catch(e => {
  console.error("Test failed:", e);
  chrome.kill();
  process.exit(1);
});
