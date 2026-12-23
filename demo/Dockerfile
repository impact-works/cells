FROM node:24-bookworm
WORKDIR /demo
COPY demo/package*.json ./
RUN npm ci --no-audit --no-fund
COPY packages/local/src/group-host-oauth.ts ./
COPY demo/*.mjs ./
USER node
CMD ["node", "identity.mjs"]
