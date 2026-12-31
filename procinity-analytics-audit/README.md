# Procinity — Independent Analytics Audit Runner

Standalone, zero-dependency Node.js 22+ tool for independently auditing Procinity's production Cloudflare D1 database (`procinity`, ID `17c6024d-df21-48d4-9be9-afbbbbe2d770`) using **strictly read-only access**, comparing direct SQL (`Source B`) and raw-row JavaScript recalculation (`Source C`) against optional admin dashboard exports (`Source A`), and publishing tamper-evident canonical snapshots to independent S3 Object Lock (`COMPLIANCE`) storage.

## Guarantees
- **Procinity remains completely untouched**: Runs outside the Procinity Worker and never executes writes, DDL, deployments, or auth requests against Procinity.
- **Read-only enforcement**: Rejects non-`SELECT`/non-`WITH`/non-`PRAGMA table_info`/`index_list` SQL, multi-statement `;`, and any mutating keywords before making network requests.
- **Separate WORM storage & detached anchoring**: Requires `If-None-Match: *` and Object Lock `COMPLIANCE` mode; verifies `ListObjectVersions` (1 version per key, 0 delete markers) and canonical SHA-256 chain integrity.

## Quick Commands
- Run automated tests:
  ```bash
  npm test
  ```
- Local dry run (explicitly isolated as `local_dev`, never `production_d1`):
  ```bash
  node src/cli/run-daily-audit.mjs --local-db=../.data/procinity.db --dry-run --out-dir=./tmp-local-out
  ```
- Live Phase 1 read-only baseline against production D1 (requires `.env` / CI secrets):
  ```bash
  node src/cli/run-baseline.mjs --out-dir=./baseline-out
  ```
- Live audit with exported `/api/admin/analytics` JSON comparison:
  ```bash
  node src/cli/run-daily-audit.mjs --source-a-file=./dashboard-export.json
  ```
- Independent verification of WORM bucket & hash chain:
  ```bash
  node src/cli/verify-snapshots.mjs --prefix=production_d1/daily/
  ```
