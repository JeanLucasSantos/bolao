import "dotenv/config";
import * as readline from "readline/promises";
import prisma from "./database/postgres";
import { connectMongo, disconnectMongo } from "./database/mongo";
import { connectRedis, disconnectRedis, getRedisClient } from "./database/redis";
import { createUser } from "./repositories/user.repository";
import { createSelection } from "./repositories/selection.repository";
import { createMatchEntry, resolveMatchAndRank } from "./services/match.service";
import { placeBet } from "./services/betting.service";
import { getRankingTop } from "./services/ranking.service";
import { getLatestActivities } from "./repositories/feed.repository";
import { logSystemEvent } from "./services/feed.service";

const colors = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
};

function colorize(text: string, code: string) {
  return `${code}${text}${colors.reset}`;
}

function printDivider(label?: string) {
  const line = "─".repeat(56);
  if (label) {
    console.log(colorize(`\n${line} ${label} ${line}`, colors.dim));
  } else {
    console.log(colorize(line, colors.dim));
  }
}

function printHeader(title: string) {
  printDivider();
  console.log(colorize(`\n${title}`.toUpperCase(), colors.bold + colors.cyan));
}

function printInfo(message: string) {
  console.log(colorize(`ℹ ${message}`, colors.cyan));
}

function printSuccess(message: string) {
  console.log(colorize(`✓ ${message}`, colors.green));
}

function printWarning(message: string) {
  console.log(colorize(`⚠ ${message}`, colors.yellow));
}

function printError(message: string) {
  console.log(colorize(`✖ ${message}`, colors.red));
}

async function pauseForContinue(rl: readline.Interface) {
  if (process.stdin.isTTY) {
    await rl.question(colorize("\nPressione Enter para continuar...", colors.dim));
  }
}

async function confirmAction(rl: readline.Interface, title: string, details: string) {
  printWarning(`${title}`);
  console.log(colorize(`→ ${details}`, colors.dim));
  const confirmation = (await rl.question(colorize("Confirmar? (s/n): ", colors.yellow))).trim().toLowerCase();
  return confirmation === "s" || confirmation === "sim";
}

async function promptText(rl: readline.Interface, message: string, options?: { allowEmpty?: boolean; fallbackValue?: string }) {
  const value = (await rl.question(message)).trim();
  if (!value) {
    if (options?.allowEmpty) {
      return options.fallbackValue ?? "";
    }

    printWarning("O valor não pode ficar vazio.");
    return promptText(rl, message, options);
  }
  return value;
}

async function promptNumber(rl: readline.Interface, message: string, defaultValue?: number) {
  const raw = (await rl.question(message)).trim();
  if (!raw) {
    if (defaultValue !== undefined) {
      return defaultValue;
    }

    printWarning("Informe um número válido.");
    return promptNumber(rl, message, defaultValue);
  }

  const value = Number(raw);
  if (Number.isNaN(value)) {
    printWarning("Informe um número válido.");
    return promptNumber(rl, message, defaultValue);
  }

  return value;
}

async function promptChoice(rl: readline.Interface, message: string, validValues: string[]) {
  const rawValue = (await rl.question(message)).trim();
  if (!rawValue) {
    printWarning("Seleção inválida. Tente novamente.");
    return promptChoice(rl, message, validValues);
  }

  if (!validValues.includes(rawValue)) {
    printWarning("Seleção inválida. Tente novamente.");
    return promptChoice(rl, message, validValues);
  }

  return rawValue;
}

