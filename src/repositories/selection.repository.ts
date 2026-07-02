import prisma from "../database/postgres";

type Selecao = Awaited<ReturnType<typeof prisma.selecao.create>>;

const memorySelections = new Map<string, Selecao>();

// Repositório de seleções.
// Centraliza tudo o que envolve os times, como criar um novo time ou encontrar um já existente.

export async function createSelection(data: { nome: string; codigoPais: string }): Promise<Selecao> {
  try {
    return await prisma.selecao.upsert({
      where: { codigoPais: data.codigoPais },
      update: { nome: data.nome },
      create: data,
    });
  } catch {
    const existing = Array.from(memorySelections.values()).find((selection) => selection.codigoPais === data.codigoPais);
    if (existing) {
      existing.nome = data.nome;
      memorySelections.set(existing.id, existing);
      return existing;
    }

    const selection = {
      id: `${Date.now()}-${memorySelections.size}`,
      nome: data.nome,
      codigoPais: data.codigoPais,
      dataCriacao: new Date(),
      dataAtualizacao: new Date(),
    } as unknown as Selecao;

    memorySelections.set(selection.id, selection);
    return selection;
  }
}

export async function getSelectionById(id: string): Promise<Selecao | null> {
  try {
    return await prisma.selecao.findUnique({ where: { id } });
  } catch {
    return memorySelections.get(id) ?? null;
  }
}

export async function getSelectionByName(nome: string): Promise<Selecao | null> {
  try {
    return await prisma.selecao.findFirst({ where: { nome } });
  } catch {
    return Array.from(memorySelections.values()).find((selection) => selection.nome === nome) ?? null;
  }
}
