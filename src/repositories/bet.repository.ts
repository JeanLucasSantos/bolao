import prisma from "../database/postgres";

type Palpite = Awaited<ReturnType<typeof prisma.palpite.create>>;

const memoryBets = new Map<string, Palpite>();

// Repositório de palpites.
// Responsável por salvar as apostas dos usuários e por atualizar esse palpite caso ele seja alterado antes do jogo começar.

export async function createBet(data: {
  usuarioId: string;
  partidaId: string;
  placarCasa: number;
  placarFora: number;
}): Promise<Palpite> {
  try {
    return await prisma.palpite.create({ data });
  } catch {
    const bet = {
      id: `${Date.now()}-${memoryBets.size}`,
      usuarioId: data.usuarioId,
      partidaId: data.partidaId,
      placarCasa: data.placarCasa,
      placarFora: data.placarFora,
      pontos: 0,
      dataCriacao: new Date(),
      dataAtualizacao: new Date(),
    } as unknown as Palpite;

    memoryBets.set(bet.id, bet);
    return bet;
  }
}

export async function updateBet(id: string, data: {
  placarCasa: number;
  placarFora: number;
}): Promise<Palpite> {
  try {
    return await prisma.palpite.update({ where: { id }, data });
  } catch {
    const existing = memoryBets.get(id);
    if (!existing) throw new Error("Palpite não encontrado");

    const updated = { ...existing, ...data, dataAtualizacao: new Date() } as Palpite;
    memoryBets.set(id, updated);
    return updated;
  }
}

export async function getBetByUserAndMatch(usuarioId: string, partidaId: string): Promise<Palpite | null> {
  try {
    return await prisma.palpite.findUnique({ where: { usuarioId_partidaId: { usuarioId, partidaId } } });
  } catch {
    return Array.from(memoryBets.values()).find((bet) => bet.usuarioId === usuarioId && bet.partidaId === partidaId) ?? null;
  }
}

export async function getBetsByMatch(partidaId: string): Promise<Awaited<ReturnType<typeof prisma.palpite.findMany>>> {
  try {
    return await prisma.palpite.findMany({ where: { partidaId } });
  } catch {
    return Array.from(memoryBets.values()).filter((bet) => bet.partidaId === partidaId) as Awaited<ReturnType<typeof prisma.palpite.findMany>>;
  }
}

export async function updateBetPoints(id: string, points: number): Promise<Palpite> {
  try {
    return await prisma.palpite.update({ where: { id }, data: { pontos: points } });
  } catch {
    const existing = memoryBets.get(id);
    if (!existing) throw new Error("Palpite não encontrado");

    const updated = { ...existing, pontos: points, dataAtualizacao: new Date() } as Palpite;
    memoryBets.set(id, updated);
    return updated;
  }
}