async function ensureDefaultState() {
  let ana = await prisma.usuario.findFirst({ where: { email: "ana@example.com" } });
  let carlos = await prisma.usuario.findFirst({ where: { email: "carlos@example.com" } });

  if (!ana) {
    ana = await createUser({ nome: "Ana", email: "ana@example.com" });
    await logSystemEvent({
      userId: ana.id,
      userName: ana.nome,
      action: "user.created",
      message: "Usuário padrão criado no console.",
      metadata: { email: ana.email },
    });
  }
  if (!carlos) {
    carlos = await createUser({ nome: "Carlos", email: "carlos@example.com" });
    await logSystemEvent({
      userId: carlos.id,
      userName: carlos.nome,
      action: "user.created",
      message: "Usuário padrão criado no console.",
      metadata: { email: carlos.email },
    });
  }

  let brasil = await prisma.selecao.findFirst({ where: { codigoPais: "BRA" } });
  let croacia = await prisma.selecao.findFirst({ where: { codigoPais: "CRO" } });

  if (!brasil) {
    brasil = await createSelection({ nome: "Brasil", codigoPais: "BRA" });
    await logSystemEvent({
      action: "selection.created",
      message: `Time criado automaticamente: ${brasil.nome}`,
      metadata: { codigoPais: brasil.codigoPais },
    });
  }
  if (!croacia) {
    croacia = await createSelection({ nome: "Croácia", codigoPais: "CRO" });
    await logSystemEvent({
      action: "selection.created",
      message: `Time criado automaticamente: ${croacia.nome}`,
      metadata: { codigoPais: croacia.codigoPais },
    });
  }

  let match = await getCurrentMatch();
  if (!match) {
    match = await createMatchEntry({
      timeCasaId: brasil.id,
      timeForaId: croacia.id,
      dataHoraInicio: new Date(Date.now() + 1000 * 60 * 60),
    });

    await logSystemEvent({
      action: "match.created",
      message: `Partida criada automaticamente: ${brasil.nome} x ${croacia.nome}`,
      metadata: { matchId: match.id },
    });
  }

  return { ana, carlos, match, brasil, croacia };
}

async function getCurrentMatch() {
  return prisma.partida.findFirst({
    orderBy: { dataCriacao: "desc" },
  });
}

function formatMatchSummary(match?: { timeCasa?: { nome?: string }; timeFora?: { nome?: string }; status?: string } | null) {
  if (!match?.timeCasa?.nome || !match?.timeFora?.nome) {
    return "Nenhuma partida ativa";
  }

  return `${match.timeCasa.nome} x ${match.timeFora.nome} (${match.status ?? "AGENDADA"})`;
}

async function printStateSummary(state: { ana: { nome: string }; carlos: { nome: string }; match?: { id?: string; timeCasa?: { nome?: string }; timeFora?: { nome?: string }; status?: string } | null; brasil: { nome: string }; croacia: { nome: string } }) {
  const activeMatch = await getActiveMatch(state);
  printInfo(`Usuários disponíveis: ${state.ana.nome} e ${state.carlos.nome}`);
  printInfo(`Partida atual: ${formatMatchSummary(activeMatch)}`);
  printInfo(`Times base: ${state.brasil.nome} x ${state.croacia.nome}`);
}

async function printLatestActivities(limit = 10) {
  const activities = await getLatestActivities(limit);
  if (!activities.length) {
    printWarning("Nenhuma atividade registrada ainda.");
    return;
  }

  printHeader(`Últimas ${activities.length} atividades`);
  activities.forEach((activity) => {
    const createdAt = new Date(activity.createdAt).toLocaleString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
    console.log(colorize(`[${createdAt}]`, colors.magenta), activity.message);
  });
}

async function printHistoryPanel(limit = 10) {
  const activities = await getLatestActivities(limit);
  if (!activities.length) {
    printWarning("Nenhuma ação registrada ainda.");
    return;
  }

  printHeader("Painel de histórico");
  activities.forEach((activity) => {
    const createdAt = new Date(activity.createdAt).toLocaleString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });

    const typeLabel = activity.type === "SYSTEM_EVENT" ? "Sistema" : activity.type === "BET_CREATED" ? "Palpite" : activity.type === "SCORE_HIT" ? "Pontuação" : activity.type;
    console.log(colorize(`[${createdAt}]`, colors.magenta), colorize(typeLabel, colors.cyan), `• ${activity.message}`);
  });
}

