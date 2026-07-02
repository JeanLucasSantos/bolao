import prisma from "../database/postgres";

type Usuario = Awaited<ReturnType<typeof prisma.usuario.create>>;

const memoryUsers = new Map<string, Usuario>();

// Repositório de usuários.
// Aqui ficam as operações de cadastro, busca e atualização dos dados de cada pessoa no bolão.

export async function createUser(data: { nome: string; email: string }): Promise<Usuario> {
  try {
    return await prisma.usuario.upsert({
      where: { email: data.email },
      update: { nome: data.nome },
      create: data,
    });
  } catch {
    const existing = Array.from(memoryUsers.values()).find((user) => user.email === data.email);
    if (existing) {
      existing.nome = data.nome;
      memoryUsers.set(existing.id, existing);
      return existing;
    }

    const user = {
      id: `${Date.now()}-${memoryUsers.size}`,
      nome: data.nome,
      email: data.email,
      dataCadastro: new Date(),
      dataAtualizacao: new Date(),
    } as unknown as Usuario;

    memoryUsers.set(user.id, user);
    return user;
  }
}

export async function getUserById(id: string): Promise<Usuario | null> {
  try {
    return await prisma.usuario.findUnique({ where: { id } });
  } catch {
    return memoryUsers.get(id) ?? null;
  }
}

export async function getUserByEmail(email: string): Promise<Usuario | null> {
  try {
    return await prisma.usuario.findUnique({ where: { email } });
  } catch {
    return Array.from(memoryUsers.values()).find((user) => user.email === email) ?? null;
  }
}
