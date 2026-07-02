import { createMatch, getMatchById, updateMatchResult } from "../repositories/match.repository";
import { getBetsByMatch, updateBetPoints } from "../repositories/bet.repository";
import { updateRankingForUser } from "./ranking.service";
import { logScoreHit } from "./feed.service";

// Serviço das partidas.
// Cuida do ciclo do jogo: cria a partida, fecha o resultado e calcula os pontos com base nos palpites.

export async function createMatchEntry(data: {
  timeCasaId: string;
  timeForaId: string;
  dataHoraInicio: Date;
}) {
  return createMatch(data);
}

export async function finishMatch(params: {
  matchId: string;
  placarCasa: number;
  placarFora: number;
}) {
  const match = await getMatchById(params.matchId);
  if (!match) throw new Error("Partida não encontrada");
  if (match.status === "FINALIZADA") throw new Error("Partida já finalizada");

  const finishedMatch = await updateMatchResult(params.matchId, {
    placarCasa: params.placarCasa,
    placarFora: params.placarFora,
    status: "FINALIZADA",
  });

  const bets = await getBetsByMatch(params.matchId);
  const results = [] as Array<{ usuarioId: string; pontos: number }>;

  for (const bet of bets) {
    const points = calculatePoints(
      bet.placarCasa,
      bet.placarFora,
      params.placarCasa,
      params.placarFora,
    );

    await updateBetPoints(bet.id, points);
    results.push({ usuarioId: bet.usuarioId, pontos: points });
  }

  return { finishedMatch, results };
}

function calculatePoints(predictedHome: number, predictedAway: number, actualHome: number, actualAway: number) {
  if (predictedHome === actualHome && predictedAway === actualAway) return 50;
  const predictedDiff = predictedHome - predictedAway;
  const actualDiff = actualHome - actualAway;
  if (Math.sign(predictedDiff) === Math.sign(actualDiff)) return 10;
  return 0;
}

export async function resolveMatchAndRank(params: {
  matchId: string;
  placarCasa: number;
  placarFora: number;
  matchDescription: string;
  userNamesById: Record<string, string>;
}) {
  const match = await getMatchById(params.matchId);
  if (!match) throw new Error("Partida não encontrada");

  const { results } = await finishMatch({
    matchId: params.matchId,
    placarCasa: params.placarCasa,
    placarFora: params.placarFora,
  });

  for (const result of results) {
    await updateRankingForUser(result.usuarioId, params.userNamesById[result.usuarioId] ?? "Usuário", result.pontos);

    if (result.pontos > 0) {
      await logScoreHit({
        userId: result.usuarioId,
        userName: params.userNamesById[result.usuarioId] ?? "Usuário",
        matchDescription: params.matchDescription,
        points: result.pontos,
      });
    }
  }

  return results;
}