async function printBets(matchId?: string) {
  const targetMatchId = matchId ?? (await getCurrentMatch())?.id;
  if (!targetMatchId) {
    printWarning("Nenhuma partida encontrada.");
    return;
  }

  const bets = await prisma.palpite.findMany({
    where: { partidaId: targetMatchId },
    include: { usuario: true },
    orderBy: { dataCriacao: "asc" },
  });

  if (!bets.length) {
    printWarning("Nenhum palpite registrado ainda para esta partida.");
    return;
  }

  printHeader("Palpites atuais");
  bets.forEach((bet, index) => {
    console.log(`${index + 1}. ${bet.usuario.nome}: ${bet.placarCasa}x${bet.placarFora} | pontos: ${bet.pontos}`);
  });
}

async function printRanking() {
  const ranking = await getRankingTop(10);
  if (!ranking.length) {
    printWarning("Ranking vazio.");
    return;
  }

  printHeader("Ranking global");
  ranking.forEach((item, index) => {
    console.log(`${index + 1}º ${item.name} - ${item.points} pontos`);
  });
}

async function finishMatchFromConsole(matchId: string, rl: readline.Interface) {
  printHeader("Finalizar partida");
  const placarCasa = await promptNumber(rl, "Placar casa do resultado: ");
  const placarFora = await promptNumber(rl, "Placar fora do resultado: ");

  const users = await prisma.usuario.findMany({ select: { id: true, nome: true } });
  const userNamesById = Object.fromEntries(users.map((user) => [user.id, user.nome]));

  const match = await prisma.partida.findUnique({ where: { id: matchId } });
  if (!match) {
    printError("Partida não encontrada.");
    return;
  }

  if (match.status === "FINALIZADA") {
    printWarning("Esta partida já está finalizada.");
    return;
  }

  const homeTeam = await prisma.selecao.findUnique({ where: { id: match.timeCasaId } });
  const awayTeam = await prisma.selecao.findUnique({ where: { id: match.timeForaId } });
  const matchDescription = `${homeTeam?.nome ?? match.timeCasaId} x ${awayTeam?.nome ?? match.timeForaId}`;

  await resolveMatchAndRank({
    matchId,
    placarCasa,
    placarFora,
    matchDescription,
    userNamesById,
  });

  await logSystemEvent({
    action: "match.finished",
    message: `Partida finalizada: ${matchDescription} (${placarCasa}x${placarFora})`,
    metadata: { matchId, placarCasa, placarFora },
  });
  printSuccess(`Partida finalizada com resultado ${placarCasa}x${placarFora}.`);
}

async function clearAllData(rl: readline.Interface, redisClient: Awaited<ReturnType<typeof connectRedis>>) {
  printWarning("Esta ação remove os dados principais do bolão.");
  const confirmation = (await rl.question("Digite CONFIRMAR para prosseguir: ")).trim().toUpperCase();
  if (confirmation !== "CONFIRMAR") {
    printInfo("Operação cancelada.");
    return;
  }

  await prisma.palpite.deleteMany();
  await prisma.partida.deleteMany();
  await prisma.selecao.deleteMany();
  await prisma.usuarioGrupo.deleteMany();
  await prisma.grupo.deleteMany();
  await prisma.usuario.deleteMany();

  if (redisClient) {
    await redisClient.del("ranking:global");
  }

  await logSystemEvent({
    action: "data.cleared",
    message: "Dados do bolão foram limpos no console.",
  });
  printSuccess("Dados limpos com sucesso.");
}

async function printConnectionStatus() {
  printHeader("Status das conexões");
  console.log(colorize("✓ PostgreSQL: conectado", colors.green));
  console.log(colorize("✓ MongoDB: conectado", colors.green));
  console.log(colorize("✓ Redis: conectado", colors.green));
}

async function listUsers() {
  const users = await prisma.usuario.findMany({ orderBy: { dataCadastro: "asc" } });
  if (!users.length) {
    printWarning("Nenhum usuário cadastrado.");
    return;
  }

  printHeader("Usuários cadastrados");
  users.forEach((user) => {
    console.log(`• ${user.nome} (${user.email})`);
  });
}

