# Iteration 004 · Run the Rooms demo on a laptop

**Proposed technical iteration.** Matt wants to open Cells on his Mac as **Matt**, with **NCLT** ready. He should be able to try [the 003 stories](../../story-maps/from-source-to-shared-data.md#003--publish-the-rooms-view) without signing in, configuring an AT Protocol account or compiling a Linux networking workaround.

Setup automatically authorises Cells to act for the fictional NCLT. **Only Matt's confirmation makes Rooms public.** Here, public means anyone on the laptop can read the published records without credentials. The demo never publishes to the internet.

## First working example

These are proposed commands. Start from a clean checkout with Node 24, npm and Docker Compose available.

1. Run `npm ci`, then `npm run demo`. The command starts the services, prepares the example, builds the UI and starts Cells. Follow the printed loopback link directly to **NCLT → 606 Arts Space → Rooms**. The private grid contains Metal studio, Wood studio and Gallery. There is no setup screen.
2. Review the publication summary and cancel. An anonymous reader still finds neither the Rooms Lexicon nor any Rooms. Confirm **Publish** on a second preview and wait for **Public · Published**.
3. Stop Cells with Ctrl+C. Run `npm run --silent demo:yaml`. The [independent reader](../../../scripts/rooms-yaml.mjs) prints YAML containing only three stable IDs and Names. It needs only the public origin, NCLT DID and collection. It works without access to the private configuration.
4. Run `npm run demo` again. Reopen the same public View with the same records and no new approval. Add **Pottery studio**. Once Published, read the YAML again. It lists four Rooms exactly once and preserves the first three IDs.
5. Stop Cells and run `npm run demo:reset` to remove just this disposable network, its data and its credentials. The next start opens a fresh private example.

## Approaches

- **Docker Compose for AT Protocol services, native Cells** is the proposed default. Docker supplies the Linux runtime and controls which ports reach the laptop. The normal editor, Node tools, browser and YAML script stay on the laptop.
- **Native services with devenv** could manage dependencies and startup. We would still need a portable way to restrict the [Group Host listener](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/crates/group-host/src/lib.rs#L902) to the laptop.
- **A Dev Container** could also package Node and developer tools. It would add another environment for editing and running Cells. Leave that optional.

Matt chose automatic setup. Manual sign-in and consent would exercise a future onboarding journey and add steps to every fresh demo.

## Who does what

Use the [upstream development network](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/harness/pds.mjs#L110) as the reference. Pin the service versions. Reuse the development PDS and PLC setup from [002](../../../scripts/atproto-local.mjs) where practical.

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

- Run setup alongside the services. Keep the personal PDS and PLC internal. [Publish only the Group Host port to 127.0.0.1](https://docs.docker.com/engine/network/port-publishing/). Keep Cells on laptop loopback, default port 4173. Prove that the Group Host origin used during authorisation also works for requests signed on the laptop. Sharing a network namespace inside Compose is one option for consistent loopback addresses.
- Wait for readiness with a deadline. Report the failing service or occupied port and a recovery step. Never fall back to live identities or a remote service. Use fictional data only.
- Keep the rotating refresh token and proof key in an owner-only file outside the checkout and served assets. Preserve atomic replacement and one Cells process per grant. Keep credentials out of arguments, logs and YAML. Give the reader separate public connection details.
- Ctrl+C stops Cells alone. With the network running, reuse the same NCLT, Space, grant and [seeded IDs](../../../scripts/nclt-demo.ts). A restart must preserve additions, pending work and publication history without duplicating events. If an existing demo has missing or inconsistent state, explain how to reset and what will be lost. Never silently recreate a published example. Recovery after losing the disposable network is outside this iteration.

## Evidence and stopping point

Check the connection between Docker and native Cells early. Start the pinned images, authenticate Matt through the local PDS, obtain NCLT's grant from Group Host, then read and append through the native Cells process. Check image architecture, any required emulation, port bindings, proof URLs and the ability to rotate the credential file. Demonstrate the example on an Apple Silicon Mac and Linux. Record what actually ran on each platform.

Reuse the [Rooms scenarios](../../../tests/features/publish-rooms.feature) and [live Group Host tests](../../../tests/group-host-live.test.ts). Give live tests a disposable instance isolated from the interactive demo. Add focused coverage for the new setup and restart boundary where existing checks fall short. Explore a second launch with the port occupied and verify the first demo remains intact. Save evidence using the [verification guide](../../verification.md).

Once the replacement passes, retire the 003 custom identity server, binary extraction, C bind override and demo dependency on a managed scratch job. Keep host-specific resource controls outside the portable demo. Preserve the SQLite workflow, the standalone 002 experiment and the ordinary test suite without Docker.

Stop at the independent YAML output. No new product controls, domain commands, events, real sign-in, administrator handover, internet deployment or website build. The builder owns the Compose layout, compatible version pins and readiness checks.
