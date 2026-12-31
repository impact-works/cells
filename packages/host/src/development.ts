import { resolve } from "node:path";
import { createServer } from "vite";
import { webOrigin } from "./installation.js";

// The public origin stays the same across a production build and live edits.
export async function developmentServer(target: string, oauth: boolean) {
  const root = resolve(import.meta.dirname, "../../ui");
  const server = await createServer({
    root, configFile: false, envFile: false,
    plugins: [{
      name: "cells",
      transformIndexHtml: html => html.replace("<head>", '<head><meta name="cells-mode" content="join">' +
        '<meta name="cells-organizations" content="enabled">' + (oauth ? '<meta name="cells-identity" content="oauth">' : "")),
    }],
    server: {
      host: "127.0.0.1", port: Number(new URL(webOrigin).port), strictPort: true, cors: false,
      fs: { allow: [root, resolve(root, "../application/src"), resolve(root, "../../node_modules")] },
      proxy: {
        "^/api/(?!views/)": {
          target, changeOrigin: true,
          configure(proxy) {
            proxy.on("proxyReq", (out, request) => {
              if (request.headers.origin === webOrigin && request.headers.host === new URL(webOrigin).host) {
                out.setHeader("origin", target);
              }
            });
          },
        },
      },
    },
  });
  try { await server.listen(); }
  catch (error) { await server.close(); throw error; }
  return { [Symbol.asyncDispose]: () => server.close() };
}
