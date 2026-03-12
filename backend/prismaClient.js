const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const pg = require("pg");

const globalForPrisma = globalThis;

const { Pool } = pg;

function requireEnv(name) {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required env var: ${name}`);
  return val;
}

const connectionString = process.env.DATABASE_URL || requireEnv("DATABASE_URL");
const pool = globalForPrisma.__pgPool || new Pool({ connectionString });
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__pgPool = pool;
}

const adapter = new PrismaPg(pool);
const prisma =
  globalForPrisma.__prisma || new PrismaClient({ adapter, log: ["error"] });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}

module.exports = { prisma };

