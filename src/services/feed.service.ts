import { insertActivity } from "../repositories/feed.repository";

// Serviço do feed.
// Transformar ações do sistema em eventos claros, para que tudo fique registrado no MongoDB de forma organizada.

export async function logSystemEvent(params: {
  userId?: string;
  userName?: string;
  action: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  await insertActivity({
    type: "SYSTEM_EVENT",
    user: {
      id: params.userId ?? "system",
      name: params.userName ?? "Sistema",
    },
    message: params.message,
    metadata: params.metadata,
    createdAt: new Date(),
  });
}

export async function logBetCreated(params: {
  userId: string;
  userName: string;
  matchDescription: string;
  placarCasa: number;
  placarFora: number;
}) {
  await insertActivity({
    type: "BET_CREATED",
    user: { id: params.userId, name: params.userName },
    message: `${params.userName} fez um palpite no jogo ${params.matchDescription} (Placar: ${params.placarCasa}x${params.placarFora})`,
    metadata: {
      matchDescription: params.matchDescription,
      placarCasa: params.placarCasa,
      placarFora: params.placarFora,
    },
    createdAt: new Date(),
  });
}

export async function logScoreHit(params: {
  userId: string;
  userName: string;
  matchDescription: string;
  points: number;
}) {
  await insertActivity({
    type: "SCORE_HIT",
    user: { id: params.userId, name: params.userName },
    message: `${params.userName} acertou o placar em cheio e ganhou ${params.points} pontos!`,
    points: params.points,
    metadata: {
      matchDescription: params.matchDescription,
    },
    createdAt: new Date(),
  });
}
