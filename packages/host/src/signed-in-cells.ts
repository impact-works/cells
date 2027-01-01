import { randomUUID } from "node:crypto";
import { Unavailable, type AccountCells } from "@cells/application";
import { proofOf } from "./personal-proof.js";
import { ProofRequired, type organizations } from "./organizations.js";
import type { ExistingOAuth } from "./identity.js";

type Provider = AsyncDisposable & { oauth: ExistingOAuth };
const lifetime = 600_000;

export function signedInCells(workspace: Awaited<ReturnType<typeof organizations>>, origin: () => string, provider?: (purpose: "creation" | "publication") => Provider) {
  type Intent = { purpose: "creation" | "publication"; name: string; handle: string; did: string; check(): void; finish(person: object): Promise<string> };
  const requests = new Map<string, Intent>();
  const attempts = new Map<string, { intent: Intent; client: Provider; state: string; issuer: string }>();

  function review(challenge: string) {
    const intent = requests.get(challenge);
    if (!intent) throw new Unavailable();
    intent.check();
    return intent;
  }
  const consent = {
    review: (challenge: string) => review(challenge).name,
    async start(challenge: string, cookie: string) {
      if (!provider) throw new Unavailable();
      const intent = review(challenge);
      requests.delete(challenge);
      const client = provider(intent.purpose);
      try {
        const { url, state, issuer, did } = await client.oauth.start(intent.handle);
        intent.check();
        if (did !== intent.did) throw new Unavailable();
        attempts.set(cookie, { client, intent, state, issuer });
        setTimeout(() => {
          if (attempts.delete(cookie)) void client[Symbol.asyncDispose]();
        }, lifetime).unref();
        return url.href;
      } catch (error) {
        await client[Symbol.asyncDispose]();
        throw error;
      }
    },
    async complete(cookie: string, params: URLSearchParams) {
      const attempt = attempts.get(cookie);
      if (!attempt) throw new Unavailable();
      attempts.delete(cookie);
      await using client = attempt.client;
      const { intent, issuer, state } = attempt;
      intent.check();
      if (params.has("error") || params.getAll("code").length !== 1 ||
        params.getAll("state").length !== 1 || params.get("state") !== state ||
        params.getAll("iss").length !== 1 || params.get("iss") !== issuer) throw new Unavailable();
      const person = await client.oauth.complete(params);
      intent.check();
      if (person.did !== intent.did || !proofOf(person)) throw new Unavailable();
      // Keep the scoped provider session available through the Group operation.
      return await intent.finish(person);
    },
  };
  const bind: AccountCells = (account, current, principal = account) => {
    const proof = proofOf(principal);
    const app = workspace.forAccount(account, proof, current);
    function request(purpose: Intent["purpose"], name: string, finish: Intent["finish"]) {
      if (!current() || !("handle" in principal) || typeof principal.handle !== "string") throw new Unavailable();
      const challenge = randomUUID();
      const expires = Date.now() + lifetime;
      requests.set(challenge, {
        purpose, name, handle: principal.handle, did: account.did,
        check() { if (!current() || Date.now() >= expires) throw new Unavailable(); },
        finish,
      });
      setTimeout(() => requests.delete(challenge), lifetime).unref();
      return { authorize: origin() + "/authorize#" + challenge };
    }
    return {
      query: app.query,
      async execute(command) {
        try { return await app.execute(command); }
        catch (error) {
          if (!(error instanceof ProofRequired) || !provider || proof || command.type !== "CreateOrganization") throw error;
          return request("creation", "Create " + command.name, async person =>
            (await workspace.forAccount(account, proofOf(person), current).execute(command)).id);
        }
      },
      async publishView(command) {
        try { return await app.publishView(command); }
        catch (error) {
          if (!(error instanceof ProofRequired) || !provider || proof) throw error;
          const { organizationId, databaseId, tableId } = command;
          const preview = await app.query({ type: "PreviewPublication", organizationId, databaseId, tableId });
          if (preview.type !== "PreviewPublication") throw new Unavailable();
          return request("publication", `Publish ${preview.organizationName} → ${preview.databaseName} → ${preview.tableName}. ${preview.message}`,
            async person => {
              const result = await workspace.forAccount(account, proofOf(person), current).publishView(command);
              const review = result.type === "ReviewRequired" ? "?review=publication" : "";
              return `/organizations/${organizationId}/databases/${databaseId}/tables/${tableId}${review}`;
            });
        }
      },
    };
  };
  return Object.assign(bind, { consent, readPublic: workspace.readPublic });
}
