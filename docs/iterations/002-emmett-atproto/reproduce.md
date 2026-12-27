# Reproduce iteration 002

## Disposable reference PDS

Use Node.js 24, npm and Python 3. From a Cells checkout, run the following in managed scratch. It tests an archive of HEAD against the pinned published packages.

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

The launcher starts a disposable loopback PDS and DID directory, creates two fictional Accounts and one personal Space, then passes both tokens in memory through the test subprocess environment. Scratch removes server state. Retain only sanitised output.

Expect three live tests, the shared memory, SQLite and AT Protocol store contract and four application scenarios, each in its own collection in the Space. A clean reader gets only connection settings and fixture identity. It rediscovers Wildflower → Wildflower Ski Days → Kids and verifies Sam, Jo, Alex, their original IDs and six ordered events against the writer’s observations held in the parent process.

## Select the backend in a local Cells host

For an existing **disposable** PDS, set these values privately in the trusted host.

| Environment value | Purpose |
| --- | --- |
| `CELLS_STORAGE=atproto` | Selects the Space backend for `npm start` or `npm --silent run mcp` |
| `CELLS_ATPROTO_PDS` | Loopback HTTP or HTTPS PDS origin |
| `CELLS_ATPROTO_REPO` | DID of the authenticated repository owner |
| `CELLS_ATPROTO_SPACE` | Exact Space reference from `com.atproto.space.createSpace` |
| `CELLS_ATPROTO_ACCESS_TOKEN` | Owner's disposable PDS access token |
| `CELLS_ATPROTO_COLLECTION` | Dedicated collection name, default `dev.cells.event` |
| `CELLS_ATPROTO_UNRELATED_TOKEN` | Second PDS Account token for the live access test only |

Build the UI before starting HTTP. Both entry points ignore the first positional argument for AT Protocol storage and take a fake Cells Account second. The PDS credential stays with the host. Reopen with the same connection and Account.

For a provisioned loopback target, run `npm run test:atproto` inside scratch. Run [general verification](../../development/verification.md) in a separate job. It covers adapter units without a PDS. See the [design](design.md) for isolation, serialisation, batch and pagination assumptions.
