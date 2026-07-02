import { getRedisClient } from "../database/redis";

const RANKING_KEY = "ranking:global";
const memoryRanking = new Map<string, number>();

export async function addOrUpdateRanking(userId: string, name: string, points: number) {
  const client = getRedisClient();
  if (!client) {
    memoryRanking.set(`${userId}:${name}`, points);
    return;
  }

  await client.zAdd(RANKING_KEY, [{ score: points, value: `${userId}:${name}` }]);
}

export async function incrementRanking(userId: string, name: string, increment: number) {
  const client = getRedisClient();
  const value = `${userId}:${name}`;

  if (!client) {
    const current = memoryRanking.get(value) ?? 0;
    memoryRanking.set(value, current + increment);
    return;
  }

  await client.zIncrBy(RANKING_KEY, increment, value);
}

export async function getTopRanking(limit = 10) {
  const client = getRedisClient();

  if (!client) {
    return Array.from(memoryRanking.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([value, score]) => {
        const [userId, ...nameParts] = value.split(":");
        return {
          userId,
          name: nameParts.join(":"),
          points: score,
        };
      });
  }

  const result = await client.zRangeWithScores(RANKING_KEY, 0, limit - 1, { REV: true });
  const entries = result as unknown as Array<{ value: string; score: number }>;
  return entries.map((item) => {
    const [userId, ...nameParts] = item.value.split(":");
    return {
      userId,
      name: nameParts.join(":"),
      points: item.score,
    };
  });
}

export async function getUserScore(userId: string, name: string) {
  const client = getRedisClient();
  const value = `${userId}:${name}`;

  if (!client) {
    return memoryRanking.get(value) ?? 0;
  }

  return client.zScore(RANKING_KEY, value);
}
