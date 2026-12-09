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

Toda vez que o sistema liga, ele grava uma cópia em `backups\` (ou na pasta de `BACKUP_DIR` no `.env`). Cada cópia é uma pasta `AAAA-MM-DD_HHMMSS` com `portfolio.db` e `manifest.json`. Ficam as 30 mais recentes; as mais antigas o próprio sistema apaga. Outras pastas e arquivos que você puser lá não são tocados.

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

Depois pergunte ao Claude Code "quais são minhas entregas?". Ele usa a ferramenta `list_items` e lê os mesmos dados da tela. Por enquanto a IA só lê; criar, editar e apagar vem depois.

## Desenvolver

Precisa do Node 24 e do Microsoft Edge (para os testes de tela).

```sh
npm install        # instala e liga o gancho de pre-commit
npm run dev        # compila a tela e sobe em http://localhost:3210 (dados em ./.data-dev)
npm run seed       # grava 5 Entregas "(exemplo)" em ./.data-dev
npm run backup     # cópia de ./.data-dev em ./backups (ou DATA_DIR e BACKUP_DIR do .env)
npm run check      # formato, lint, tipos e testes
npm run test:e2e   # testes de tela no Edge
```

Mudou o código? Pare com Ctrl+C e rode `npm run dev` de novo.
