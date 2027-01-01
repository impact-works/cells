import type { ServiceProof } from "./provision.js";

// Keep the PDS credential off all objects that might be returned to a user.
const proofs = new WeakMap<object, { proof: ServiceProof; expiresAt: number }>();
export function withProof<T extends object>(target: T, source: object | ServiceProof, expiresAt = Infinity): T {
  const supplied = typeof source === "function" ? { proof: source as ServiceProof, expiresAt } : proofs.get(source);
  if (supplied) proofs.set(target, supplied);
  return target;
}
export function proofOf(principal: object) {
  const entry = proofs.get(principal);
  if (entry && entry.expiresAt > Date.now()) return entry.proof;
}
