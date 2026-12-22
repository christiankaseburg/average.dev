# ---- Build Stage ----
FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests for dependency install
COPY package.json yarn.lock ./
COPY apps/christmas-party-api/package.json ./apps/christmas-party-api/

# Install all dependencies (including devDependencies for TypeScript compilation)
RUN yarn install --frozen-lockfile --production=false

# Copy source files needed for the build
COPY tsconfig.base.json ./
COPY libs/christmas-party-shared ./libs/christmas-party-shared/
COPY apps/christmas-party-api ./apps/christmas-party-api/

# Compile API + shared library (emits dist/apps/christmas-party-api and dist/libs/christmas-party-shared)
RUN cd apps/christmas-party-api && npx tsc -p tsconfig.json

# ---- Production Stage ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Install only runtime dependencies
COPY apps/christmas-party-api/package.json ./
RUN yarn install --production=true --ignore-optional && yarn cache clean

# Copy compiled output
COPY --from=builder /app/apps/christmas-party-api/dist ./dist

# Expose compiled workspace shared package to Node module resolution
RUN mkdir -p /app/node_modules/@average.dev/christmas-party-shared \
  && printf '{"name":"@average.dev/christmas-party-shared","main":"../../../dist/libs/christmas-party-shared/src/index.js"}\n' \
     > /app/node_modules/@average.dev/christmas-party-shared/package.json \
  && chown -R node:node /app

USER node

EXPOSE 2569

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:2569/api/health || exit 1

CMD ["node", "dist/apps/christmas-party-api/src/index.js"]
