import { createBet, getBetByUserAndMatch, updateBet } from "../repositories/bet.repository";
import { getMatchById } from "../repositories/match.repository";
import { logBetCreated } from "./feed.service";

// Serviço de apostas.
// É aqui que a regra de negócio realmente ganha forma: impede palpites após o início do jogo e salva ou atualiza a aposta.

export async function placeBet(params: {
  userId: string;
  userName: string;
  matchId: string;
  matchDescription: string;
  placarCasa: number;
  placarFora: number;
}) {
  const match = await getMatchById(params.matchId);
  if (!match) throw new Error("Partida não encontrada");

  const now = new Date();
  if (match.dataHoraInicio <= now) {
    throw new Error("Não é possível criar ou alterar palpites após o início da partida");
  }

  const existingBet = await getBetByUserAndMatch(params.userId, params.matchId);
  if (existingBet) {
    await updateBet(existingBet.id, {
      placarCasa: params.placarCasa,
      placarFora: params.placarFora,
    });
    await logBetCreated({
      userId: params.userId,
      userName: params.userName,
      matchDescription: params.matchDescription,
      placarCasa: params.placarCasa,
      placarFora: params.placarFora,
    });
    return;
  }

  await createBet({
    usuarioId: params.userId,
    partidaId: params.matchId,
    placarCasa: params.placarCasa,
    placarFora: params.placarFora,
  });

  await logBetCreated({
    userId: params.userId,
    userName: params.userName,
    matchDescription: params.matchDescription,
    placarCasa: params.placarCasa,
    placarFora: params.placarFora,
  });
}
