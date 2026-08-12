# ---- builder: install deps, generate Prisma client, drop dev deps ----
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

# Drop devDependencies (jest, supertest, nodemon, prisma CLI) now that the
# Prisma client has already been generated into node_modules/@prisma/client.
RUN npm prune --omit=dev

# ---- runtime: small image with only what's needed to run the server ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app /app

EXPOSE 4000

CMD ["node", "src/server.js"]
