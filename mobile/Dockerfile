# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps
WORKDIR /app

# Copy lockfile and .npmrc (legacy-peer-deps=true) first for optimal layer caching
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM deps AS test
COPY --chown=node:node . .
USER node
CMD ["sh", "-c", "npm run check:arch && npm run typecheck && npm test -- --ci"]

FROM deps AS dev
COPY --chown=node:node . .
USER node
EXPOSE 8081
ENV CI=false
CMD ["npx", "expo", "start", "--host", "localhost"]
