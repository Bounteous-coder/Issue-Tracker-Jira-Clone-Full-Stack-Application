const { PrismaClient } = require('@prisma/client');

// Singleton PrismaClient instance, shared across the app.
// In dev, reuse the client across module reloads (nodemon) to avoid exhausting
// the Postgres connection pool.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__prisma = prisma;
}

module.exports = prisma;