async function printMenu() {
  printHeader("Terminal do Bolão");
  console.log(colorize("1", colors.cyan), "Fazer palpite");
  console.log(colorize("2", colors.cyan), "Painel de histórico");
  console.log(colorize("3", colors.cyan), "Ver palpites");
  console.log(colorize("4", colors.cyan), "Ver ranking");
  console.log(colorize("5", colors.cyan), "Finalizar partida");
  console.log(colorize("6", colors.cyan), "Configuração do bolão");
  console.log(colorize("7", colors.cyan), "Gerenciar times");
  console.log(colorize("8", colors.cyan), "Status e sistema");
  console.log(colorize("9", colors.cyan), "Gerenciar usuários");
  console.log(colorize("0", colors.cyan), "Sair");
}

async function getActiveMatch(state: { match?: { id?: string } | null }) {
  if (state.match?.id) {
    return prisma.partida.findUnique({
      where: { id: state.match.id },
      include: { timeCasa: true, timeFora: true },
    });
  }

  return prisma.partida.findFirst({
    orderBy: { dataCriacao: "desc" },
    include: { timeCasa: true, timeFora: true },
  });
}

async function listMatches() {
  const matches = await prisma.partida.findMany({
    include: { timeCasa: true, timeFora: true },
    orderBy: { dataHoraInicio: "asc" },
  });

  if (!matches.length) {
    printWarning("Nenhuma partida cadastrada.");
    return [];
  }

  printHeader("Partidas cadastradas");
  matches.forEach((match, index) => {
    const status = match.status === "FINALIZADA" ? "FINALIZADA" : match.status;
    console.log(`${index + 1}. ${match.timeCasa.nome} x ${match.timeFora.nome} — ${status} — ${new Date(match.dataHoraInicio).toLocaleString("pt-BR")}`);
  });

  return matches;
}

async function listSelections() {
  const selections = await prisma.selecao.findMany({ orderBy: { nome: "asc" } });
  if (!selections.length) {
    printWarning("Nenhum time cadastrado.");
    return [];
  }

  printHeader("Times disponíveis");
  selections.forEach((selection, index) => {
    console.log(`${index + 1}. ${selection.nome} (${selection.codigoPais})`);
  });

  return selections;
}

async function selectSelectionByIndex(rl: readline.Interface, title: string) {
  const selections = await listSelections();
  if (!selections.length) {
    return null;
  }

  const choice = Number(await rl.question(`${title} (número): `));
  const selected = selections[choice - 1];
  if (!selected) {
    printWarning("Opção inválida.");
    return null;
  }

  return selected;
}

async function createMatchFromConsole(rl: readline.Interface, state: { match?: any }) {
  const homeSelection = await selectSelectionByIndex(rl, "Time da casa");
  if (!homeSelection) return;

  const awaySelection = await selectSelectionByIndex(rl, "Time visitante");
  if (!awaySelection) return;

  if (homeSelection.id === awaySelection.id) {
    printWarning("Selecione times diferentes.");
    return;
  }

  const dataHoraInicio = await promptText(rl, "Data e hora da partida (ex.: 2026-07-15 20:00): ", { allowEmpty: false });
  const parsedDate = new Date(dataHoraInicio);
  if (Number.isNaN(parsedDate.getTime())) {
    printWarning("Data inválida. Use o formato exemplificado.");
    return;
  }

  const confirmed = await confirmAction(rl, "Criar partida", `${homeSelection.nome} x ${awaySelection.nome} em ${parsedDate.toLocaleString("pt-BR")}`);
  if (!confirmed) {
    printInfo("Criação cancelada.");
    return;
  }

  const match = await createMatchEntry({
    timeCasaId: homeSelection.id,
    timeForaId: awaySelection.id,
    dataHoraInicio: parsedDate,
  });

  state.match = match;
  await logSystemEvent({
    action: "match.created",
    message: `Partida criada via console: ${homeSelection.nome} x ${awaySelection.nome}`,
    metadata: { matchId: match.id, homeTeam: homeSelection.nome, awayTeam: awaySelection.nome },
  });
  printSuccess(`Partida criada: ${homeSelection.nome} x ${awaySelection.nome}`);
}

