
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis;

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  // Session en UTC : sinon l'adaptateur enregistre les dates décalées du fuseau du
  // serveur PostgreSQL (ex. 10:00 à Tunis stocké 08:00Z au lieu de 09:00Z). Invisible
  // dans l'application, mais faux pour psql, seed.js et toute autre lecture (S2-T16).
  options: "-c timezone=UTC",
});

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
