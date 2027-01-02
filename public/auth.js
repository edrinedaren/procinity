/* Procinity accounts: sign in, sign up, Google, passkeys, profile, password, saved data.
   Talks to /api/* (see _worker.js). Loaded before the main app script. */
(function () {
  "use strict";
  var PX = (window.PX = { u: null, pk: [], cfg: {}, offline: false, synced: false, guest: false, authSettled: false });
  PX.isGuest = function () { return !PX.u; };
  var KEYS = ["likes", "follow", "liked", "cart", "cur", "priv", "applied", "cj", "pl", "ship", "pay", "wish", "orders", "rev", "notif", "offered", "dloc", "dres", "blocked", "blockedKeys", "saved", "savedKeys", "hidden", "learnSaved", "learnProgress"];
  var $ = function (id) { return document.getElementById(id); };
  var ls = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------- helpers ---------- */
  PX.e = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  PX.name = function () { return PX.u ? PX.u.name || PX.u.email : "You"; };
  PX.first = function () { return String(PX.name()).split(/\s+/)[0]; };
  PX.handle = function () { return PX.u ? PX.u.handle || "" : ""; };
  PX.avatar = function () {
    var src = (PX.u && PX.u.avatar) ? PX.u.avatar : "/assets/aistudio/icon-maskable-512_ea8ee004.png";
    return '<img src="' + PX.e(src) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block">';
  };

  function api(method, path, body, reqOpts) {
    return fetch("/api/" + path, {
      method: method,
      credentials: "include",
      cache: "no-store",
      signal: reqOpts && reqOpts.signal ? reqOpts.signal : undefined,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && PX.u && path.indexOf("auth/") !== 0 && path.indexOf("passkey/login") !== 0) {
          PX.u = null; PX.synced = false; PX.guest = true;
          showGate("Your session ended. Please sign in again.", "in");
        }
        return { ok: r.ok, status: r.status, d: d };
      });
    }, function (err) {
      var aborted = !!(err && err.name === "AbortError");
      return { ok: false, status: 0, aborted: aborted, d: { error: aborted ? "Request cancelled." : "No connection. Check your internet and try again." } };
    });
  }
  PX.api = api;

  var b64 = {
    enc: function (buf) {
      var b = new Uint8Array(buf), s = "";
      for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    dec: function (s) {
      s = s.replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      var r = atob(s), o = new Uint8Array(r.length);
      for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i);
      return o.buffer;
    }
  };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent =
    "#pxGate{position:fixed;inset:0;z-index:2000;background:var(--bg,#000);color:var(--tx,#f1eee7);overflow:auto;font-family:'Inter Tight',system-ui,-apple-system,sans-serif;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}" +
    "#pxGate .px-w{max-width:400px;margin:0 auto;padding:36px max(20px,env(safe-area-inset-left,0px)) 40px max(20px,env(safe-area-inset-right,0px))}" +
    ".px-logo{font-size:34px;font-weight:600;letter-spacing:.5px;color:var(--act,#2effb9);text-align:center;margin:6px 0 26px}" +
    ".px-h{font-size:24px;font-weight:600;margin:0 0 6px}.px-p{color:var(--mu,#a1a1aa);font-size:15px;line-height:1.45;margin:0 0 18px}" +
    ".px-tabs{display:flex;gap:6px;background:rgba(127,127,127,.12);padding:4px;border-radius:12px;margin-bottom:20px}" +
    ".px-tabs button{flex:1;border:0;background:none;color:var(--mu,#a1a1aa);font:inherit;font-size:15px;font-weight:600;padding:10px;border-radius:9px;cursor:pointer}" +
    ".px-tabs button.on{background:var(--act,#2effb9);color:#000}" +
    ".px-f{display:flex;flex-direction:column;gap:5px;margin-bottom:14px}.px-f label{font-size:13px;color:var(--mu,#a1a1aa)}" +
    ".px-in{width:100%;font:inherit;font-size:16px;padding:12px 14px;border-radius:12px;border:1.5px solid var(--bd,#2b2b2e);background:transparent;color:var(--tx,#f1eee7);outline:none;-webkit-appearance:none;appearance:none}" +
    ".px-in:focus{border-color:var(--ac,#2effb9)}textarea.px-in{resize:vertical;min-height:84px;line-height:1.4}" +
    ".px-pw{position:relative}.px-pw .px-in{padding-right:64px}.px-pw button{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--mu,#a1a1aa);font:inherit;font-size:13px;padding:8px;cursor:pointer}" +
    ".px-btn{width:100%;border:0;border-radius:12px;padding:14px;font:inherit;font-size:16px;font-weight:600;background:var(--act,#2effb9);color:#000;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}" +
    ".px-btn[disabled]{opacity:.55;cursor:default}.px-sec{background:transparent;color:var(--tx,#f1eee7);border:1.5px solid var(--bd,#2b2b2e)}.px-danger{background:#e5484d;color:#fff}" +
    ".px-err{color:#ff6b6b;font-size:14px;line-height:1.4;min-height:0;margin:0 0 12px}.px-ok{color:var(--act,#2effb9);font-size:14px;margin:0 0 12px}" +
    ".px-link{border:0;background:none;color:var(--ac,#2effb9);font:inherit;font-size:14px;padding:4px 0;cursor:pointer}" +
    ".px-or{display:flex;align-items:center;gap:12px;color:var(--mu,#a1a1aa);font-size:13px;margin:18px 0}.px-or:before,.px-or:after{content:'';flex:1;height:1px;background:var(--bd,#2b2b2e)}" +
    ".px-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.px-chips button{border:1.5px solid var(--bd,#2b2b2e);background:none;color:var(--tx,#f1eee7);font:inherit;font-size:14px;padding:7px 12px;border-radius:99px;cursor:pointer}" +
    ".px-spin{width:18px;height:18px;border:2.5px solid rgba(0,0,0,.25);border-top-color:#000;border-radius:50%;animation:pxs .7s linear infinite}.px-sec .px-spin{border-color:rgba(255,255,255,.25);border-top-color:var(--tx,#f1eee7)}@keyframes pxs{to{transform:rotate(360deg)}}" +
    "#pxSheet{position:fixed;inset:0;z-index:3000;background:rgba(0,0,0,.62);display:flex;align-items:flex-end;justify-content:center;font-family:'Inter Tight',system-ui,-apple-system,sans-serif}" +
    "#pxSheet .px-pan{width:100%;max-width:520px;max-height:92%;overflow:auto;background:var(--bg,#000);color:var(--tx,#f1eee7);border:1px solid var(--bd,#2b2b2e);border-bottom:0;border-radius:20px 20px 0 0;padding:20px max(18px,env(safe-area-inset-left,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(18px,env(safe-area-inset-right,0px))}" +
    ".px-pk{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--bd,#2b2b2e);font-size:15px}.px-pk span{flex:1;min-width:0}.px-pk small{display:block;color:var(--mu,#a1a1aa);font-size:12px}" +
    ".px-av{width:88px;height:88px;border-radius:50%;overflow:hidden;background:#1a1a1c;flex:none;border:1px solid rgba(255,255,255,0.7)}" +
    "@media (prefers-reduced-motion:reduce){.px-spin{animation:none}}";
  document.head.appendChild(css);

  /* ---------- sign-in screen ---------- */
  var gate = null, mode = "up", pendingFn = null, pendingMsg = "";
  var fbPromise = null, fbState = null, cachedGoogleAccessToken = null;
  var GOOGLE_SVG =
    '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" style="flex:none;display:block">' +
    '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
    '</svg>';
  var GOOGLE_BTN_HTML = GOOGLE_SVG + "<span>Sign in with Google</span>";

  var cfgPromise = null, gisPromise = null;
  function fetchWithTimeout(url, init, timeoutMs) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = null;
    var opts = Object.assign({ cache: "no-store" }, init || {});
    if (ctrl) {
      opts.signal = ctrl.signal;
      if (Number(timeoutMs) > 0) {
        timer = setTimeout(function () {
          try { ctrl.abort(); } catch (e) {}
        }, Number(timeoutMs));
      }
    }
    return fetch(url, opts).finally(function () {
      if (timer) { clearTimeout(timer); timer = null; }
    });
  }
  function loadConfig(force) {
    if (!force && PX.cfg && (PX.cfg.firebaseConfig || PX.cfg.googleClientId)) {
      return Promise.resolve(PX.cfg);
    }
    if (!force && cfgPromise) return cfgPromise;
    var fetchOnce = function () {
      return fetchWithTimeout("/api/config", { cache: "no-store" }, 3500).then(function (r) {
        if (!r.ok) throw new Error("config " + r.status);
        return r.json();
      });
    };
    cfgPromise = fetchOnce().catch(function () {
      return new Promise(function (res) { setTimeout(res, 250); }).then(fetchOnce);
    }).then(function (c) {
      PX.cfg = c || {};
      if (!(PX.cfg.firebaseConfig || PX.cfg.googleClientId)) cfgPromise = null;
      if (PX.cfg.firebaseConfig) preloadFirebase(PX.cfg.firebaseConfig).catch(function () {});
      else if (PX.cfg.googleClientId) preloadGis().catch(function () {});
      return PX.cfg;
    }).catch(function () {
      cfgPromise = null;
      return PX.cfg || {};
    });
    return cfgPromise;
  }

  function preloadGis() {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) {
      return Promise.resolve(window.google.accounts.oauth2);
    }
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve, reject) {
      var existing = document.getElementById("pxGis");
      if (existing) {
        existing.addEventListener("load", function () {
          if (window.google && window.google.accounts && window.google.accounts.oauth2) resolve(window.google.accounts.oauth2);
          else { gisPromise = null; reject(new Error("GIS unavailable")); }
        }, { once: true });
        existing.addEventListener("error", function () {
          gisPromise = null;
          reject(new Error("GIS load failed"));
        }, { once: true });
        return;
      }
      var s = document.createElement("script");
      s.id = "pxGis";
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = function () {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) resolve(window.google.accounts.oauth2);
        else { gisPromise = null; reject(new Error("GIS unavailable")); }
      };
      s.onerror = function () {
        gisPromise = null;
        reject(new Error("GIS load failed"));
      };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  function preloadFirebase(cfg) {
    if (!cfg || !cfg.apiKey || !cfg.projectId) return Promise.resolve(null);
    if (fbPromise) return fbPromise;
    fbPromise = Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js")
    ]).then(function (mods) {
      var appMod = mods[0], authMod = mods[1];
      var app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp({
        apiKey: cfg.apiKey,
        authDomain: cfg.authDomain || (cfg.projectId + ".firebaseapp.com"),
        projectId: cfg.projectId,
        storageBucket: cfg.storageBucket || undefined,
        messagingSenderId: cfg.messagingSenderId || undefined,
        appId: cfg.appId || undefined
      });
      var auth;
      try {
        auth = authMod.getAuth(app);
      } catch (e) {
        if (typeof authMod.initializeAuth === "function") {
          auth = authMod.initializeAuth(app, {
            persistence: authMod.inMemoryPersistence,
            popupRedirectResolver: authMod.browserPopupRedirectResolver
          });
        } else {
          throw e;
        }
      }
      authMod.onAuthStateChanged(auth, function (user) {
        if (!user) cachedGoogleAccessToken = null;
      });
      var provider = new authMod.GoogleAuthProvider();
      provider.addScope("https://www.googleapis.com/auth/userinfo.email");
      provider.addScope("https://www.googleapis.com/auth/userinfo.profile");
      provider.setCustomParameters({ prompt: "select_account" });
      fbState = { auth: auth, mod: authMod, provider: provider };
      return fbState;
    }).catch(function (err) {
      fbPromise = null;
      throw err;
    });
    return fbPromise;
  }

  function ensureGate() {
    if (gate && gate.isConnected) return gate;
    gate = document.createElement("div");
    gate.id = "pxGate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-label", "Sign up or sign in to Procinity");
    (document.body || document.documentElement).appendChild(gate);
    return gate;
  }
  function hideGate() { if (gate) { gate.removeAttribute("data-px-interactive"); gate.remove(); gate = null; } }
  PX.clearPending = function () { pendingFn = null; pendingMsg = ""; };
  PX.requireAuth = function (msg, fn, which) {
    if (PX.u) {
      if (typeof fn === "function") fn();
      return true;
    }
    showGate(msg || "Sign up or sign in to continue.", which || "up", {
      onAuthed: typeof fn === "function" ? fn : null
    });
    return false;
  };
  function splash() {
    ensureGate().innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center"><img src="/icons/icon-512.png" alt="Procinity" style="width:108px;height:108px;border-radius:24px;display:block;object-fit:cover"></div>';
  }
  function busy(btn, on, label) {
    btn.disabled = on;
    btn.innerHTML = on ? '<span class="px-spin"></span>' : label;
  }
  function recent() { return ls.get("px_recent") || []; }
  function remember(u) {
    var r = recent().filter(function (x) { return x.email !== u.email; });
    r.unshift({ email: u.email, name: u.name || "" });
    ls.set("px_recent", r.slice(0, 4));
  }

  function showGate(msg, which, opts) {
    opts = opts || {};
    if (which) mode = which;
    else if (!opts.preservePending) mode = "up";
    if (opts.preservePending) {
      if (!msg && pendingMsg) msg = pendingMsg;
    } else {
      pendingFn = typeof opts.onAuthed === "function" ? opts.onAuthed : null;
      pendingMsg = msg || "";
    }
    var g = ensureGate();
    g.setAttribute("data-px-interactive", "1");
    var up = mode === "up";
    var rec = recent();
    var guestLabel = "Continue as guest";
    g.innerHTML =
      '<div class="px-w"><div class="px-logo">Procinity</div>' +
      '<div class="px-tabs" role="tablist"><button type="button" id="pxTi" class="' + (up ? "" : "on") + '" role="tab">Sign in</button><button type="button" id="pxTu" class="' + (up ? "on" : "") + '" role="tab">Create account</button></div>' +
      (msg ? '<p class="px-ok" style="color:var(--mu)" id="pxMsg">' + PX.e(msg) + "</p>" : "") +
      (!up && rec.length ? '<div class="px-chips" id="pxRec" aria-label="Recent accounts">' + rec.map(function (r, i) { return '<button type="button" data-i="' + i + '">' + PX.e(r.name || r.email) + "</button>"; }).join("") + "</div>" : "") +
      '<form id="pxForm" novalidate>' +
      (up ? '<div class="px-f"><label for="pxN">Full name</label><input class="px-in" id="pxN" autocomplete="name" maxlength="60"></div>' : "") +
      '<div class="px-f"><label for="pxE">Email</label><input class="px-in" id="pxE" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false"></div>' +
      '<div class="px-f"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><label for="pxP">Password' + (up ? " (8+ characters)" : "") + '</label>' +
      (up ? "" : '<button type="button" class="px-link" id="pxForgot" style="padding:0;font-size:13px;line-height:1.2">Forgot password?</button>') +
      '</div><div class="px-pw"><input class="px-in" id="pxP" type="password" autocomplete="' + (up ? "new-password" : "current-password") + '"><button type="button" id="pxShow">Show</button></div></div>' +
      '<p class="px-err" id="pxErr" role="alert"></p>' +
      '<button class="px-btn" id="pxGo" type="submit">' + (up ? "Create account" : "Sign in") + "</button>" +
      "</form>" +
      '<div class="px-or">or</div>' +
      '<button class="px-btn px-sec" id="pxGoogle" type="button">' + GOOGLE_BTN_HTML + '</button>' +
      '<button class="px-btn px-sec" id="pxGuest" type="button" style="margin-top:10px">' + guestLabel + "</button>" +
      '<p class="px-p" style="font-size:12px;text-align:center;margin:20px 0 0">By continuing you agree to the Terms of service and Community guidelines.</p></div>';
    $("pxTi").onclick = function () { showGate(pendingMsg, "in", { preservePending: true }); };
    $("pxTu").onclick = function () { showGate(pendingMsg, "up", { preservePending: true }); };
    $("pxShow").onclick = function () {
      var p = $("pxP"), s = p.type === "password";
      p.type = s ? "text" : "password"; this.textContent = s ? "Hide" : "Show";
    };
    var rc = $("pxRec");
    if (rc) rc.onclick = function (e) {
      var i = e.target.getAttribute("data-i"); if (i == null) return;
      $("pxE").value = rec[+i].email; $("pxP").focus();
    };
    var fg = $("pxForgot"); if (fg) fg.onclick = showForgot;
    $("pxForm").onsubmit = function (ev) {
      ev.preventDefault();
      var err = $("pxErr"), btn = $("pxGo"), email = $("pxE").value.trim(), pw = $("pxP").value;
      err.textContent = "";
      if (!email) { err.textContent = "Enter your email address."; $("pxE").focus(); return; }
      if (!pw) { err.textContent = "Enter your password."; $("pxP").focus(); return; }
      if (up && pw.length < 8) { err.textContent = "Password must be at least 8 characters."; return; }
      busy(btn, true);
      var vMeta = (function () {
        var vid = "", vsid = "";
        try { if (typeof window.__pxGetVisitorId === "function") vid = window.__pxGetVisitorId(); else vid = localStorage.getItem("_pxVisitorId") || ""; } catch (e) {}
        try { vsid = window.__pxUsageVisitId || ""; } catch (e) {}
        return { visitor_id: vid || undefined, visit_id: vsid || undefined };
      })();
      api("POST", up ? "auth/signup" : "auth/login", up ? Object.assign({ email: email, password: pw, name: $("pxN").value }, vMeta) : { email: email, password: pw }).then(function (r) {
        if (r.ok) {
          var accounts = ls.get("px_accounts") || [];
          if (up) {
            accounts = accounts.filter(function(a){ return a.email !== email; });
            accounts.push({ email: email, password: pw, name: $("pxN").value, user: r.d.user });
            ls.set("px_accounts", accounts);
          }
          return signedIn(r.d, up, "email");
        }
        if (!up && r.status === 401) {
          var accounts = ls.get("px_accounts") || [];
          var found = accounts.find(function(a){ return a.email === email && a.password === pw; });
          if (found) {
            return api("POST", "auth/signup", Object.assign({ email: email, password: pw, name: found.name || email.split("@")[0] }, vMeta)).then(function (r2) {
              if (r2.ok) return signedIn(r2.d, false, "email");
              PX.u = found.user;
              PX.synced = true;
              hideGate();
              if (window.render) try { render(); } catch(e){}
              if (window.toast) toast("Welcome back");
              return;
            });
          }
        }
        busy(btn, false, up ? "Create account" : "Sign in");
        err.textContent = r.d.error || (up ? "Could not create account." : "Could not sign in.");
      });
    };
    var gBtn = $("pxGoogle"); if (gBtn) gBtn.onclick = googleSignIn;
    function dismissGuest() {
      PX.clearPending();
      ls.set("px_guest", 1);
      PX.guest = true;
      hideGate();
      if (window.render) { try { render(); } catch (e) { console.error(e); } }
    }
    g._navClose = dismissGuest;
    var gs = $("pxGuest");
    if (gs) gs.onclick = dismissGuest;
    loadConfig(false);
    if (window._nav && typeof window._nav.sync === "function") window._nav.sync();
    var first = $(up ? "pxN" : "pxE"); if (first && !("ontouchstart" in window)) first.focus();
  }
  PX.showGate = showGate;

  function showForgot() {
    var g = ensureGate(), email = ($("pxE") && $("pxE").value.trim()) || "";
    if (!PX.cfg.emailEnabled) {
      g.innerHTML = '<div class="px-w"><div class="px-logo">Procinity</div><h1 class="px-h">Reset your password</h1><p class="px-p">Password reset by email is not available yet. Sign in with Google, or contact support.</p><button class="px-btn px-sec" id="pxBk" type="button">Back to sign in</button></div>';
      $("pxBk").onclick = function () { showGate(pendingMsg, "in", { preservePending: true }); };
      return;
    }
    g.innerHTML =
      '<div class="px-w"><div class="px-logo">Procinity</div><h1 class="px-h">Reset your password</h1><p class="px-p" id="pxFp">Enter your email and we will send you a 6-digit code.</p>' +
      '<form id="pxF1" novalidate><div class="px-f"><label for="pxE2">Email</label><input class="px-in" id="pxE2" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="' + PX.e(email) + '"></div>' +
      '<div id="pxStep2" hidden><div class="px-f"><label for="pxC">6-digit code</label><input class="px-in" id="pxC" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div>' +
      '<div class="px-f"><label for="pxNp">New password (8+ characters)</label><div class="px-pw"><input class="px-in" id="pxNp" type="password" autocomplete="new-password"><button type="button" id="pxSh2">Show</button></div></div></div>' +
      '<p class="px-err" id="pxErr" role="alert"></p><button class="px-btn" id="pxGo" type="submit">Send code</button></form>' +
      '<div style="text-align:center;margin-top:14px"><button type="button" class="px-link" id="pxBk">Back to sign in</button></div></div>';
    $("pxBk").onclick = function () { showGate(pendingMsg, "in", { preservePending: true }); };
    $("pxSh2").onclick = function () { var p = $("pxNp"), s = p.type === "password"; p.type = s ? "text" : "password"; this.textContent = s ? "Hide" : "Show"; };
    var step = 1;
    $("pxF1").onsubmit = function (ev) {
      ev.preventDefault();
      var err = $("pxErr"), btn = $("pxGo"); err.textContent = "";
      var em = $("pxE2").value.trim();
      if (step === 1) {
        busy(btn, true);
        api("POST", "auth/forgot", { email: em }).then(function (r) {
          if (!r.ok) { busy(btn, false, "Send code"); err.textContent = r.d.error || "Could not send the code."; return; }
          step = 2; $("pxStep2").hidden = false; $("pxE2").readOnly = true;
          $("pxFp").textContent = "If an account exists for " + em + ", a code is on its way. It expires in 15 minutes.";
          busy(btn, false, "Reset password"); $("pxC").focus();
        });
      } else {
        busy(btn, true);
        api("POST", "auth/reset", { email: em, code: $("pxC").value, password: $("pxNp").value }).then(function (r) {
          if (!r.ok) { busy(btn, false, "Reset password"); err.textContent = r.d.error || "Could not reset your password."; return; }
          showGate("Password updated. Sign in with your new password.", "in", { preservePending: true });
          $("pxE").value = em;
        });
      }
    };
  }

  var gAttempt = 0;
  function googleSignIn() {
    var err = $("pxErr"), btn = $("pxGoogle");
    if (err) err.textContent = "";
    var myAttempt = ++gAttempt;
    var setPending = function (on) {
      if (!btn || !btn.isConnected) return;
      btn.disabled = false;
      btn.innerHTML = GOOGLE_BTN_HTML;
      btn.style.opacity = on ? "0.7" : "";
    };
    var reset = function (m) {
      if (myAttempt !== gAttempt) return;
      setPending(false);
      if ($("pxErr")) $("pxErr").textContent = m || "";
    };
    var onFocusBack = function () {
      if (myAttempt !== gAttempt) {
        window.removeEventListener("focus", onFocusBack);
        return;
      }
      setTimeout(function () {
        if (myAttempt === gAttempt && btn && btn.isConnected) {
          btn.style.opacity = "";
        }
      }, 450);
    };
    window.addEventListener("focus", onFocusBack);
    var runGisFallback = function (clientId) {
      if (myAttempt !== gAttempt) return;
      if (!clientId) {
        window.removeEventListener("focus", onFocusBack);
        return reset("Google sign-in is not configured yet.");
      }
      return preloadGis().then(function (oauth2) {
        if (myAttempt !== gAttempt) return;
        setPending(true);
        var tc = oauth2.initTokenClient({
          client_id: clientId,
          scope: "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
          prompt: "select_account",
          callback: function (resp) {
            window.removeEventListener("focus", onFocusBack);
            if (myAttempt !== gAttempt) return;
            if (!resp || resp.error || !resp.access_token) {
              var eStr = resp && (resp.error || resp.type || "");
              if (!resp || /popup_closed|access_denied|user_cancel/i.test(String(eStr))) {
                return reset();
              }
              console.warn("[PX Google] OAuth token error:", String(eStr || "unknown"));
              return reset("Could not sign in with Google (" + (eStr || "oauth_error") + "). Please try again.");
            }
            cachedGoogleAccessToken = resp.access_token;
            var gvMeta = {};
            try { gvMeta.visitor_id = (typeof window.__pxGetVisitorId === "function" ? window.__pxGetVisitorId() : (localStorage.getItem("_pxVisitorId") || "")) || undefined; } catch (e) {}
            try { gvMeta.visit_id = window.__pxUsageVisitId || undefined; } catch (e) {}
            api("POST", "auth/google", Object.assign({ accessToken: resp.access_token }, gvMeta)).then(function (r) {
              if (myAttempt !== gAttempt) return;
              if (r.ok && r.d && r.d.user) signedIn(r.d, !!(r.d.is_new || r.d.isNew), "google");
              else {
                var errTxt = (r.d && r.d.error) || ("Google sign-in failed (HTTP " + r.status + ").");
                console.warn("[PX Google] Backend auth/google failed:", r.status, errTxt);
                reset(errTxt);
              }
            });
          },
          error_callback: function (errObj) {
            window.removeEventListener("focus", onFocusBack);
            if (myAttempt !== gAttempt) return;
            var t = errObj && errObj.type ? String(errObj.type) : "";
            if (t === "popup_closed") return reset();
            if (t === "popup_failed_to_open") return reset("Pop-up was blocked by your browser (" + t + "). Allow pop-ups and try again.");
            console.warn("[PX Google] OAuth popup error:", t || "unknown");
            reset("Could not sign in with Google" + (t ? " (" + t + ")" : "") + ". Please try again.");
          }
        });
        tc.requestAccessToken({ prompt: "select_account" });
      });
    };
    var sanitizeFbDiag = function (s) {
      return String(s || "")
        .replace(/AIza[A-Za-z0-9_-]{10,}/g, "[redacted]")
        .replace(/([?&]key=)[^&\s]+/gi, "$1[redacted]");
    };
    var runPopup = function (state, cfg) {
      if (myAttempt !== gAttempt) return;
      if (!state) {
        if (cfg && cfg.googleClientId) return runGisFallback(cfg.googleClientId);
        window.removeEventListener("focus", onFocusBack);
        return reset("Google sign-in is not configured yet.");
      }
      setPending(true);
      state.provider.setCustomParameters({ prompt: "select_account" });
      return state.mod.signInWithPopup(state.auth, state.provider).then(function (result) {
        window.removeEventListener("focus", onFocusBack);
        if (myAttempt !== gAttempt) return;
        var cred = state.mod.GoogleAuthProvider.credentialFromResult(result);
        if (cred && cred.accessToken) cachedGoogleAccessToken = cred.accessToken;
        return result.user.getIdToken().then(function (idToken) {
          var fvMeta = {};
          try { fvMeta.visitor_id = (typeof window.__pxGetVisitorId === "function" ? window.__pxGetVisitorId() : (localStorage.getItem("_pxVisitorId") || "")) || undefined; } catch (e) {}
          try { fvMeta.visit_id = window.__pxUsageVisitId || undefined; } catch (e) {}
          return api("POST", "auth/google", Object.assign({ firebaseIdToken: idToken }, fvMeta)).then(function (r) {
            if (myAttempt !== gAttempt) return;
            if (r.ok && r.d && r.d.user) {
              signedIn(r.d, !!(r.d.is_new || r.d.isNew), "google");
            } else {
              var errTxt = (r.d && r.d.error) || ("Google sign-in failed (HTTP " + r.status + ").");
              console.warn("[PX Google] Backend auth/google failed:", r.status, errTxt);
              reset(errTxt);
            }
          });
        });
      }).catch(function (e) {
        window.removeEventListener("focus", onFocusBack);
        if (myAttempt !== gAttempt) return;
        var code = sanitizeFbDiag(e && e.code ? String(e.code) : "");
        var msg = sanitizeFbDiag(e && e.message ? String(e.message) : "");
        if (
          code === "auth/popup-closed-by-user" ||
          code === "auth/cancelled-popup-request" ||
          /popup-closed-by-user|cancelled-popup-request|user_cancelled|access_denied/i.test(code + " " + msg)
        ) {
          return reset();
        }
        console.warn("[PX Google] Firebase sign-in error:", code || "unknown", msg);
        if (code === "auth/popup-blocked") {
          return reset("Pop-up was blocked by your browser (auth/popup-blocked). Allow pop-ups and try again.");
        }
        if (code === "auth/unauthorized-domain") {
          var fbOAuthId = (PX.cfg && PX.cfg.firebaseConfig && PX.cfg.firebaseConfig.oAuthClientId) || "";
          if (PX.cfg && PX.cfg.googleClientId && PX.cfg.googleClientId !== fbOAuthId) {
            return runGisFallback(PX.cfg.googleClientId);
          }
          return reset("This domain (" + location.hostname + ") is not authorized for Google sign-in (auth/unauthorized-domain). Add it in Firebase Auth Authorized domains.");
        }
        if (code === "auth/operation-not-allowed") {
          return reset("Google sign-in is disabled in Firebase Authentication (auth/operation-not-allowed).");
        }
        if (code === "auth/invalid-api-key" || /api-key-expired|api-key-not-valid/i.test(code + " " + msg)) {
          var fbProjId = (PX.cfg && PX.cfg.firebaseConfig && PX.cfg.firebaseConfig.projectId) || "your Firebase project";
          return reset("Firebase API key is invalid or expired (" + (code || "auth/invalid-api-key") + "). Renew the Web API key for project " + fbProjId + " or set FIREBASE_API_KEY.");
        }
        if (code === "auth/internal-error") {
          return reset("Firebase authentication error (auth/internal-error). Check the Google provider OAuth client ID/secret and authorized domains in Firebase Authentication.");
        }
        reset("Could not sign in with Google" + (code ? " (" + code + ")" : "") + ". Please try again.");
      });
    };
    if (fbState) return runPopup(fbState, PX.cfg);
    setPending(true);
    loadConfig(false).then(function (cfg) {
      cfg = cfg || {};
      if (cfg.firebaseConfig) {
        return preloadFirebase(cfg.firebaseConfig).then(function (state) {
          return runPopup(state, cfg);
        }).catch(function (fbErr) {
          console.warn("[PX Google] Firebase unavailable, falling back to OAuth:", sanitizeFbDiag(fbErr && fbErr.message ? fbErr.message : fbErr));
          if (cfg.googleClientId) return runGisFallback(cfg.googleClientId);
          throw fbErr;
        });
      }
      return runGisFallback(cfg.googleClientId);
    }).catch(function (err) {
      var code = sanitizeFbDiag(err && err.code ? String(err.code) : "");
      var msg = sanitizeFbDiag(err && err.message ? String(err.message) : err);
      console.warn("[PX Google] Sign-in start failed:", code || "unknown", msg);
      window.removeEventListener("focus", onFocusBack);
      reset("Could not start Google sign-in" + (code ? " (" + code + ")" : "") + ". Please try again.");
    });
  }

  /* ---------- session + saved data ---------- */
  var lastSnap = "";
  function snap() {
    var o = {};
    if (window.S) {
      if (S.cur === undefined && S.pick && S.pick.Currency) S.cur = S.pick.Currency;
      KEYS.forEach(function (k) { if (S[k] !== undefined) o[k] = S[k]; });
    }
    return JSON.stringify(o);
  }
  function applyState(st) {
    if (!window.S || !st) return;
    KEYS.forEach(function (k) {
      if (k in st) S[k] = st[k];
      else if (k === "learnSaved" || k === "learnProgress") S[k] = {};
    });
    if (PX.u && PX.u.id) {
      var pendingLearn = ls.get("px_learn_pending_" + PX.u.id);
      if (pendingLearn && typeof pendingLearn === "object") {
        if (pendingLearn.saved && typeof pendingLearn.saved === "object") {
          S.learnSaved = Object.assign({}, S.learnSaved || {}, pendingLearn.saved);
        }
        if (pendingLearn.progress && typeof pendingLearn.progress === "object") {
          var merged = Object.assign({}, S.learnProgress || {});
          Object.keys(pendingLearn.progress).forEach(function (cid) {
            var lp = pendingLearn.progress[cid];
            var sp = merged[cid];
            if (!sp || Number(lp.updatedAt || 0) >= Number(sp.updatedAt || 0)) merged[cid] = lp;
          });
          S.learnProgress = merged;
        }
      }
    }
    if (st.cur !== undefined && st.cur !== null && String(st.cur).trim()) {
      S.cur = st.cur;
      if (!S.pick || typeof S.pick !== "object") S.pick = {};
      S.pick.Currency = S.cur;
      try { localStorage.setItem("px_cur", String(S.cur)); } catch (e) {}
    } else if (st.pick && st.pick.Currency) {
      S.cur = st.pick.Currency;
      try { localStorage.setItem("px_cur", String(S.cur)); } catch (e) {}
    } else {
      var localCur = null;
      try { localCur = localStorage.getItem("px_cur"); } catch (e) {}
      if (localCur) {
        S.cur = localCur;
        if (!S.pick || typeof S.pick !== "object") S.pick = {};
        S.pick.Currency = localCur;
      }
    }
  }
  var loggingOut = false;
  function signedIn(d, isNew, authMethod) {
    loggingOut = false;
    var fn = pendingFn;
    pendingFn = null;
    pendingMsg = "";
    ls.del("px_guest"); PX.guest = false;
    PX.u = d.user; PX.pk = d.passkeys || []; PX.offline = false; PX.authSettled = true;
    ls.set("px_user", { id: d.user.id, name: d.user.name, email: d.user.email, handle: d.user.handle });
    remember(d.user);
    applyState(d.state);
    if (window._biz) {
      window._biz.my = null; window._biz.myUid = null; window._biz.dir = null;
      window._biz.selId = null;
      window._biz.isPremium = !!(d.user && d.user.is_premium);
      window._biz.limit = (d.user && d.user.business_limit) || (window._biz.isPremium ? 10 : 1);
    }
    if (window._prod) {
      window._prod.my = null; window._prod.myUid = null;
      window._prod.biz = null; window._prod.bizUid = null;
      window._prod.pubFetchedAt = 0; window._prod.pubRetryAfter = 0;
    }
    window._premInfo = null;
    window._adminPayments = [];
    window._premUid = null;
    window._premErr = "";
    window._adminPayErr = "";
    lastSnap = snap(); PX.synced = true;
    hideGate();
    if (typeof PX.refreshSavedAndBlocked === "function") {
      PX.refreshSavedAndBlocked();
    }
    if (typeof window.__pxTrackVisit === "function") {
      try { window.__pxTrackVisit({ syncAuth: true }); } catch (e) {}
    }
    if (window.__pxPH && typeof window.__pxPH.identify === "function") {
      try { window.__pxPH.identify(d.user, !!isNew, authMethod || ""); } catch (e) {}
    }
    if (window.render) { try { render(); } catch (e) { console.error(e); } }
    if (typeof PX.onAuthRefresh === "function") {
      try { PX.onAuthRefresh(); } catch (e) { console.error(e); }
    }
    if (isNew && window.toast) toast("Welcome to Procinity");
    if (typeof fn === "function" && PX.u) {
      try { fn(); } catch (e) { console.error(e); }
    }
  }

  PX.refreshSavedAndBlocked = function () {
    if (!PX.u) {
      window._savedItems = [];
      window._blockedEntities = [];
      window._userFollows = [];
      return Promise.resolve();
    }
    return Promise.allSettled([
      api("GET", "saved"),
      api("GET", "blocks"),
      api("GET", "social/follows")
    ]).then(function (results) {
      var changed = false;
      if (results[0].status === "fulfilled" && results[0].value.ok && results[0].value.d) {
        window._savedItems = results[0].value.d.items || [];
        if (window.S) {
          S.saved = S.saved || {};
          S.savedKeys = S.savedKeys || {};
          window._savedItems.forEach(function (it) {
            if (it.item_id && !S.saved[it.item_id]) { S.saved[it.item_id] = true; changed = true; }
            if (it.item_key && !S.savedKeys[it.item_key]) { S.savedKeys[it.item_key] = true; changed = true; }
            if (it.item_type === "course" && it.item_id) {
              S.learnSaved = S.learnSaved || {};
              if (!S.learnSaved[it.item_id]) { S.learnSaved[it.item_id] = true; changed = true; }
            }
          });
        }
      }
      if (results[1].status === "fulfilled" && results[1].value.ok && results[1].value.d) {
        window._blockedEntities = results[1].value.d.blocked || [];
        if (window.S) {
          S.blocked = S.blocked || {};
          S.blockedKeys = S.blockedKeys || {};
          window._blockedEntities.forEach(function (b) {
            if (b.entity_id && !S.blocked[b.entity_id]) { S.blocked[b.entity_id] = true; changed = true; }
            if (b.entity_key && !S.blockedKeys[b.entity_key]) { S.blockedKeys[b.entity_key] = true; changed = true; }
          });
        }
      }
      if (results[2] && results[2].status === "fulfilled" && results[2].value.ok && results[2].value.d) {
        window._userFollows = results[2].value.d.follows || [];
        if (window.S) {
          S.follow = S.follow || {};
          var fkMap = results[2].value.d.keys || {};
          Object.keys(fkMap).forEach(function (k) {
            if (fkMap[k] && !S.follow[k]) { S.follow[k] = true; changed = true; }
          });
        }
      }
      if (changed && window.render) {
        try { render(); } catch (e) {}
      }
    });
  };
  setInterval(function () {
    if (loggingOut || !PX.u || PX.offline || !PX.synced) return;
    var s = snap(); if (s === lastSnap) return;
    var prev = lastSnap; lastSnap = s;
    api("PUT", "state", { state: JSON.parse(s) }).then(function (r) {
      if (!r.ok) { lastSnap = prev; PX.syncErr = true; }
      else {
        PX.syncErr = false;
        if (PX.u && PX.u.id) ls.del("px_learn_pending_" + PX.u.id);
      }
    });
  }, 1500);
  function flush() {
    if (loggingOut || !PX.u || PX.offline || !PX.synced) return;
    var s = snap(); if (s === lastSnap) return;
    var prev = lastSnap; lastSnap = s;
    try {
      fetch("/api/state", {
        method: "PUT",
        credentials: "include",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state: JSON.parse(s) })
      }).then(function (r) {
        if (!r || !r.ok) { lastSnap = prev; PX.syncErr = true; }
        else {
          PX.syncErr = false;
          if (PX.u && PX.u.id) ls.del("px_learn_pending_" + PX.u.id);
        }
      }).catch(function () {
        lastSnap = prev;
        PX.syncErr = true;
      });
    } catch (e) {
      lastSnap = prev;
      PX.syncErr = true;
    }
  }
  PX.flushState = flush;
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });

  function notifyAnalyticsReset(eventName) {
    try {
      var ph = window.__pxPH;
      if (ph && typeof ph.capture === "function" && eventName) {
        try { ph.capture(eventName); } catch (e) {}
      }
      if (ph && typeof ph.reset === "function") {
        try { ph.reset(); } catch (e) {}
      }
    } catch (e) {}
  }

  function clearLocalAuthState() {
    PX.clearPending();
    cachedGoogleAccessToken = null;
    PX.u = null;
    PX.pk = [];
    PX.synced = false;
    PX.offline = false;
    PX.guest = true;
    PX.authSettled = true;
    lastSnap = "";
    ls.del("px_user");
    ls.del("px_guest");
    if (window._biz) {
      window._biz.my = null; window._biz.myUid = null; window._biz.dir = null;
      window._biz.selId = null; window._biz.isPremium = false; window._biz.limit = 1;
    }
    if (window._prod) {
      window._prod.my = null; window._prod.myUid = null;
      window._prod.biz = null; window._prod.bizUid = null;
      window._prod.pubFetchedAt = 0; window._prod.pubRetryAfter = 0;
    }
    window._savedItems = [];
    window._blockedEntities = [];
    window._userFollows = [];
    window._premInfo = null;
    window._adminPayments = [];
    window._premUid = null;
    window._premErr = "";
    window._adminPayErr = "";
    if (window.S && S.tab === "me" && S.mt === "Admin") S.mt = "";
    ["pxSheet", "profilePage", "accountPage", "profileSettingsPage"].forEach(function (id) {
      try { var el = $(id); if (el) el.remove(); } catch (e) {}
    });
    if (window.render) { try { render(); } catch (e) {} }
    if (typeof PX.onAuthRefresh === "function") { try { PX.onAuthRefresh(); } catch (e) {} }
  }

  PX.logout = function () {
    if (loggingOut) return Promise.resolve(false);
    loggingOut = true;
    // Analytics must never block or throw during sign-out.
    notifyAnalyticsReset("user_logged_out");
    // Immediately clear client auth state and flip the UI to logged-out.
    clearLocalAuthState();

    var fbSignOut = bootFetchWithAbort(function () {
      if (!fbState || !fbState.mod || typeof fbState.mod.signOut !== "function") return Promise.resolve();
      return Promise.resolve().then(function () { return fbState.mod.signOut(fbState.auth); }).catch(function () {});
    }, 2500, null);

    var serverLogout = bootFetchWithAbort(function (opts) {
      return api("POST", "auth/logout", null, opts);
    }, 4000, { ok: false, status: 0, d: {} });

    return Promise.all([fbSignOut, serverLogout]).catch(function () {}).then(function () {
      ls.del("px_user");
      ls.del("px_guest");
      try {
        location.reload();
      } catch (e) {
        loggingOut = false;
      }
      return true;
    });
  };

  /* ---------- dialogs ---------- */
  function sheet(html) {
    var old = $("pxSheet"); if (old) old.remove();
    var o = document.createElement("div");
    o.id = "pxSheet"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
    o.innerHTML = '<div class="px-pan">' + html + "</div>";
    document.body.appendChild(o);
    var close = function () { o.remove(); document.removeEventListener("keydown", esc); };
    var esc = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    o.addEventListener("mousedown", function (e) { if (e.target === o) close(); });
    o.close = close;
    o._navClose = close;
    return o;
  }
  function field(id, label, type, val, extra) {
    var inner = type === "textarea"
      ? '<textarea class="px-in" id="' + id + '" ' + (extra || "") + ">" + PX.e(val || "") + "</textarea>"
      : '<input class="px-in" id="' + id + '" type="' + type + '" value="' + PX.e(val || "") + '" ' + (extra || "") + ">";
    return '<div class="px-f"><label for="' + id + '">' + label + "</label>" + inner + "</div>";
  }
  function refreshPages() {
    var p = $("profilePage"), a = $("accountPage");
    if (p) { p.remove(); window.openAccount && window.openAccount(); }
    if (a) { a.remove(); window.openShopInfo && window.openShopInfo(); }
    if (window.render) try { render(); } catch (e) {}
  }
  function done(o, msg) { o.close(); if (msg && window.toast) toast(msg); refreshPages(); }

  function pickPhoto(cb, opts) {
    opts = opts || {};
    var i = document.createElement("input");
    i.type = "file"; i.accept = "image/*";
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var maxSide = opts.size || 256, q = opts.quality || 0.85;
        var c = document.createElement("canvas");
        if (opts.fit) {
          var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        } else {
          c.width = c.height = maxSide;
          var m = Math.min(img.width, img.height);
          c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, maxSide, maxSide);
        }
        URL.revokeObjectURL(url);
        var out = c.toDataURL("image/jpeg", q);
        while (out.length > 500 * 1024 && q > 0.5) {
          q -= 0.1;
          out = c.toDataURL("image/jpeg", q);
        }
        if (out.length > 5 * 1024 * 1024) {
          if (window.toast) toast("That photo is too large. Pick a smaller one.");
          return;
        }
        cb(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); if (window.toast) toast("That file is not a photo we can use"); };
      img.src = url;
    };
    i.click();
  }
  PX.pickPhoto = pickPhoto;

  PX.editProfile = function () {
    var u = PX.u, photo = null;
    var o = sheet(
      '<h2 class="px-h">Edit profile</h2>' +
      '<div style="display:flex;align-items:center;gap:16px;margin:12px 0 18px"><div class="px-av" id="pxAv">' + PX.avatar() + '</div><div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start"><button type="button" class="px-link" id="pxPh">Change photo</button><button type="button" class="px-link" id="pxRm" style="color:var(--mu)">Remove photo</button></div></div>' +
      '<form id="pxEf" novalidate>' +
      field("pxfN", "Name", "text", u.name, 'maxlength="60" autocomplete="name"') +
      field("pxfH", "Username", "text", u.handle, 'maxlength="24" autocapitalize="off" spellcheck="false"') +
      field("pxfT", "Headline", "text", u.headline, 'maxlength="80" placeholder="What you do"') +
      field("pxfB", "Bio", "textarea", u.bio, 'maxlength="300"') +
      field("pxfP", "Phone number", "tel", u.phone, 'autocomplete="tel"') +
      field("pxfL", "Location", "text", u.location, 'maxlength="80" autocomplete="address-level2"') +
      '<p class="px-err" id="pxErr" role="alert"></p><button class="px-btn" id="pxGo" type="submit">Save</button></form>' +
      '<div id="pxShopDestWrap" style="margin-top:16px"></div>'
    );
    var av = o.querySelector("#pxAv");
    function showAv(src) { av.innerHTML = src ? '<img src="' + PX.e(src) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : PX.avatar().replace(/<img[^>]*>/, ""); }
    o.querySelector("#pxPh").onclick = function () { pickPhoto(function (d) { photo = d; showAv(d); }); };
    o.querySelector("#pxRm").onclick = function () { photo = ""; var keep = PX.u.avatar; PX.u.avatar = ""; av.innerHTML = PX.avatar(); PX.u.avatar = keep; };
    o.querySelector("#pxEf").onsubmit = function (ev) {
      ev.preventDefault();
      var v = function (id) { return o.querySelector("#" + id).value; }, body = {};
      var map = { name: "pxfN", handle: "pxfH", headline: "pxfT", bio: "pxfB", phone: "pxfP", location: "pxfL" };
      Object.keys(map).forEach(function (k) { var nv = v(map[k]).trim(); if (nv !== (u[k] || "")) body[k] = nv; });
      if (photo !== null) body.avatar = photo;
      if (!Object.keys(body).length) return o.close();
      var btn = o.querySelector("#pxGo"); busy(btn, true);
      api("PATCH", "me", body).then(function (r) {
        if (!r.ok) { busy(btn, false, "Save"); o.querySelector("#pxErr").textContent = r.d.error || "Could not save."; return; }
        PX.u = r.d.user; ls.set("px_user", { id: PX.u.id, name: PX.u.name, email: PX.u.email, handle: PX.u.handle });
        done(o, "Profile saved");
      });
    };
    api("GET", "me/shopping-destination").then(function (r) {
      if (!r.ok || !r.d || !r.d.eligible || !document.body.contains(o)) return;
      var wrap = o.querySelector("#pxShopDestWrap");
      if (!wrap) return;
      function drawShopDest(st) {
        wrap.innerHTML =
          '<div style="border:1px solid var(--bd,#2b2b2e);border-radius:12px;padding:12px 14px;display:grid;gap:8px">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
              '<span style="font-size:14px;font-weight:600">Shopping Inbox Routing</span>' +
              '<span style="font-size:12px;color:' + (st.active ? 'var(--act,#2effb9)' : 'var(--mu,#a1a1aa)') + '">' + (st.active ? 'Verified & Active' : 'Not verified') + '</span>' +
            '</div>' +
            '<p class="px-p" style="margin:0;font-size:13px">Verify that your profile phone number belongs to your account to receive internal Shopping chats privately.</p>' +
            '<button type="button" class="px-btn px-sec" id="pxShopVerifyBtn" style="padding:10px 12px;font-size:14px">' + (st.active ? 'Re-verify Phone Number' : 'Verify Phone & Activate Routing') + '</button>' +
          '</div>';
        var vb = wrap.querySelector("#pxShopVerifyBtn");
        if (vb) {
          vb.onclick = function () {
            var phoneVal = o.querySelector("#pxfP").value.trim();
            if (!phoneVal) {
              o.querySelector("#pxErr").textContent = "Enter your phone number above first.";
              return;
            }
            busy(vb, true);
            api("POST", "me/shopping-destination/verify", { phone: phoneVal }).then(function (vr) {
              if (!vr.ok) {
                busy(vb, false, st.active ? "Re-verify Phone Number" : "Verify Phone & Activate Routing");
                o.querySelector("#pxErr").textContent = vr.d.error || "Verification failed.";
                return;
              }
              o.querySelector("#pxErr").textContent = "";
              PX.u.phone = phoneVal;
              drawShopDest({ active: true, verified: true });
              if (window.toast) toast("Shopping messaging verified");
            });
          };
        }
      }
      drawShopDest(r.d);
    });
  };
  PX.changePhoto = function () {
    pickPhoto(function (d) {
      api("PATCH", "me", { avatar: d }).then(function (r) {
        if (!r.ok) return window.toast && toast(r.d.error || "Could not save the photo");
        PX.u = r.d.user; refreshPages(); if (window.toast) toast("Photo updated");
      });
    });
  };

  PX.emailSheet = function () {
    if (!PX.u.hasPassword) {
      var s = sheet('<h2 class="px-h">Email</h2><p class="px-p">Your email is <b>' + PX.e(PX.u.email) + '</b>. To change it, first create a password under Change password.</p><button class="px-btn px-sec" id="pxX" type="button">Close</button>');
      s.querySelector("#pxX").onclick = s.close; return;
    }
    var o = sheet('<h2 class="px-h">Change email</h2><form id="pxEm" novalidate>' + field("pxeE", "New email", "email", "", 'autocomplete="email" autocapitalize="off"') + field("pxeP", "Current password", "password", "", 'autocomplete="current-password"') + '<p class="px-err" id="pxErr" role="alert"></p><button class="px-btn" id="pxGo" type="submit">Save email</button></form>');
    o.querySelector("#pxEm").onsubmit = function (ev) {
      ev.preventDefault(); var btn = o.querySelector("#pxGo"); busy(btn, true);
      api("POST", "me/email", { email: o.querySelector("#pxeE").value, password: o.querySelector("#pxeP").value }).then(function (r) {
        if (!r.ok) { busy(btn, false, "Save email"); o.querySelector("#pxErr").textContent = r.d.error || "Could not change email."; return; }
        PX.u = r.d.user; done(o, "Email updated");
      });
    };
  };

  PX.passwordSheet = function () {
    var has = PX.u.hasPassword;
    var o = sheet('<h2 class="px-h">' + (has ? "Change password" : "Create a password") + "</h2>" + (has ? "" : '<p class="px-p">Add a password so you can also sign in with your email.</p>') +
      '<form id="pxPf" novalidate>' + (has ? field("pxpC", "Current password", "password", "", 'autocomplete="current-password"') : "") +
      field("pxpN", "New password (8+ characters)", "password", "", 'autocomplete="new-password"') + field("pxpM", "Confirm new password", "password", "", 'autocomplete="new-password"') +
      '<p class="px-err" id="pxErr" role="alert"></p><button class="px-btn" id="pxGo" type="submit">Save password</button></form>');
    o.querySelector("#pxPf").onsubmit = function (ev) {
      ev.preventDefault(); var err = o.querySelector("#pxErr"), n = o.querySelector("#pxpN").value;
      if (n.length < 8) { err.textContent = "Password must be at least 8 characters."; return; }
      if (n !== o.querySelector("#pxpM").value) { err.textContent = "The two passwords don't match."; return; }
      var btn = o.querySelector("#pxGo"); busy(btn, true);
      api("POST", "me/password", { current: has ? o.querySelector("#pxpC").value : undefined, next: n }).then(function (r) {
        if (!r.ok) { busy(btn, false, "Save password"); err.textContent = r.d.error || "Could not change password."; return; }
        PX.u.hasPassword = true; done(o, "Password updated. Other devices were signed out.");
      });
    };
  };

  PX.passkeySheet = function () {
    function body() {
      var list = PX.pk.map(function (p) {
        return '<div class="px-pk"><span>' + PX.e(p.label || "Passkey") + "<small>Added " + new Date(p.created_at).toLocaleDateString() + '</small></span><button class="px-link" data-id="' + PX.e(p.id) + '" style="color:#ff6b6b">Remove</button></div>';
      }).join("");
      return '<h2 class="px-h">Passkeys</h2><p class="px-p">Sign in with your face, fingerprint or device PIN. No password needed.</p>' +
        (list || '<p class="px-p">You have no passkeys yet.</p>') +
        '<p class="px-err" id="pxErr" role="alert" style="margin-top:12px"></p>' +
        (window.PublicKeyCredential ? '<button class="px-btn" id="pxNew" type="button">Create a passkey on this device</button>' : '<p class="px-p">This browser does not support passkeys.</p>');
    }
    var o = sheet(body());
    function bind() {
      var nb = o.querySelector("#pxNew");
      if (nb) nb.onclick = function () { PX.createPasskey(function (ok, msg) { if (ok) { o.querySelector(".px-pan").innerHTML = body(); bind(); refreshPages(); } else o.querySelector("#pxErr").textContent = msg || ""; }); };
      Array.prototype.forEach.call(o.querySelectorAll("[data-id]"), function (b) {
        b.onclick = function () {
          api("DELETE", "passkey/" + encodeURIComponent(b.getAttribute("data-id"))).then(function (r) {
            if (r.ok) { PX.pk = r.d.passkeys; o.querySelector(".px-pan").innerHTML = body(); bind(); refreshPages(); }
          });
        };
      });
    }
    bind();
  };
  PX.createPasskey = function (cb) {
    api("POST", "passkey/register-options").then(function (o) {
      if (!o.ok) return cb(false, o.d.error);
      var d = o.d;
      return navigator.credentials.create({
        publicKey: {
          challenge: b64.dec(d.challenge), rp: d.rp,
          user: { id: b64.dec(d.user.id), name: d.user.name, displayName: d.user.displayName },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "preferred" },
          excludeCredentials: d.exclude.map(function (id) { return { type: "public-key", id: b64.dec(id) }; }),
          timeout: 60000, attestation: "none"
        }
      }).then(function (c) {
        var r = c.response;
        if (!r.getPublicKey) return cb(false, "This browser can't create passkeys for Procinity.");
        var label = /iPhone|iPad/.test(navigator.userAgent) ? "iPhone or iPad" : /Android/.test(navigator.userAgent) ? "Android phone" : /Mac/.test(navigator.userAgent) ? "Mac" : /Windows/.test(navigator.userAgent) ? "Windows PC" : "This device";
        return api("POST", "passkey/register", { id: c.id, label: label, response: { clientDataJSON: b64.enc(r.clientDataJSON), publicKey: b64.enc(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() } }).then(function (x) {
          if (x.ok) { PX.pk = x.d.passkeys; cb(true); } else cb(false, x.d.error);
        });
      });
    }).catch(function (e) {
      cb(false, e && e.name === "NotAllowedError" ? "Passkey setup was cancelled." : e && e.name === "InvalidStateError" ? "A passkey for this account already exists on this device." : "This device could not create a passkey.");
    });
  };

  PX.switchSheet = function () {
    var o = sheet('<h2 class="px-h">Switch account</h2><p class="px-p">You will be signed out of <b>' + PX.e(PX.u.email) + "</b> on this device so you can sign in with another account. Your data stays saved on the account.</p>" +
      '<button class="px-btn" id="pxGo" type="button">Sign out and switch</button><button class="px-btn px-sec" id="pxX" type="button" style="margin-top:10px">Cancel</button>');
    o.querySelector("#pxX").onclick = o.close;
    o.querySelector("#pxGo").onclick = function () { busy(this, true); PX.logout(); };
  };

  PX.deleteSheet = function () {
    var has = PX.u.hasPassword;
    var o = sheet('<h2 class="px-h">Delete account</h2><p class="px-p">This permanently deletes your account, profile and saved data. It cannot be undone.</p><form id="pxDf" novalidate>' +
      (has ? field("pxdP", "Enter your password to confirm", "password", "", 'autocomplete="current-password"') : field("pxdP", "Type DELETE to confirm", "text", "", 'autocapitalize="characters" autocomplete="off"')) +
      '<p class="px-err" id="pxErr" role="alert"></p><button class="px-btn px-danger" id="pxGo" type="submit">Delete my account</button><button class="px-btn px-sec" id="pxX" type="button" style="margin-top:10px">Cancel</button></form>');
    o.querySelector("#pxX").onclick = o.close;
    o.querySelector("#pxDf").onsubmit = function (ev) {
      ev.preventDefault(); var btn = o.querySelector("#pxGo"), v = o.querySelector("#pxdP").value; busy(btn, true);
      api("DELETE", "me", has ? { password: v } : { confirm: v }).then(function (r) {
        if (!r.ok) { busy(btn, false, "Delete my account"); o.querySelector("#pxErr").textContent = r.d.error || "Could not delete the account."; return; }
        var deletedEmail = PX.u && PX.u.email ? PX.u.email : "";
        notifyAnalyticsReset("account_deleted");
        loggingOut = true;
        clearLocalAuthState();
        if (deletedEmail) ls.set("px_recent", recent().filter(function (x) { return x.email !== deletedEmail; }));
        try { location.reload(); } catch (e) { loggingOut = false; }
      });
    };
  };

  /* ---------- wire the existing Account pages ---------- */
  PX.wire = function (o) {
    if (!o || !PX.u) return;
    var go = {
      name: PX.editProfile, phone: PX.editProfile, loc: PX.editProfile,
      email: PX.emailSheet, pw: PX.passwordSheet, pk: PX.passkeySheet,
      sw: PX.switchSheet, so: PX.logout, del: PX.deleteSheet,
      cur: function () { o.remove(); window.goMe && goMe("ShopCur"); },
      ship: function () { o.remove(); window.goMe && goMe("ShipAddr"); }
    };
    Array.prototype.forEach.call(o.querySelectorAll("[data-a]"), function (r) {
      var f = go[r.getAttribute("data-a")];
      if (f) r.onclick = function (e) { e.stopPropagation(); f(); };
    });
    ["pgEdit", "acEdit"].forEach(function (id) { var b = o.querySelector("#" + id); if (b) b.onclick = PX.editProfile; });
    var av = o.querySelector("#acAv"); if (av) av.onclick = PX.changePhoto;
    var bn = o.querySelector("#pkBanner");
    if (bn) {
      if (PX.pk.length) bn.remove();
      else bn.addEventListener("click", function (e) {
        if (e.target.closest("#pkX")) return;
        PX.createPasskey(function (ok, msg) { if (ok) { bn.remove(); if (window.toast) toast("Passkey created"); } else if (msg && window.toast) toast(msg); });
      });
    }
  };
  function hook() {
    [["openAccount", "profilePage"], ["openShopInfo", "accountPage"]].forEach(function (p) {
      var f = window[p[0]]; if (typeof f !== "function" || f._px) return;
      var w = function () { var r = f.apply(this, arguments); try { PX.wire($(p[1])); } catch (e) { console.error(e); } return r; };
      w._px = 1; window[p[0]] = w;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook); else hook();

  /* ---------- boot ---------- */
  if (document.body) splash(); else document.addEventListener("DOMContentLoaded", splash);
  var domReady = new Promise(function (res) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", res); else res(); });
  function bootFetchWithAbort(fn, ms, fallback) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var settled = false;
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        if (ctrl) { try { ctrl.abort(); } catch (e) {} }
        resolve(fallback);
      }, ms);
      Promise.resolve().then(function () {
        return fn(ctrl ? { signal: ctrl.signal } : undefined);
      }).then(function (val) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      }, function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback);
      });
    });
  }
  var revalidatingSession = false;
  PX.revalidateSession = function () {
    if (revalidatingSession) return Promise.resolve(false);
    if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(false);
    revalidatingSession = true;
    return bootFetchWithAbort(function (opts) { return api("GET", "me", null, opts); }, 6000, { ok: false, status: 408, d: {} })
      .then(function (r) {
        revalidatingSession = false;
        if (r && r.ok && r.d && r.d.user) {
          signedIn(r.d);
          return true;
        }
        return false;
      })
      .catch(function () {
        revalidatingSession = false;
        return false;
      });
  };
  Promise.all([
    domReady,
    bootFetchWithAbort(function () { return loadConfig(false); }, 3500, {}),
    bootFetchWithAbort(function (opts) { return api("GET", "me", null, opts); }, 3500, { ok: false, status: 408, d: {} })
  ]).then(function (a) {
    if (a[1] && (a[1].firebaseConfig || a[1].googleClientId)) PX.cfg = a[1];
    var scheduleFbPreload = function () {
      loadConfig(false);
    };
    var r = a[2];
    if (r.ok && r.d && r.d.user) {
      signedIn(r.d);
      scheduleFbPreload();
      return;
    }
    if (r.status === 401) {
      ls.del("px_user");
      PX.u = null;
      PX.pk = [];
      PX.synced = false;
      PX.offline = false;
      PX.guest = true;
      PX.authSettled = true;
      hideGate();
      if (window.render) { try { render(); } catch (e) { console.error(e); } }
      if (typeof PX.onAuthRefresh === "function") { try { PX.onAuthRefresh(); } catch (e) {} }
      scheduleFbPreload();
      return;
    }
    var savedUser = ls.get("px_user");
    if (savedUser && savedUser.email && (r.status === 0 || r.status === 408)) {
      PX.u = savedUser;
      PX.synced = true;
      PX.offline = (r.status === 0 || r.status === 408);
      PX.authSettled = true;
      hideGate();
      if (window.render) { try { render(); } catch (e) {} }
      if (typeof PX.onAuthRefresh === "function") { try { PX.onAuthRefresh(); } catch (e) {} }
      if (r.status === 0 && window.toast) toast("You're offline. Changes won't be saved.");
      scheduleFbPreload();
      if (PX.offline) {
        window.addEventListener("online", function onRecover() {
          window.removeEventListener("online", onRecover);
          PX.revalidateSession();
        });
      }
      return;
    }
    PX.guest = true;
    PX.authSettled = true;
    hideGate();
    if (window.render) { try { render(); } catch (e) { console.error(e); } }
    if (typeof PX.onAuthRefresh === "function") { try { PX.onAuthRefresh(); } catch (e) {} }
    scheduleFbPreload();
  }).catch(function () {
    PX.guest = true;
    PX.authSettled = true;
    hideGate();
    if (window.render) { try { render(); } catch (e) { console.error(e); } }
    if (typeof PX.onAuthRefresh === "function") { try { PX.onAuthRefresh(); } catch (e) {} }
  });
})();
