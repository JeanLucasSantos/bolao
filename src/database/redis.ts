import "dotenv/config";
import { config } from "dotenv";
import { createClient } from "redis";

config({ path: [".env", "env"] });

const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const normalizedRedisUrl = redisUrl.startsWith("redis://127.0.0.1") || redisUrl.startsWith("redis://localhost")
  ? redisUrl
  : redisUrl.replace(/^redis:\/\//i, "rediss://");

const client = createClient({
  url: normalizedRedisUrl,
  socket: {
    ...(normalizedRedisUrl.startsWith("rediss://") ? { tls: true, rejectUnauthorized: false } : {}),
    reconnectStrategy: false,
  },
});

client.on("error", (err) => console.warn("Redis Client Error", err.message || err));

// Conexão com o Redis para manter o ranking do bolão em tempo real.
// Como ele trabalha em memória, a leitura e a atualização da classificação ficam bem mais rápidas.

export async function connectRedis() {
  if (client.isOpen) return client;

  try {
    await client.connect();
    return client;
  } catch (error) {
    console.warn("Redis indisponível para conexão:", error);
    return null;
  }
}

export function getRedisClient() {
  if (!client.isOpen) return null;
  return client;
}

export async function disconnectRedis() {
  if (client.isOpen) await client.disconnect();
}
