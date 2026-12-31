import { runCli } from "./_common.mjs";

runCli().catch((err) => {
  console.error("[run-daily-audit] Error:", err.message || err);
  process.exit(1);
});
