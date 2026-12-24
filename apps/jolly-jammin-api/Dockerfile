# ---- Build Stage ----
FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests for dependency install
COPY package.json yarn.lock ./
COPY apps/jolly-jammin-api/package.json ./apps/jolly-jammin-api/

# Install all dependencies (including devDependencies for TypeScript compilation)
RUN yarn install --frozen-lockfile --production=false

# Copy source files needed for the build
COPY tsconfig.base.json ./
COPY libs/jolly-jammin-shared ./libs/jolly-jammin-shared/
COPY apps/jolly-jammin-api ./apps/jolly-jammin-api/

# Compile API + shared library (emits dist/apps/jolly-jammin-api and dist/libs/jolly-jammin-shared)
RUN cd apps/jolly-jammin-api && npx tsc -p tsconfig.json

# ---- Production Stage ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Install only runtime dependencies
COPY apps/jolly-jammin-api/package.json ./
RUN yarn install --production=true --ignore-optional && yarn cache clean

# Copy compiled output
COPY --from=builder /app/apps/jolly-jammin-api/dist ./dist

# Expose compiled workspace shared package to Node module resolution
RUN mkdir -p /app/node_modules/@average.dev/jolly-jammin-shared \
  && printf '{"name":"@average.dev/jolly-jammin-shared","main":"../../../dist/libs/jolly-jammin-shared/src/index.js"}\n' \
     > /app/node_modules/@average.dev/jolly-jammin-shared/package.json \
  && chown -R node:node /app

USER node

EXPOSE 2569

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:2569/api/health || exit 1

CMD ["node", "dist/apps/jolly-jammin-api/src/index.js"]
