FROM node:22-bookworm-slim AS build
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

# One image for the web app, the worker and migrations. The worker and migration script run with
# tsx, so dev dependencies stay installed.
FROM build AS runtime
# pg_dump 18, to match the Postgres server, for the nightly backup job.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl gnupg lsb-release postgresql-common \
    && /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y \
    && apt-get install -y --no-install-recommends postgresql-client-18 \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
USER node
CMD ["node", "build"]
