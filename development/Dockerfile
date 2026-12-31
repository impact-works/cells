FROM node:24-bookworm
WORKDIR /development
COPY development/package*.json ./
RUN npm ci --no-audit --no-fund
COPY development/*.mjs ./
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["node", "network.mjs"]
