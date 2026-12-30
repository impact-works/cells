import assert from "node:assert/strict";
import { test } from "node:test";
import { Unavailable } from "@cells/application";
import { createJoinSessions } from "../src/join-sessions.js";

const matt = { did: "did:plc:fictionalmatt", handle: "matt.example.test" };
const bryan = { did: "did:plc:fictionalbryan", handle: "bryan.example.test" };

function sessionFixture() {
  let time = Date.parse("2026-12-29T20:00:00Z");
  const sessions = createJoinSessions(async (identifier) => identifier === matt.handle ? matt : bryan, () => new Date(time));
  const connection = sessions.connection(() => "http://127.0.0.1:4175");
  return {
    ...sessions,
    connection,
    challenge: () => new URL(connection.startSignIn()).hash.slice(1),
    elapse: (milliseconds: number) => { time += milliseconds; },
  };
}

test("Only the current review can bind its identity to a connection, once", async () => {
  const { challenge, connection, confirm, verify } = sessionFixture();
  const pending = challenge();
  const first = await verify(pending, matt.handle, "fictional-password");
  assert.equal(connection.principal(), undefined);
  const second = await verify(pending, bryan.handle, "fictional-password");
  assert.throws(() => confirm(pending, first.review), Unavailable);
  assert.equal(connection.principal(), undefined);
  confirm(pending, second.review);
  assert.deepEqual(connection.principal(), bryan);
  assert.throws(() => confirm(pending, second.review), Unavailable);
  connection.signOut();
  assert.equal(connection.principal(), undefined);
  assert.notEqual(challenge(), pending);
});

test("Starting over rejects a superseded challenge", async () => {
  const { challenge, connection, confirm, verify } = sessionFixture();
  const pending = challenge();
  const { review } = await verify(pending, matt.handle, "fictional-password");
  challenge();
  assert.throws(() => confirm(pending, review), Unavailable);
  assert.equal(connection.principal(), undefined);
});

test("A challenge expires before an outstanding review can bind", async () => {
  const { challenge, connection, confirm, elapse, verify } = sessionFixture();
  const pending = challenge();
  const { review } = await verify(pending, matt.handle, "fictional-password");
  elapse(10 * 60 * 1000);
  assert.throws(() => confirm(pending, review), Unavailable);
  assert.equal(connection.principal(), undefined);
});
