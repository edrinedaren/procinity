import { runCli } from "./_common.mjs";

runCli("baseline").catch((err) => {
  console.error("[run-baseline] Error:", err.message || err);
  process.exit(1);
});
