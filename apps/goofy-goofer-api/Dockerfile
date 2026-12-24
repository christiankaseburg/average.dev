# ---- Build Stage ----
FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests for dependency install
COPY package.json yarn.lock ./
COPY apps/goofy-goofer-api/package.json ./apps/goofy-goofer-api/

# Install all dependencies (including devDependencies for TypeScript compilation)
RUN yarn install --frozen-lockfile --production=false

# Copy source files needed for the build
COPY tsconfig.base.json ./
COPY libs/goofy-goofer-shared ./libs/goofy-goofer-shared/
COPY apps/goofy-goofer-api ./apps/goofy-goofer-api/

# Compile API + shared library (emits dist/apps/goofy-goofer-api and dist/libs/goofy-goofer-shared)
RUN cd apps/goofy-goofer-api && npx tsc -p tsconfig.json

# ---- Production Stage ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Install only runtime dependencies
COPY apps/goofy-goofer-api/package.json ./
RUN yarn install --production=true --ignore-optional && yarn cache clean

# Copy compiled output
COPY --from=builder /app/apps/goofy-goofer-api/dist ./dist

# Expose compiled workspace shared package to Node module resolution
RUN mkdir -p /app/node_modules/@average.dev/goofy-goofer-shared \
  && printf '{"name":"@average.dev/goofy-goofer-shared","main":"../../../dist/libs/goofy-goofer-shared/src/index.js"}\n' \
     > /app/node_modules/@average.dev/goofy-goofer-shared/package.json \
  && chown -R node:node /app

USER node

EXPOSE 2569

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:2569/api/health || exit 1

CMD ["node", "dist/apps/goofy-goofer-api/src/index.js"]
