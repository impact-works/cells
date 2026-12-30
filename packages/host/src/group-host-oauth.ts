import { createHash, randomUUID } from "node:crypto";
import { SignJWT, type JWK } from "jose";

export function tokenHash(text: string) {
  return createHash("sha256").update(text).digest("base64url");
}

export function groupHostProof(key: CryptoKey, jwk: JWK) {
  let nonce: string | undefined;
  return async (request: Request, token?: string) => {
    const url = new URL(request.url);
    async function send() {
      const proof = await new SignJWT({
        htm: request.method, htu: url.origin + url.pathname,
        ...(token && { ath: tokenHash(token) }), ...(nonce && { nonce }),
      }).setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
        .setIssuedAt().setJti(randomUUID()).sign(key);
      const prepared = request.clone();
      prepared.headers.set("DPoP", proof);
      if (token) prepared.headers.set("Authorization", `DPoP ${token}`);
      const response = await fetch(prepared, { redirect: "error" });
      const next = response.headers.get("DPoP-Nonce");
      if (next) nonce = next;
      return { response, next };
    }

    const { response, next } = await send();
    if (next && (
      (token && response.status === 401 && response.headers.get("WWW-Authenticate")?.includes('error="use_dpop_nonce"'))
      || (!token && (response.status === 400 || response.status === 401)
        && (await response.clone().json().catch(() => undefined))?.error === "use_dpop_nonce")
    )) {
      await response.body?.cancel();
      return (await send()).response;
    }
    return response;
  };
}
