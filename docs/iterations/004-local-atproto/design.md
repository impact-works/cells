# Iteration 004 · Run the Rooms demo on a laptop

**Approved technical iteration.** Matt wants to open Cells on his Mac as **Matt**, with **NCLT** ready. He should be able to try [the 003 stories](../../story-maps/from-source-to-shared-data.md#003--publish-the-rooms-view) without signing in, configuring an AT Protocol account or compiling a Linux networking workaround.

Setup automatically authorises Cells to act for the fictional NCLT. **Only Matt's confirmation makes Rooms public.** Here, public means anyone on the laptop can read the published records without credentials. The demo never publishes to the internet.

## First working example

These are proposed commands. Start from a clean checkout with Node 24, npm and Docker Compose available.

1. Run `npm ci`, then `npm run demo`. The command starts the services, prepares the example, builds the UI and starts Cells. Follow the printed loopback link directly to **NCLT → 606 Arts Space → Rooms**. The private grid contains Metal studio, Wood studio and Gallery. There is no setup screen.
2. Review the publication summary, confirm **Publish** and wait for **Public · Published**.
3. Leave Cells open. In a second terminal, run `npm run --silent demo:yaml`. The [independent reader](../../../scripts/rooms-yaml.mjs) reads directly from Group Host using only the public origin, NCLT DID and collection. The YAML lists each Room's stable ID and Name.
4. Add **Pottery studio** in the open grid. Once Published, rerun the YAML command. It lists all four Rooms exactly once and preserves the first three IDs.

## Approaches

- **Docker Compose for AT Protocol services, native Cells** is the proposed default. Docker supplies the Linux runtime and controls which ports reach the laptop. The normal editor, Node tools, browser and YAML script stay on the laptop.
- **Native services with devenv** could manage dependencies and startup. We would still need a portable way to restrict the [Group Host listener](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/crates/group-host/src/lib.rs#L902) to the laptop.
- **A Dev Container** could also package Node and developer tools. It would add another environment for editing and running Cells. Leave that optional.

Matt chose automatic setup. Manual sign-in and consent would exercise a future onboarding journey and add steps to every fresh demo.

## Who does what

Use the [upstream development network](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/pds.mjs#L110) as the reference. Run the PDS and PLC together using a pinned npm release of [`@atproto/dev-env`](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/package.json). A developer needs only the Cells checkout.

```mermaid
flowchart TD
  subgraph Docker[Local Compose services]
    P[Matt's personal PDS] -->|registers Matt| D[Development PLC directory]
    S[One-time setup] -->|requests proof as Matt| P
    S -->|creates NCLT and authorises Cells| G[Group Host · NCLT's PDS]
    G -->|looks up Matt| D
  end
  B[Browser as Matt] --> C[Cells on the laptop]
  C -->|private events and approved public records| G
  Y[Independent YAML reader] -->|anonymous reads| G
```

- **Matt's local PDS** hosts a fictional account. Setup requests [short-lived proof for each member operation](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/world.mjs#L68-L82). The upstream development PLC directory lets Group Host find Matt's public key to check that proof. No Cells-built identity service is needed.
- **Group Host** [creates the group for Matt](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/world.mjs#L178-L199). Setup creates NCLT's private Space, revokes the temporary setup grant and obtains the scoped group OAuth grant used in 003. NCLT's private Space holds separate Data and Publishing event streams. Its public repository receives the Rooms Lexicon and Room records only after confirmation. Matt's personal PDS stores no Rooms.
- **Cells** still binds the demo Account to Matt on the server. The real group grant lets Cells read and append private events and create the approved public records. Keep [003's domain model and publication rules](../003-publish-the-rooms-view/design.md) unchanged.

## Startup and recovery

I propose these defaults for startup and recovery.

- Pin Group Host 0.15.0 and specify `platform: linux/amd64` for that service. The [release image](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/.knotless/image.sh#L107) needs emulation on Apple Silicon. Verify it on a Mac before claiming support.
- Keep the personal PDS and PLC internal. [Publish only the Group Host port to 127.0.0.1](https://docs.docker.com/engine/network/port-publishing/). Set `PUBLIC_URL` to the same loopback origin and fixed port that setup and native Cells use for signed requests. Sharing a network namespace inside Compose is one option. Keep Cells on laptop loopback, default port 4173.
- Only on this disposable host, use [upstream's test setting](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/world.mjs#L126-L150) `INVITE_REQUIRED=false` so the newly created Matt account can create NCLT. Keep NCLT membership invite-only and the Space private. Point the PLC directory, handle resolution, actor search and signup at local services. Disable public crawlers and external DNS lookups for the fixture.
- Wait for readiness with a deadline. Report the failing service or occupied port and a recovery step. Never fall back to live identities or a remote service. Use fictional data only.
- Keep the rotating refresh token and proof key in an owner-only file outside the checkout and served assets. Preserve atomic replacement and one Cells process per grant. Keep credentials out of arguments, logs and YAML. Give the reader separate public connection details.
- Seed once per fresh network. If Cells is launched again against a healthy demo with a valid grant, reuse it without provisioning or seeding. If another Cells process owns the grant, stop the new launch before it can rotate credentials. If state is inconsistent, explain how to reset and what will be lost. The optional `npm run demo:reset` removes only this demo's network, data and credentials.

## Evidence and stopping point

Check the connection between Docker and native Cells early. Start the pinned images, authenticate Matt through the local PDS, obtain NCLT's grant from Group Host, then read and append through the native Cells process. Check image architecture, any required emulation, port bindings, proof URLs and the ability to rotate the credential file. Demonstrate the example on an Apple Silicon Mac and Linux. Record what actually ran on each platform.

Reuse the [Rooms scenarios](../../../tests/features/publish-rooms.feature) and [live Group Host tests](../../../tests/group-host-live.test.ts). The existing tests cover cancellation, reading YAML while Cells is stopped and catching up after a restart. Keep those checks in automation. Give live tests a disposable instance isolated from the interactive demo. Add focused coverage only for gaps in the new setup. Explore a second launch with the port occupied and verify the first demo remains intact. Save evidence using the [verification guide](../../verification.md).

Proposed verification hosts are Matt's Mac and a Docker-enabled Linux runner such as [GitHub's Ubuntu 24.04 image](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md). PA currently has no Docker. Keep the existing 003 fixture until the opt-in `npm run test:group-host` passes on its Compose replacement. Then retire the custom identity server, binary extraction and C bind override. The live Group Host suite will require Compose. Preserve the SQLite workflow, the standalone 002 experiment and the ordinary test suite without Docker. Keep PA's scratch controls outside the portable demo.

Stop at the independent YAML output. No new product controls, domain commands, events, real sign-in, administrator handover, internet deployment or website build. The builder owns the Compose layout, compatible version pins and readiness checks.
