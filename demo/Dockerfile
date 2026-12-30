FROM node:24-bookworm
WORKDIR /demo
COPY demo/package*.json ./
RUN npm ci --no-audit --no-fund
COPY packages/host/src/group-host-oauth.ts ./
COPY demo/*.mjs ./
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["node", "identity.mjs"]
