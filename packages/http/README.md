# HTTP

The [browser request handler](src/join.ts) serves the built browser UI and handles requests to `/api/execute` and `/api/query`. It checks the request origin and body, calls the [application](../application/README.md) and translates failures into HTTP responses. The [host](../host/src/join.ts) checks the Host header and routes browser and MCP requests on one listener.
