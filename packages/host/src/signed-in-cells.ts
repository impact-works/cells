import { randomUUID } from "node:crypto";
import { Unavailable, type AccountCells } from "@cells/application";
import type { JoinPrincipal } from "@cells/http";
import { proofOf } from "./personal-proof.js";
import { ProofRequired, type organizations } from "./organizations.js";
import type { ExistingOAuth } from "./identity.js";

type Provider = AsyncDisposable & { oauth: ExistingOAuth };
const lifetime = 600_000;

export function signedInCells(
  workspace: Awaited<ReturnType<typeof organizations>>,
  origin: () => string,
  provider?: (purpose: "creation" | "publication") => Provider,
  verifyEmail?: (email: string, password: string) => Promise<JoinPrincipal>,
) {
  type Intent = {
    purpose: "creation" | "publication";
    name: string;
    principal: JoinPrincipal;
    accountId: string;
    check(): void;
    finish(person: object): Promise<string>;
  };
  type Attempt =
    | { kind: "provider"; intent: Intent; client: Provider; state: string; issuer: string }
    | { kind: "publication-review"; path: string; accountId: string };
  const requests = new Map<string, Intent>();
  const attempts = new Map<string, Attempt>();

  function review(challenge: string) {
    const intent = requests.get(challenge);
    if (!intent) throw new Unavailable();
    intent.check();
    return intent;
  }
  const consent = {
    review: (challenge: string) => review(challenge).name,
    reviewDetails(challenge: string, browserDid?: string) {
      const { name: action, principal } = review(challenge);
      if (browserDid && browserDid !== principal.did) throw new Unavailable();
      return { action, ...("email" in principal && { email: principal.email }) };
    },
    async reauthenticate(challenge: string, password: string, browserDid?: string) {
      const intent = review(challenge);
      const { principal } = intent;
      if (!verifyEmail || !("email" in principal) || (browserDid && browserDid !== principal.did)) throw new Unavailable();
      const person = await verifyEmail(principal.email, password);
      if (person.did !== principal.did || !proofOf(person) || review(challenge) !== intent) throw new Unavailable();
      requests.delete(challenge);
      return intent.finish(person);
    },
    async start(challenge: string, cookie: string) {
      if (!provider) throw new Unavailable();
      const intent = review(challenge);
      if (!("handle" in intent.principal)) throw new Unavailable();
      requests.delete(challenge);
      const client = provider(intent.purpose);
      try {
        const { url, state, issuer, did } = await client.oauth.start(intent.principal.handle);
        intent.check();
        if (did !== intent.principal.did) throw new Unavailable();
        attempts.set(cookie, { kind: "provider", client, intent, state, issuer });
        setTimeout(() => {
          const remaining = attempts.get(cookie);
          attempts.delete(cookie);
          if (remaining?.kind === "provider") void client[Symbol.asyncDispose]();
        }, lifetime).unref();
        return url.href;
      } catch (error) {
        await client[Symbol.asyncDispose]();
        throw error;
      }
    },
    async complete(cookie: string, params: URLSearchParams) {
      const attempt = attempts.get(cookie);
      if (attempt?.kind !== "provider") throw new Unavailable();
      attempts.delete(cookie);
      await using client = attempt.client;
      const { intent, issuer, state } = attempt;
      intent.check();
      if (params.has("error") || params.getAll("code").length !== 1 ||
        params.getAll("state").length !== 1 || params.get("state") !== state ||
        params.getAll("iss").length !== 1 || params.get("iss") !== issuer) throw new Unavailable();
      const person = await client.oauth.complete(params);
      intent.check();
      if (person.did !== intent.principal.did || !proofOf(person)) throw new Unavailable();
      // Keep the scoped provider session available through the Group operation.
      const path = await intent.finish(person);
      if (intent.purpose === "publication" && path.endsWith("?review=publication")) {
        intent.check();
        attempts.set(cookie, { kind: "publication-review", path, accountId: intent.accountId });
      }
      return path;
    },
    publicationReturn(cookie: string, path: string) {
      const attempt = attempts.get(cookie);
      if (attempt?.kind === "publication-review" && attempt.path === path) return { path: attempt.path, accountId: attempt.accountId };
    },
  };
  const bind: AccountCells = (account, current, principal = account) => {
    function request(purpose: Intent["purpose"], name: string, finish: (person: object, active: () => boolean) => Promise<string>) {
      if (!current()) throw new Unavailable();
      let person: JoinPrincipal;
      if (verifyEmail && "email" in principal && typeof principal.email === "string") {
        person = { email: principal.email, did: account.did };
      } else if (provider && "handle" in principal && typeof principal.handle === "string") {
        person = { handle: principal.handle, did: account.did };
      } else throw new Unavailable();
      const challenge = randomUUID();
      const expires = Date.now() + lifetime;
      const active = () => current() && Date.now() < expires;
      requests.set(challenge, {
        purpose, name, principal: person, accountId: account.id,
        check() { if (!active()) throw new Unavailable(); },
        finish(verified) { return finish(verified, active); },
      });
      setTimeout(() => requests.delete(challenge), lifetime).unref();
      return { authorize: origin() + "/group/authorize#" + challenge };
    }
    return {
      query: workspace.forAccount(account, undefined, current).query,
      async execute(command) {
        const proof = proofOf(principal);
        const app = workspace.forAccount(account, proof, current);
        try { return await app.execute(command); }
        catch (error) {
          if (!(error instanceof ProofRequired) || proof || command.type !== "CreateOrganization") throw error;
          return request("creation", "Create " + command.name, async (person, active) =>
            (await workspace.forAccount(account, proofOf(person), active).execute(command)).id);
        }
      },
      async publishView(command) {
        const proof = proofOf(principal);
        const app = workspace.forAccount(account, proof, current);
        try { return await app.publishView(command); }
        catch (error) {
          if (!(error instanceof ProofRequired) || proof) throw error;
          const { organizationId, databaseId, tableId } = command;
          const preview = await app.query({ type: "PreviewPublication", organizationId, databaseId, tableId });
          if (preview.type !== "PreviewPublication") throw new Unavailable();
          return request("publication", `Publish ${preview.organizationName} → ${preview.databaseName} → ${preview.tableName}. ${preview.message}`,
            async (person, active) => {
              const result = await workspace.forAccount(account, proofOf(person), active).publishView(command);
              const review = result.type === "ReviewRequired" ? "?review=publication" : "";
              return `/organizations/${organizationId}/databases/${databaseId}/tables/${tableId}${review}`;
            });
        }
      },
    };
  };
  return Object.assign(bind, { consent, readPublic: workspace.readPublic });
}
