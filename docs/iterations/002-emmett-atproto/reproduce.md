# Reproduce iteration 002

## Disposable reference PDS

The verified setup uses Node.js 24, npm, Python 3, and the published `@atproto/dev-env@0.10.2` and `@atproto/pds@0.7.2` packages. From the Cells worktree, run the following in managed scratch.

```sh
sudo /usr/local/sbin/pa-scratch run -- bash -s -- "$PWD" "$(git rev-parse HEAD)" <<'SH'
set -euo pipefail
mkdir cells upstream
git -C "$1" archive "$2" | tar -x -C cells
printf 'Cells archive %s, %s\n' "$2" "$(node --version)"
cd upstream
printf '{"private":true}\n' > package.json
npm install --no-audit --no-fund --save-exact @atproto/dev-env@0.10.2 @atproto/pds@0.7.2
npm ls @atproto/dev-env @atproto/pds
ln -s node_modules/@atproto packages

# Bind both disposable fixture listeners to loopback.
python3 - <<'PYTHON'
from pathlib import Path

for file, old, new in [
    ("packages/dev-env/dist/reserve-port.js", "server.listen(port)", "server.listen(port, '127.0.0.1')"),
    ("packages/dev-env/dist/plc.js", "app.listen(cfg.port ?? 0)", "app.listen(cfg.port ?? 0, '127.0.0.1')"),
]:
    path = Path(file)
    text = path.read_text()
    assert text.count(old) == 1, file
    path.write_text(text.replace(old, new))
PYTHON

cd ../cells
npm ci --no-audit --no-fund
timeout 200 node scripts/atproto-local.mjs ../upstream 2>&1 |
  sed -E '/[Aa]uthorization|[Tt]oken|[Jj]wt|[Pp]assword|Bearer |eyJ[A-Za-z0-9_-]+[.]/d'
SH
```

The launcher starts one disposable PDS and its local DID directory. It creates two fictional Accounts and one personal Space, then passes the owner and unrelated Account access tokens in the test subprocess environment. Tokens stay in memory and the disposable scratch job removes the server state. Retain only the sanitized command output for evidence.

The run expects three live Node tests, the shared store contract for memory, SQLite and AT Protocol, and four application scenarios. Each scenario uses a separate collection in the same Space. The demo checks a clean reader process that receives only the connection settings and the fixture identity. It discovers Wildflower → Wildflower Ski Days → Kids and verifies Sam, Jo and Alex, the original IDs, and the six ordered events from the PDS. The writer's observed state stays in the test parent for comparison.

## Select the backend in a local Cells host

For an already-provisioned **disposable** PDS, supply these environment values privately in the trusted host process:

| Environment value | Purpose |
| --- | --- |
| `CELLS_STORAGE=atproto` | Selects the Space backend for `npm start` or `npm --silent run mcp` |
| `CELLS_ATPROTO_PDS` | Loopback HTTP or HTTPS PDS origin |
| `CELLS_ATPROTO_REPO` | DID of the authenticated repository owner |
| `CELLS_ATPROTO_SPACE` | Exact Space reference from `com.atproto.space.createSpace` |
| `CELLS_ATPROTO_ACCESS_TOKEN` | Owner's disposable PDS access token |
| `CELLS_ATPROTO_COLLECTION` | Dedicated collection name, default `dev.cells.event` |
| `CELLS_ATPROTO_UNRELATED_TOKEN` | Second PDS Account token for the live access test only |

The HTTP host still needs the built UI. Both entry points retain their positional Account argument. The first argument is unused by AT Protocol storage. The fake Cells Account remains an application fixture, and the PDS credential belongs to the trusted host. Reopen with the same PDS connection and Cells Account. To run verification against the already-provisioned disposable target, use `npm run test:atproto` inside the scratch job. The live tests enforce a loopback target.

Use the [general verification runner](../../verification.md) in an independent scratch job for regression evidence. Its default suite has no PDS requirement and includes the adapter's unit checks. The [design](design.md) describes the expected isolation, serialization, batch and pagination assumptions.
