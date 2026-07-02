import "dotenv/config";
import prisma from "./database/postgres";
import { connectMongo, disconnectMongo } from "./database/mongo";
import { connectRedis, disconnectRedis } from "./database/redis";
import { createUser } from "./repositories/user.repository";
import { createSelection } from "./repositories/selection.repository";
import { createMatchEntry, resolveMatchAndRank } from "./services/match.service";
import { placeBet } from "./services/betting.service";
import { getRankingTop } from "./services/ranking.service";
import { getLatestActivities } from "./repositories/feed.repository";

async function main() {
  await connectMongo();
  const redisClient = await connectRedis();

  console.log("Iniciando simulação do bolão da copa 2026...");

  const ana = await createUser({ nome: "Ana", email: "ana@example.com" });
  const carlos = await createUser({ nome: "Carlos", email: "carlos@example.com" });
  const brasil = await createSelection({ nome: "Brasil", codigoPais: "BRA" });
  const croacia = await createSelection({ nome: "Croácia", codigoPais: "CRO" });

  const match = await createMatchEntry({
    timeCasaId: brasil.id,
    timeForaId: croacia.id,
    dataHoraInicio: new Date(Date.now() + 1000 * 60 * 60),
  });

  console.log("[ORM] Usuários e partidas criados com sucesso.");

  await placeBet({
    userId: ana.id,
    userName: ana.nome,
    matchId: match.id,
    matchDescription: "Brasil x Croácia",
    placarCasa: 2,
    placarFora: 0,
  });

  await placeBet({
    userId: carlos.id,
    userName: carlos.nome,
    matchId: match.id,
    matchDescription: "Brasil x Croácia",
    placarCasa: 1,
    placarFora: 0,
  });

  console.log("\n[MONGO] Ana fez um palpite no jogo Brasil x Croácia");
  console.log("[MONGO] Carlos fez um palpite no jogo Brasil x Croácia\n");

  await resolveMatchAndRank({
    matchId: match.id,
    placarCasa: 2,
    placarFora: 0,
    matchDescription: "Brasil x Croácia",
    userNamesById: {
      [ana.id]: ana.nome,
      [carlos.id]: carlos.nome,
    },
  });

  console.log("[Sistema] Jogo encerrado! Resultado oficial: Brasil 2 x 0 Croácia.\n");
  console.log("[Redis] Atualizando pontuações no ranking...\n");

  const ranking = await getRankingTop(10);
  console.log("[REDIS] --- TOP RANKING GLOBAL ---");
  ranking.forEach((item, index) => {
    console.log(`${index + 1}º Lugar: ${item.name} - ${item.points} pontos`);
  });

  console.log("\n[MONGO] --- ULTIMAS ATIVIDADES DO FEED ---");
  const activities = await getLatestActivities(5);
  activities.forEach((activity) => {
    const createdAt = new Date(activity.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    console.log(`- [${createdAt}] ${activity.message}`);
  });

  console.log("\nSimulação concluída com sucesso. Conexões encerradas.");

  await disconnectRedis();
  await disconnectMongo();
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
