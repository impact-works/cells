# Reproduce iteration 002

## Disposable reference PDS

Run inside an admitted managed scratch job. Use a Node 24 host with Corepack and the build prerequisites of the [reference atproto checkout](https://github.com/bluesky-social/atproto/tree/3cacbcf2f13de246d727586d9dd5f89976b14e0c). From the Cells worktree, start the wrapper with the checkout path and exact revision.

```sh
sudo /usr/local/sbin/pa-scratch run --keep -- bash -s -- "$PWD" "$(git rev-parse HEAD)" <<'SH'
set -euo pipefail
source_checkout=$1
source_revision=$2
mkdir cells
git -C "$source_checkout" archive "$source_revision" | tar -x -C cells
git clone --no-checkout https://github.com/bluesky-social/atproto.git atproto
git -C atproto checkout --detach 3cacbcf2f13de246d727586d9dd5f89976b14e0c
(
  cd atproto
  # Bind both upstream development fixture services to loopback.
  python3 - <<'PY'
from pathlib import Path

for file, old, new in [
    ("packages/dev-env/src/reserve-port.ts", "server.listen(port)", "server.listen(port, '127.0.0.1')"),
    ("packages/dev-env/src/plc.ts", "app.listen(cfg.port ?? 0)", "app.listen(cfg.port ?? 0, '127.0.0.1')"),
]:
    path = Path(file)
    text = path.read_text()
    assert text.count(old) == 1, file
    path.write_text(text.replace(old, new))
PY
  corepack pnpm install --frozen-lockfile
  corepack pnpm run build
)
cd cells
npm ci
node scripts/atproto-local.mjs ../atproto 2>&1 | tee ../atproto-checks.log
SH
```

The launcher starts the upstream `TestNetworkNoAppView` fixture with one reference PDS and its local DID directory. It creates two fictional PDS Accounts through XRPC and provisions one Space with `com.atproto.personalspace.policy`. It gives the test subprocess the full Access session of the repository owner and a second Account session for the denial check. The launcher keeps these credentials in process memory and passes them in the child environment. The bootstrap and tests do not print the credentials. The job ends with the server closed. Protect retained scratch evidence as it also contains disposable server state. Preserve the sanitized `atproto-checks.log` and dispose of the job through the managed scratch workflow after recording the result.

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
