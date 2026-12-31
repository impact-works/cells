// Exercise the parser installed with the development PDS against Cells' actual request.
import assert from "node:assert/strict";
import { ScopePermissions } from "@atproto/oauth-scopes";

const permissions = new ScopePermissions(process.argv[2]);
const aud = "did:web:localhost%3A42600#atgrp";
for (const lxm of ["org.atgrp.internal.provisionGroup", "org.atgrp.internal.approveAuthorization"]) {
  assert.ok(permissions.allowsRpc({ aud, lxm }));
  assert.ok(!permissions.allowsRpc({ aud: "did:web:other.test#atgrp", lxm }));
}
assert.ok(!permissions.allowsRpc({ aud, lxm: "com.atproto.repo.createRecord" }));
