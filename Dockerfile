ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The SvelteKit build imports the server config, so it needs placeholder values. None are kept.
RUN DATABASE_URL=postgres://build:buildplaceholder1@localhost:5432/build \
    S3_ENDPOINT=http://localhost:9000 S3_ACCESS_KEY=buildplaceholder S3_SECRET_KEY=buildplaceholder1 \
    S3_BUCKET=magpie BETTER_AUTH_SECRET=build-placeholder-build-placeholder-12345 \
    ORIGIN=http://localhost:3000 PASSKEY_RP_ID=localhost CLIENT_IP_HEADER=none \
    UPLOAD_MAX_BYTES=52428800 BODY_SIZE_LIMIT=53477376 \
    pnpm build
# The worker, migration and import scripts are bundled so the runtime needs no TypeScript tooling.
RUN pnpm build:runtime

# One image for the web app, the worker and migrations, with production dependencies only.
FROM ${NODE_IMAGE} AS runtime
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=build /app/build ./build
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
EXPOSE 3000
USER node
CMD ["node", "build"]
