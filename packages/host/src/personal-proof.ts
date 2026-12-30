import type { ServiceProof } from "./provision.js";

// Keep the PDS credential off all objects that might be returned to a user.
const proofs = new WeakMap<object, ServiceProof>();
export function withProof<T extends object>(target: T, source: object | ServiceProof): T {
  const proof = typeof source === "function" ? source as ServiceProof : proofs.get(source);
  if (proof) proofs.set(target, proof);
  return target;
}
export const proofOf = (principal: object) => proofs.get(principal);
