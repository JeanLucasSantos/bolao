import prisma from "../database/postgres";

type Partida = Awaited<ReturnType<typeof prisma.partida.create>>;

// Repositório das partidas.
// Aqui ficam as ações relacionadas aos jogos, como cadastrar uma nova partida ou buscar seus detalhes.

type MatchStatus = "AGENDADA" | "AO_VIVO" | "FINALIZADA";

const memoryMatches = new Map<string, Partida>();

export async function createMatch(data: {
  timeCasaId: string;
  timeForaId: string;
  dataHoraInicio: Date;
}): Promise<Partida> {
  try {
    const existingMatch = await prisma.partida.findFirst({
      where: {
        timeCasaId: data.timeCasaId,
        timeForaId: data.timeForaId,
        status: "AGENDADA",
      },
      orderBy: { dataCriacao: "desc" },
    });

    if (existingMatch) {
      return existingMatch;
    }

    return await prisma.partida.create({ data });
  } catch {
    const match = {
      id: `${Date.now()}-${memoryMatches.size}`,
      timeCasaId: data.timeCasaId,
      timeForaId: data.timeForaId,
      dataHoraInicio: data.dataHoraInicio,
      placarCasa: null,
      placarFora: null,
      status: "AGENDADA" as MatchStatus,
      dataCriacao: new Date(),
      dataAtualizacao: new Date(),
    } as unknown as Partida;

    memoryMatches.set(match.id, match);
    return match;
  }
}

export async function getMatchById(id: string): Promise<Partida | null> {
  try {
    return await prisma.partida.findUnique({ where: { id } });
  } catch {
    return memoryMatches.get(id) ?? null;
  }
}

export async function updateMatchResult(id: string, data: {
  placarCasa: number;
  placarFora: number;
  status: MatchStatus;
}): Promise<Partida> {
  try {
    return await prisma.partida.update({
      where: { id },
      data,
    });
  } catch {
    const existing = memoryMatches.get(id);
    if (!existing) throw new Error("Partida não encontrada");

    const updated = { ...existing, ...data, dataAtualizacao: new Date() } as Partida;
    memoryMatches.set(id, updated);
    return updated;
  }
}

export async function getUpcomingMatchById(id: string): Promise<Partida | null> {
  try {
    return await prisma.partida.findUnique({ where: { id } });
  } catch {
    return memoryMatches.get(id) ?? null;
  }
}
