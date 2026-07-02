# Bolão da Copa 2026

Este projeto foi desenvolvido como atividade acadêmica para mostrar, de forma prática, como um sistema pode usar mais de um tipo de banco de dados ao mesmo tempo. A ideia central é simples: cada tecnologia é usada para resolver um problema diferente, e todas trabalham juntas para fazer o bolão funcionar.

## Integrantes do grupo

- Jean Lucas
- Eduardo Mota
- João Vitor Neves
- João Vitor Moreira

## Objetivo do projeto

O objetivo deste trabalho é construir um sistema de bolão da Copa do Mundo com uma arquitetura de persistência poliglota. Isso significa que o projeto usa mais de uma tecnologia de armazenamento para organizar os dados de formas diferentes.

Em resumo, o sistema faz o seguinte:

- salva os dados principais no PostgreSQL;
- registra eventos e histórico no MongoDB;
- mantém a classificação atualizada em tempo real no Redis.

Assim, quando alguém faz um palpite, o sistema guarda essa informação, registra a ação e, depois que a partida termina, calcula os pontos e atualiza o ranking.

## Como o projeto foi pensado

A ideia não era montar uma interface bonita, mas sim mostrar como a lógica de dados pode ser organizada de um jeito mais profissional. O bolão funciona como um exemplo de como sistemas reais separam dados por necessidade: uns precisam de relacionamento forte, outros precisam de velocidade e outros precisam guardar eventos com mais flexibilidade.

## Arquitetura do sistema

### 1. PostgreSQL + Prisma ORM
O PostgreSQL é o banco principal do sistema. Ele guarda as informações mais estruturadas, como:

- usuários;
- times;
- partidas;
- palpites.

Esse banco foi escolhido porque esses dados precisam de organização e relação entre si. O Prisma ajuda a escrever as consultas de uma forma mais limpa e segura.

### 2. MongoDB
O MongoDB é usado para guardar os eventos do sistema. Aqui entram informações como:

- palpite criado;
- partida encerrada;
- mensagem do sistema;
- histórico de ações.

Esse banco é útil porque não exige uma estrutura rígida para cada registro.

### 3. Redis
O Redis é usado para manter o ranking do bolão rapidamente. Como ele trabalha na memória, a leitura e a atualização da classificação ficam bem mais ágeis.

## Modelagem dos dados

A seguir, estão os diagramas que representam a estrutura lógica dos bancos usados no projeto.

### Diagrama do banco relacional (PostgreSQL)

![DER PostgreSQL](src/database/DER/Suparbase.png)

### Diagrama do banco documental (MongoDB)

![DER MongoDB](src/database/DER/Mongodb.png)

### Diagrama do banco em memória (Redis)

![DER Redis](src/database/DER/Redis.png)

## Estrutura das pastas

- src/database: conexões com PostgreSQL, MongoDB e Redis.
- src/repositories: comandos para ler e gravar dados em cada banco.
- src/services: regras de negócio, como criar palpites e calcular pontuação.
- src/runner.ts: fluxo principal da simulação.
- src/console.ts: interface de terminal para gerenciar o bolão.
- prisma/schema.prisma: modelo do banco relacional.
- docker-compose.yml: arquivo complementar para ambientes locais, caso seja necessário testar com containers.

## Requisitos para rodar o projeto

Você precisa ter instalado:

- Node.js
- npm
- acesso às credenciais dos bancos em nuvem (PostgreSQL, MongoDB e Redis)

Obs.: o uso do Docker não é obrigatório para este projeto. Ele pode ser usado apenas como opção complementar, caso alguém queira testar a aplicação com containers localmente.

## Passo a passo para executar

### 1. Baixar o projeto

```bash
git clone <url-do-repositorio>
```

### 2. Instalar as dependências

```bash
npm install
```

### 3. Configurar as variáveis de ambiente

Crie um arquivo .env com base no exemplo fornecido e preencha as URLs e credenciais dos serviços em nuvem.

```bash
cp .env.example .env
```

Nesse arquivo, você deve informar as conexões para o PostgreSQL, MongoDB e Redis hospedados na nuvem.

### 4. Preparar o banco relacional

```bash
npm run db:setup
```

Esse comando cria a estrutura do Prisma e popula os dados iniciais do projeto.

### 5. Rodar a simulação principal

```bash
npm run dev
```

Esse comando executa a simulação do bolão e mostra no terminal:

- criação de usuários;
- criação de partidas;
- registro de palpites;
- encerramento da partida;
- atualização do ranking;
- registro de atividades no feed.

### 6. Rodar o console interativo

```bash
npm run console
```

Esse comando abre um terminal interativo com opções para gerenciar o bolão, como criar partidas, alterar times, registrar palpites e visualizar o ranking.

## Fluxo da aplicação

### Fluxo de aposta
1. O usuário escolhe uma partida.
2. O sistema verifica se o palpite ainda pode ser feito.
3. A aposta é salva no banco relacional.
4. A ação é registrada no MongoDB.

### Fluxo de encerramento da partida
1. O administrador informa o resultado oficial.
2. O sistema compara os palpites com o placar real.
3. Os pontos são calculados.
4. O ranking no Redis é atualizado.
5. O feed registra a conquista ou a atualização.

### Fluxo de consulta
O projeto também permite consultar:

- palpites da partida;
- ranking global;
- últimas atividades do feed.

## Regras de negócio mais importantes

- Cada usuário pode ter apenas um palpite por partida.
- O palpite não pode ser criado ou alterado depois do início da partida.
- O ranking é atualizado em tempo real com Redis.
- O feed aceita diferentes tipos de evento sem precisar seguir uma estrutura rígida.

## Considerações finais

Este projeto foi pensado para mostrar, de forma realista, como um sistema pode combinar diferentes tecnologias de persistência para resolver problemas diferentes. O PostgreSQL organiza os dados principais, o MongoDB registra eventos e o Redis torna a classificação muito mais rápida.

Em outras palavras, o trabalho mostra que, em sistemas maiores, nem todo dado precisa ser armazenado da mesma forma. Cada banco tem uma função, e a combinação entre eles faz a aplicação ser mais eficiente.
