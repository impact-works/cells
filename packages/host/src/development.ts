import { resolve } from "node:path";
import { createServer } from "vite";
import type { Server } from "node:http";

// The public origin stays the same across a production build and live edits.
export async function developmentServer(parent: Server, origin?: string) {
  const root = resolve(import.meta.dirname, "../../ui");
  const server = await createServer({
    root, configFile: false, envFile: false,
    plugins: [{
      name: "cells",
      transformIndexHtml: html => html.replace("<head>", '<head><meta name="cells-mode" content="join">' +
        '<meta name="cells-organizations" content="enabled"><meta name="cells-assistants" content="enabled">'),
    }],
    server: {
      middlewareMode: true, hmr: { server: parent }, cors: false,
      allowedHosts: origin ? [new URL(origin).hostname] : [],
      fs: { allow: [root, resolve(root, "../application/src"), resolve(root, "../../node_modules")] },
    },
  });
  return { middlewares: server.middlewares, [Symbol.asyncDispose]: () => server.close() };
}