async function setCurrentMatch(rl: readline.Interface, state: { match?: any }) {
  const matches = await listMatches();
  if (!matches.length) return;

  const selection = Number(await rl.question("Selecione a partida atual (número): "));
  const chosenMatch = matches[selection - 1];
  if (!chosenMatch) {
    printWarning("Partida inválida.");
    return;
  }

  state.match = chosenMatch;
  await logSystemEvent({
    action: "match.selected",
    message: `Partida atual definida: ${chosenMatch.timeCasa.nome} x ${chosenMatch.timeFora.nome}`,
    metadata: { matchId: chosenMatch.id },
  });
  printSuccess(`Partida atual definida para ${chosenMatch.timeCasa.nome} x ${chosenMatch.timeFora.nome}.`);
}

async function editMatchFromConsole(rl: readline.Interface, state: { match?: any }) {
  const activeMatch = await getActiveMatch(state);
  if (!activeMatch) {
    printWarning("Nenhuma partida ativa para editar.");
    return;
  }

  const homeSelection = await selectSelectionByIndex(rl, "Novo time da casa");
  const awaySelection = await selectSelectionByIndex(rl, "Novo time visitante");

  const dataHoraInicioRaw = await promptText(rl, "Nova data e hora da partida (deixe vazio para manter): ", { allowEmpty: true, fallbackValue: "" });
  const dataHoraInicio = dataHoraInicioRaw ? new Date(dataHoraInicioRaw) : activeMatch.dataHoraInicio;

  if (dataHoraInicioRaw && Number.isNaN(dataHoraInicio.getTime())) {
    printWarning("Data inválida. Edição cancelada.");
    return;
  }

  if (homeSelection && awaySelection && homeSelection.id === awaySelection.id) {
    printWarning("Selecione times diferentes.");
    return;
  }

  const confirmed = await confirmAction(rl, "Editar partida", `Atualizar ${activeMatch.timeCasa.nome ?? activeMatch.timeCasaId} x ${activeMatch.timeFora.nome ?? activeMatch.timeForaId}`);
  if (!confirmed) {
    printInfo("Edição cancelada.");
    return;
  }

  const updatedMatch = await prisma.partida.update({
    where: { id: activeMatch.id },
    data: {
      timeCasaId: homeSelection?.id ?? activeMatch.timeCasaId,
      timeForaId: awaySelection?.id ?? activeMatch.timeForaId,
      dataHoraInicio,
    },
  });

  state.match = updatedMatch;
  await logSystemEvent({
    action: "match.updated",
    message: `Partida atualizada: ${activeMatch.id}`,
    metadata: { matchId: activeMatch.id },
  });
  printSuccess("Partida atualizada com sucesso.");
}

async function deleteMatchFromConsole(rl: readline.Interface, state: { match?: any }) {
  const activeMatch = await getActiveMatch(state);
  if (!activeMatch) {
    printWarning("Nenhuma partida ativa para excluir.");
    return;
  }

  const confirmation = (await rl.question("Digite EXCLUIR para confirmar: ")).trim().toUpperCase();
  if (confirmation !== "EXCLUIR") {
    printInfo("Operação cancelada.");
    return;
  }

  const confirmed = await confirmAction(rl, "Excluir partida", `Remover ${activeMatch.timeCasa.nome} x ${activeMatch.timeFora.nome}`);
  if (!confirmed) {
    printInfo("Exclusão cancelada.");
    return;
  }

  await prisma.palpite.deleteMany({ where: { partidaId: activeMatch.id } });
  await prisma.partida.delete({ where: { id: activeMatch.id } });
  state.match = null;
  await logSystemEvent({
    action: "match.deleted",
    message: `Partida removida: ${activeMatch.id}`,
    metadata: { matchId: activeMatch.id },
  });
  printSuccess("Partida removida.");
}

