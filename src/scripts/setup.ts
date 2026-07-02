import "dotenv/config";
import { config } from "dotenv";
import { execSync } from "child_process";

config({ path: [".env", "env"] });
import prisma from "../database/postgres";
import { connectMongo, disconnectMongo } from "../database/mongo";
import { connectRedis, disconnectRedis } from "../database/redis";
import { runSeed } from "./seed";

function resolveDatabaseUrl() {
  const directUrl = process.env.DIRECT_URL;
  if (directUrl) return directUrl;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return undefined;

  if (databaseUrl.includes("pooler.supabase.com")) {
    try {
      const url = new URL(databaseUrl);
      url.hostname = url.hostname.replace(".pooler.supabase.com", ".supabase.co");
      if (!url.port || url.port === "6543") {
        url.port = "5432";
      }
      console.log("Usando URL direta do PostgreSQL para o Prisma.");
      return url.toString();
    } catch (error) {
      console.warn("Não foi possível normalizar a URL do banco; usando a URL original.", error);
    }
  }

  return databaseUrl;
}

function runDatabaseSetup() {
  const databaseUrl = resolveDatabaseUrl();

  console.log("Configurando estrutura do PostgreSQL...");
  const env = {
    ...process.env,
    ...(databaseUrl ? { DATABASE_URL: databaseUrl } : {}),
  };

  try {
    execSync("npx prisma db push --accept-data-loss --skip-generate", { stdio: "inherit", env });
  } catch (error) {
    console.warn("db push falhou; tentando recriar o esquema com reset do Prisma...");
    execSync("npx prisma db push --accept-data-loss --force-reset --skip-generate", { stdio: "inherit", env });
  }

  execSync("npx prisma generate", { stdio: "inherit", env });
}

async function setup() {
  runDatabaseSetup();

  try {
    await prisma.$connect();
  } catch (error) {
    console.warn("PostgreSQL não respondeu; continuando com o restante do fluxo.", error);
  }

  try {
    await connectMongo();
  } catch (error) {
    console.warn("MongoDB não respondeu; continuando com o restante do fluxo.", error);
  }

  try {
    await connectRedis();
  } catch (error) {
    console.warn("Redis não respondeu; continuando com o restante do fluxo.", error);
  }

  await runSeed();
  console.log("Estrutura e seed finalizados com sucesso.");

  try {
    await disconnectRedis();
  } catch {}
  try {
    await disconnectMongo();
  } catch {}
  try {
    await prisma.$disconnect();
  } catch {}
}

setup().catch((error) => {
  console.error("Erro no setup de banco:", error);
  process.exit(1);
});
