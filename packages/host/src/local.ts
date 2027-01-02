// Match the loopback network in compose.yaml. The optional development
// identities are provisioned on the PDS independently of Cells startup.
export const webPort = 4175;
export const webOrigin = `http://127.0.0.1:${webPort}`;
export const pds = "http://127.0.0.1:2583";
export const localPdsIssuer = "http://localhost:2583";
export const localDidDirectory = "http://127.0.0.1:2585";
export const inbox = "http://127.0.0.1:8025/api/v1/send";
export const groupHost = "http://127.0.0.1:42600";
export const groupAudience = "did:web:localhost%3A42600#atgrp";
export const operatorHandle = "admin.test";