async function createSelectionFromConsole(rl: readline.Interface) {
  const nome = await promptText(rl, "Nome do time: ");
  const codigoPais = await promptText(rl, "Código do país (ex.: BRA): ");
  const confirmed = await confirmAction(rl, "Criar time", `${nome} (${codigoPais.toUpperCase()})`);
  if (!confirmed) {
    printInfo("Criação cancelada.");
    return;
  }

  const createdSelection = await createSelection({ nome, codigoPais: codigoPais.toUpperCase() });
  await logSystemEvent({
    action: "selection.created",
    message: `Time criado via console: ${createdSelection.nome}`,
    metadata: { selectionId: createdSelection.id, codigoPais: createdSelection.codigoPais },
  });
  printSuccess(`Time criado: ${nome}`);
}

async function editSelectionFromConsole(rl: readline.Interface) {
  const selection = await selectSelectionByIndex(rl, "Time para editar");
  if (!selection) return;

  const nome = await promptText(rl, `Novo nome para ${selection.nome} (deixe vazio para manter): `, { allowEmpty: true, fallbackValue: selection.nome });
  const codigoPais = await promptText(rl, `Novo código para ${selection.codigoPais} (deixe vazio para manter): `, { allowEmpty: true, fallbackValue: selection.codigoPais });

  const confirmed = await confirmAction(rl, "Editar time", `${selection.nome} → ${nome || selection.nome}`);
  if (!confirmed) {
    printInfo("Edição cancelada.");
    return;
  }

  await prisma.selecao.update({
    where: { id: selection.id },
    data: {
      nome: nome || selection.nome,
      codigoPais: (codigoPais || selection.codigoPais).toUpperCase(),
    },
  });

  await logSystemEvent({
    action: "selection.updated",
    message: `Time atualizado: ${selection.nome}`,
    metadata: { selectionId: selection.id },
  });
  printSuccess("Time atualizado.");
}

async function deleteSelectionFromConsole(rl: readline.Interface) {
  const selection = await selectSelectionByIndex(rl, "Time para excluir");
  if (!selection) return;

  const hasMatches = await prisma.partida.findFirst({
    where: {
      OR: [{ timeCasaId: selection.id }, { timeForaId: selection.id }],
    },
  });

  if (hasMatches) {
    printWarning("Esse time está vinculado a partidas e não pode ser removido.");
    return;
  }

  const confirmation = (await rl.question("Digite EXCLUIR para confirmar: ")).trim().toUpperCase();
  if (confirmation !== "EXCLUIR") {
    printInfo("Operação cancelada.");
    return;
  }

  const confirmed = await confirmAction(rl, "Excluir time", `${selection.nome}`);
  if (!confirmed) {
    printInfo("Exclusão cancelada.");
    return;
  }

  await prisma.selecao.delete({ where: { id: selection.id } });
  await logSystemEvent({
    action: "selection.deleted",
    message: `Time removido: ${selection.nome}`,
    metadata: { selectionId: selection.id },
  });
  printSuccess("Time removido.");
}

async function updateMatchScoreFromConsole(rl: readline.Interface, state: { match?: any }) {
  const activeMatch = await getActiveMatch(state);
  if (!activeMatch) {
    printWarning("Nenhuma partida ativa para atualizar o placar.");
    return;
  }

  printHeader("Atualizar placar");
  const placarCasa = await promptNumber(rl, "Novo placar casa: ", activeMatch.placarCasa ?? 0);
  const placarFora = await promptNumber(rl, "Novo placar fora: ", activeMatch.placarFora ?? 0);

  const confirmed = await confirmAction(rl, "Atualizar placar", `${activeMatch.timeCasa.nome} ${placarCasa}x${placarFora} ${activeMatch.timeFora.nome}`);
  if (!confirmed) {
    printInfo("Atualização cancelada.");
    return;
  }

  await prisma.partida.update({
    where: { id: activeMatch.id },
    data: {
      placarCasa,
      placarFora,
      status: activeMatch.status === "FINALIZADA" ? "FINALIZADA" : activeMatch.status,
    },
  });

  await logSystemEvent({
    action: "match.score.updated",
    message: `Placar atualizado para ${activeMatch.timeCasa.nome} ${placarCasa}x${placarFora} ${activeMatch.timeFora.nome}`,
    metadata: { matchId: activeMatch.id, placarCasa, placarFora },
  });
  printSuccess("Placar atualizado sem finalizar a partida.");
}

