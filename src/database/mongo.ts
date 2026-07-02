import "dotenv/config";
import { config } from "dotenv";
import { MongoClient, Db, Collection, Document } from "mongodb";

config({ path: [".env", "env"] });

const mongoUrl = process.env.MONGO_URL ?? "mongodb://127.0.0.1:27017/bolao";
const mongoDbName = process.env.MONGO_DB_NAME ?? "bolao";
const mongoUser = process.env.MONGO_USER ?? process.env.MONGO_USERNAME ?? "";
const mongoPassword = process.env.MONGO_PASSWORD ?? "";
const useTls = process.env.MONGO_TLS === "true" || mongoUrl.startsWith("mongodb+srv://");

const mongoOptions: {
  serverSelectionTimeoutMS: number;
  connectTimeoutMS: number;
  retryWrites: boolean;
  auth?: { username: string; password: string };
  authMechanism?: "SCRAM-SHA-256";
  tls?: boolean;
  tlsAllowInvalidCertificates?: boolean;
} = {
  serverSelectionTimeoutMS: 8000,
  connectTimeoutMS: 8000,
  retryWrites: true,
};

if (mongoUser && mongoPassword) {
  mongoOptions.auth = { username: mongoUser, password: mongoPassword };
  mongoOptions.authMechanism = "SCRAM-SHA-256";
}

if (useTls) {
  mongoOptions.tls = true;
  mongoOptions.tlsAllowInvalidCertificates = true;
}

const client = new MongoClient(mongoUrl, mongoOptions);

let db: Db | null = null;
let atividades: Collection | null = null;
let usingMemoryFallback = false;

function createMemoryCollection(): Collection {
  const documents: Document[] = [];

  return {
    insertOne: async (document: Document) => {
      documents.push({ ...document, _id: `${Date.now()}-${documents.length}` });
      return { insertedId: documents[documents.length - 1]._id };
    },
    find: () => ({
      sort: () => ({
        limit: () => ({
          toArray: async () => documents.slice().reverse(),
        }),
      }),
    }),
    createIndex: async () => undefined,
  } as unknown as Collection;
}

// Conexão com o MongoDB para guardar o histórico do sistema.
// A coleção de atividades recebe eventos de diferentes tipos, como palpites, atualizações e mensagens do sistema.

export async function connectMongo() {
  if (atividades) {
    return { db, atividades };
  }

  try {
    await client.connect();
    db = client.db(mongoDbName);
    atividades = db.collection("atividades");
    await atividades.createIndex({ type: 1 }).catch(() => undefined);
    await atividades.createIndex({ "user.id": 1 }).catch(() => undefined);
    await atividades.createIndex({ createdAt: -1 }).catch(() => undefined);
    usingMemoryFallback = false;
    return { db, atividades };
  } catch {
    console.warn("[Mongo] Conexão indisponível; usando armazenamento em memória.");
    atividades = createMemoryCollection();
    usingMemoryFallback = true;
    return { db: null, atividades };
  }
}

export function getActivitiesCollection() {
  if (!atividades) {
    atividades = createMemoryCollection();
  }
  return atividades;
}

export async function disconnectMongo() {
  if (usingMemoryFallback) return;
  await client.close();
}
