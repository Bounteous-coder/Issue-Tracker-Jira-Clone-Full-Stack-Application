# ---- builder: install deps, generate Prisma client, drop dev deps ----
FROM node:20-alpine AS builder
WORKDIR /app

# Prisma's engine binaries need libssl present to detect the right build at
# install/runtime; Alpine's base image doesn't ship it by default.
RUN apk add --no-cache openssl

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

# Drop devDependencies (jest, supertest, nodemon) now that the Prisma client
# has already been generated into node_modules/@prisma/client. `prisma`
# itself (the CLI) stays a real dependency — `prisma migrate deploy` runs at
# container start, below.
RUN npm prune --omit=dev

# ---- runtime: small image with only what's needed to run the server ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

RUN apk add --no-cache openssl

COPY --from=builder /app /app

EXPOSE 4000

# `prisma migrate deploy` only applies pending migrations (no-op if the
# schema is already current), so it's safe to run on every container start
# rather than needing a separate one-off release-phase step.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