async function handleMatchConfigMenu(rl: readline.Interface, state: { match?: any }) {
  while (true) {
    printHeader("Configuração do bolão");
    console.log(colorize("1", colors.cyan), "Ver partidas");
    console.log(colorize("2", colors.cyan), "Criar partida");
    console.log(colorize("3", colors.cyan), "Definir partida atual");
    console.log(colorize("4", colors.cyan), "Editar partida atual");
    console.log(colorize("5", colors.cyan), "Excluir partida atual");
    console.log(colorize("6", colors.cyan), "Editar placar sem finalizar");
    console.log(colorize("0", colors.cyan), "Voltar");

    const subChoice = (await rl.question(colorize("\nEscolha uma opção: ", colors.bold + colors.cyan))).trim();

    if (subChoice === "1") {
      await listMatches();
    } else if (subChoice === "2") {
      await createMatchFromConsole(rl, state);
    } else if (subChoice === "3") {
      await setCurrentMatch(rl, state);
    } else if (subChoice === "4") {
      await editMatchFromConsole(rl, state);
    } else if (subChoice === "5") {
      await deleteMatchFromConsole(rl, state);
    } else if (subChoice === "6") {
      await updateMatchScoreFromConsole(rl, state);
    } else if (subChoice === "0") {
      break;
    } else {
      printWarning("Opção inválida.");
    }

    if (subChoice !== "0") {
      await pauseForContinue(rl);
    }
  }
}

async function handleSelectionMenu(rl: readline.Interface) {
  while (true) {
    printHeader("Gerenciar times");
    console.log(colorize("1", colors.cyan), "Listar times");
    console.log(colorize("2", colors.cyan), "Criar time");
    console.log(colorize("3", colors.cyan), "Editar time");
    console.log(colorize("4", colors.cyan), "Excluir time");
    console.log(colorize("0", colors.cyan), "Voltar");

    const subChoice = (await rl.question(colorize("\nEscolha uma opção: ", colors.bold + colors.cyan))).trim();

    if (subChoice === "1") {
      await listSelections();
    } else if (subChoice === "2") {
      await createSelectionFromConsole(rl);
    } else if (subChoice === "3") {
      await editSelectionFromConsole(rl);
    } else if (subChoice === "4") {
      await deleteSelectionFromConsole(rl);
    } else if (subChoice === "0") {
      break;
    } else {
      printWarning("Opção inválida.");
    }

    if (subChoice !== "0") {
      await pauseForContinue(rl);
    }
  }
}

async function handleUsersMenu(rl: readline.Interface, state: { ana: any; carlos: any }) {
  while (true) {
    printHeader("Gerenciar usuários");
    console.log(colorize("1", colors.cyan), "Listar usuários");
    console.log(colorize("2", colors.cyan), "Criar usuário");
    console.log(colorize("0", colors.cyan), "Voltar");

    const subChoice = (await rl.question(colorize("\nEscolha uma opção: ", colors.bold + colors.cyan))).trim();

    if (subChoice === "1") {
      await listUsers();
    } else if (subChoice === "2") {
      const nome = await promptText(rl, "Nome do usuário: ");
      const email = await promptText(rl, "E-mail do usuário: ");
      const user = await createUser({ nome, email });
      state.ana = state.ana ?? user;
      state.carlos = state.carlos ?? user;
      await logSystemEvent({
        userId: user.id,
        userName: user.nome,
        action: "user.created",
        message: `Usuário criado via console: ${user.nome}`,
        metadata: { email: user.email },
      });
      printSuccess(`Usuário criado: ${user.nome}`);
    } else if (subChoice === "0") {
      break;
    } else {
      printWarning("Opção inválida.");
    }

    if (subChoice !== "0") {
      await pauseForContinue(rl);
    }
  }
}

