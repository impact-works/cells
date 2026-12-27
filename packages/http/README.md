# HTTP

The [HTTP server](src/index.ts) serves the built browser UI and handles requests to `/api/execute` and `/api/query`. It checks the request origin and body, calls the [application](../application/README.md) and translates failures into HTTP responses. The [host](../host/src/http.ts) supplies the assets and starts the listener on loopback.
