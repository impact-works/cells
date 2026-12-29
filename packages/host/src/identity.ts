import { Unavailable, type IdentityOptions } from "@cells/application";
import { z } from "zod";
import type { VerifyCredentials } from "./join-sessions.js";

const pds = "http://127.0.0.1:2583";
const inbox = "http://127.0.0.1:8025/api/v1/send";
const session = z.object({ did: z.string().regex(/^did:[a-z0-9]+:\S+$/), handle: z.string().min(1) });

function post(url: string, body: object) {
  return fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    redirect: "error", signal: AbortSignal.timeout(5_000),
  });
}

export const verifyLocalCredentials: VerifyCredentials = async (identifier, password) => {
  const response = await post(`${pds}/xrpc/com.atproto.server.createSession`, { identifier, password });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Unavailable();
  }
  return session.parse(await response.json());
};

export const submitToLocalInbox: IdentityOptions["submit"] = async ({ email, subject, text }) => {
  const response = await post(inbox, {
    From: { Email: "cells@example.test" }, To: [{ Email: email }], Subject: subject, Text: text,
  });
  await response.body?.cancel();
  if (response.ok) return "Sent";
  if (response.status >= 400 && response.status < 500 && response.status !== 408) return "Failed";
  return "Unknown";
};