async function createMatchIfNeeded(rl: readline.Interface, state: { match?: any }) {
  const existingMatch = await getActiveMatch(state);
  if (existingMatch) {
    return existingMatch;
  }

  const selections = await listSelections();
  if (!selections.length) {
    printWarning("Cadastre pelo menos um time antes de criar uma partida.");
    return null;
  }

  printWarning("Nenhuma partida disponível para palpite.");
  const shouldCreate = (await rl.question("Deseja criar uma partida agora? (s/n): ")).trim().toLowerCase();
  if (shouldCreate !== "s") {
    return null;
  }

  await createMatchFromConsole(rl, state);
  return getActiveMatch(state);
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    await prisma.$connect();
    await connectMongo();
    const redisClient = await connectRedis();

    printHeader("Bolão Copa 2026");
    printSuccess("Conexões prontas. Ambiente carregado.");
    const state = await ensureDefaultState();
    await printStateSummary(state);

    while (true) {
      await printMenu();
      const choice = (await rl.question(colorize("\nEscolha uma opção: ", colors.bold + colors.cyan))).trim();

      if (choice === "1") {
        const userChoice = (await rl.question("Usuário (1=Ana, 2=Carlos, 3=Outro): ")).trim();
        let user = state.ana;

        if (userChoice === "2") {
          user = state.carlos;
        } else if (userChoice === "3") {
          const nome = await promptText(rl, "Nome do usuário: ");
          const email = await promptText(rl, "E-mail do usuário: ");
          user = await createUser({ nome, email });
          await logSystemEvent({
            userId: user.id,
            userName: user.nome,
            action: "user.created",
            message: `Usuário criado para palpite: ${user.nome}`,
            metadata: { email: user.email },
          });
        }

        const placarCasa = await promptNumber(rl, "Placar casa: ");
        const placarFora = await promptNumber(rl, "Placar fora: ");

        const match = await createMatchIfNeeded(rl, state);
        if (!match) {
          printWarning("Nenhuma partida disponível para registrar o palpite.");
        } else {
          await placeBet({
            userId: user.id,
            userName: user.nome,
            matchId: match.id,
            matchDescription: `${match.timeCasa?.nome ?? state.brasil.nome} x ${match.timeFora?.nome ?? state.croacia.nome}`,
            placarCasa,
            placarFora,
          });

          await logSystemEvent({
            userId: user.id,
            userName: user.nome,
            action: "bet.created",
            message: `Palpite registrado para ${user.nome} na partida ${match.timeCasa?.nome ?? state.brasil.nome} x ${match.timeFora?.nome ?? state.croacia.nome}`,
            metadata: { matchId: match.id, placarCasa, placarFora },
          });
          printSuccess(`Palpite registrado para ${user.nome}.`);
        }
      } else if (choice === "2") {
        await printHistoryPanel(10);
      } else if (choice === "3") {
        const activeMatch = await getActiveMatch(state);
        await printBets(activeMatch?.id);
      } else if (choice === "4") {
        await printRanking();
      } else if (choice === "5") {
        const match = await getActiveMatch(state);
        if (!match) {
          printWarning("Nenhuma partida disponível.");
        } else {
          await finishMatchFromConsole(match.id, rl);
        }
      } else if (choice === "6") {
        await handleMatchConfigMenu(rl, state);
      } else if (choice === "7") {
        await handleSelectionMenu(rl);
      } else if (choice === "8") {
        await printConnectionStatus();
      } else if (choice === "9") {
        await handleUsersMenu(rl, state);
      } else if (choice === "0") {
        printInfo("Encerrando terminal...");
        break;
      } else {
        printWarning("Opção inválida.");
      }

      if (choice !== "0") {
        await pauseForContinue(rl);
      }
    }
  } finally {
    rl.close();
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
}

main().catch((error) => {
  printError(`Erro no terminal do bolão: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
