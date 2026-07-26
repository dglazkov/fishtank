# fishbowl-api — built with `docker build server/` (context is this directory).
# server/package-lock.json is a standalone lockfile for this workspace; if
# server/package.json changes, regenerate it with:
#   cp server/package.json /tmp/x/ && (cd /tmp/x && npm i --package-lock-only) \
#     && cp /tmp/x/package-lock.json server/

# --- build stage -------------------------------------------------------------
FROM node:20-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.build.json ./
COPY src ./src
RUN npx tsc -p tsconfig.build.json

# --- runtime stage -----------------------------------------------------------
FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
# Cloud Run injects PORT; default matches local dev.
ENV PORT=8787
EXPOSE 8787
CMD ["node", "dist/index.js"]
