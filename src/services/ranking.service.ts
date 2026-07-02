import { incrementRanking, getTopRanking } from "../repositories/ranking.repository";

// Serviço de ranking.
// Faz a ligação entre as regras do bolão e o Redis, que guarda a classificação em tempo real.

export async function updateRankingForUser(userId: string, userName: string, points: number) {
  await incrementRanking(userId, userName, points);
}

export async function getRankingTop(limit = 10) {
  return getTopRanking(limit);
}
