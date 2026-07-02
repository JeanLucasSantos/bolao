import "dotenv/config";
import prisma from "../database/postgres";
import { connectMongo, disconnectMongo } from "../database/mongo";
import { connectRedis, disconnectRedis } from "../database/redis";

export async function runSeed() {
  console.log("Iniciando seed de bancos...");

  let mongo;
  let redisClient;

  try {
    mongo = await connectMongo();
  } catch (error) {
    console.warn("MongoDB indisponível para seed; pulando etapa.", error);
  }

  try {
    redisClient = await connectRedis();
  } catch (error) {
    console.warn("Redis indisponível para seed; pulando etapa.", error);
  }

  try {
    await prisma.$connect();
  } catch (error) {
    console.warn("PostgreSQL indisponível para seed; pulando etapa.", error);
    return;
  }

  console.log("Limpando dados antigos (apenas ambientes de dev)...");
  await prisma.palpite.deleteMany();
  await prisma.partida.deleteMany();
  await prisma.selecao.deleteMany();
  await prisma.usuarioGrupo.deleteMany();
  await prisma.grupo.deleteMany();
  await prisma.usuario.deleteMany();

  console.log("Populando PostgreSQL...");
  const ana = await prisma.usuario.create({ data: { nome: "Ana", email: "ana@example.com" } });
  const carlos = await prisma.usuario.create({ data: { nome: "Carlos", email: "carlos@example.com" } });
  const amigosGrupo = await prisma.grupo.create({ data: { nome: "Amigos", descricao: "Grupo de amigos do bolão" } });
  await prisma.usuarioGrupo.create({ data: { usuarioId: ana.id, grupoId: amigosGrupo.id } });
  await prisma.usuarioGrupo.create({ data: { usuarioId: carlos.id, grupoId: amigosGrupo.id } });

  const brasil = await prisma.selecao.create({ data: { nome: "Brasil", codigoPais: "BRA" } });
  const croacia = await prisma.selecao.create({ data: { nome: "Croácia", codigoPais: "CRO" } });
  const partida = await prisma.partida.create({
    data: {
      timeCasaId: brasil.id,
      timeForaId: croacia.id,
      dataHoraInicio: new Date(Date.now() + 1000 * 60 * 60),
    },
  });

  console.log("Criando palpites iniciais...");
  await prisma.palpite.create({
    data: {
      usuarioId: ana.id,
      partidaId: partida.id,
      placarCasa: 2,
      placarFora: 0,
    },
  });
  await prisma.palpite.create({
    data: {
      usuarioId: carlos.id,
      partidaId: partida.id,
      placarCasa: 1,
      placarFora: 0,
    },
  });

  if (mongo) {
    console.log("Registrando dados em MongoDB...");
    await mongo.atividades.deleteMany({});
    await mongo.atividades.insertMany([
      {
        type: "SYSTEM_START",
        user: { id: "system", name: "Sistema" },
        message: "Inicialização do ambiente de testes do bolão.",
        metadata: { seed: true },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        type: "BET_CREATED",
        user: { id: ana.id, name: "Ana" },
        message: "Ana fez um palpite no jogo Brasil x Croácia (2x0)",
        metadata: {
          matchId: partida.id,
          matchDescription: "Brasil x Croácia",
          placarCasa: 2,
          placarFora: 0,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        type: "BET_CREATED",
        user: { id: carlos.id, name: "Carlos" },
        message: "Carlos fez um palpite no jogo Brasil x Croácia (1x0)",
        metadata: {
          matchId: partida.id,
          matchDescription: "Brasil x Croácia",
          placarCasa: 1,
          placarFora: 0,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  }

  if (redisClient) {
    console.log("Ajustando ranking inicial em Redis...");
    await redisClient.del("ranking:global");
    await redisClient.zAdd("ranking:global", [
      { score: 0, value: `${ana.id}:Ana` },
      { score: 0, value: `${carlos.id}:Carlos` },
    ]);
    await redisClient.hSet(`match:${partida.id}:live`, {
      status: "AO_VIVO",
      home_score: "0",
      away_score: "0",
      minute: "0",
      last_update: new Date().toISOString(),
    });
    await redisClient.set(`bet:block:${partida.id}`, "0");
    await redisClient.sAdd("online:users", [ana.id, carlos.id]);
    await redisClient.hSet("system:config", {
      timezone: "America/Sao_Paulo",
      current_phase: "GRUPO",
    });
  }

  console.log("Seed concluída com sucesso.");

  try {
    await disconnectRedis();
  } catch {}
  try {
    await disconnectMongo();
  } catch {}
  try {
    await prisma.$disconnect();
  } catch {}
}

if (require.main === module) {
  runSeed().catch((error) => {
    console.error("Erro durante a seed:", error);
    process.exit(1);
  });
}
