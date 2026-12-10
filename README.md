# Portfólio de Carreira

Sistema local para registrar suas Entregas e ver o progresso no Painel. Roda só no seu computador.

Projeto construído por um time de agentes no OpenBot. Comece por [docs/PROJECT.md](docs/PROJECT.md) e [docs/STATUS.md](docs/STATUS.md).

## Usar (um comando)

Precisa do Docker instalado.

```sh
docker compose up -d --build
```

Depois abra http://localhost:3210.

- **Parar:** `docker compose stop`
- **Configurar:** copie `.env.example` para `.env` e ajuste porta, fuso ou pasta de backups. Não há segredos.
- **Seus dados** ficam no volume `portfolio-data`, fora do código.

## Cópias de segurança

Toda vez que o sistema liga, ele grava uma cópia em `backups\` (ou na pasta de `BACKUP_HOST_DIR` no `.env`). O nome usa a hora de Brasília (troque com `TZ` no `.env`). Cada cópia é uma pasta `AAAA-MM-DD_HHMMSS` com `portfolio.db` e `manifest.json`. Ficam as 30 mais recentes; as mais antigas o próprio sistema apaga. Outras pastas e arquivos que você puser lá não são tocados.

Fazer uma cópia agora, com o sistema rodando:

```sh
docker exec portfolio-carreira node src/cli/backup.ts
```

O comando mostra o nome da pasta criada.

## Conectar ao Claude Code

Com o sistema rodando (`docker compose up -d --build`), rode uma vez:

```sh
claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts
```

Depois é só perguntar. O Claude Code usa a ferramenta `list_items` e lê os mesmos dados da tela: Entregas, Feedbacks, Cursos, Resultados e o PDI (o que está na Lixeira não aparece). Perguntas de exemplo:

- "O que preciso fazer esta semana?" (lê as Ações do PDI, com prazo e atrasadas)
- "Quais Feedbacks recebi no trimestre?"
- "Quais Resultados tive este ano?"

A IA só lê; criar, editar e apagar vem depois. Listas muito longas vêm cortadas nas 100 mais recentes, e a IA avisa e pode pedir um ano só.

## Desenvolver

Precisa do Node 24 e do Microsoft Edge (para os testes de tela).

```sh
npm install        # instala e liga o gancho de pre-commit
npm run dev        # compila a tela e sobe em http://localhost:3210 (dados em ./.data-dev)
npm run seed       # grava 5 Entregas "(exemplo)" em ./.data-dev
npm run backup     # cópia de ./.data-dev em ./.data-dev/backups
npm run check      # formato, lint, tipos e testes
npm run test:e2e   # testes de tela no Edge (dados e backups numa pasta temporária)
```

Em desenvolvimento, as cópias vão para `<DATA_DIR>/backups` (`./.data-dev/backups`), nunca para `./backups`, que guarda as cópias reais do Docker. Para outra pasta, defina `BACKUP_DIR` (vazio conta como não definido).

Mudou o código? Pare com Ctrl+C e rode `npm run dev` de novo.
