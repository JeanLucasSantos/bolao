import "dotenv/config";
import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";

config({ path: [".env", "env"] });

// Cliente do Prisma usado para conversar com o PostgreSQL.
// Ele é o ponto central para criar usuários, partidas, palpites e manter a relação entre esses dados.

function normalizePostgresUrl(url: string | undefined) {
  if (!url) return undefined;

  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("supabase.com") || parsed.hostname.includes("pooler.supabase.com")) {
      parsed.searchParams.set("sslmode", "require");
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const localDatabaseUrl = "postgresql://postgres:postgres@127.0.0.1:5432/bolao?schema=public";
const databaseUrl = normalizePostgresUrl(process.env.DIRECT_URL || process.env.DATABASE_URL) || localDatabaseUrl;

const prisma = new PrismaClient({
  datasources: {
    db: { url: databaseUrl },
  },
});

export default prisma;
