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

## Desenvolver

Precisa do Node 24 e do Microsoft Edge (para os testes de tela).

```sh
npm install        # instala e liga o gancho de pre-commit
npm run dev        # compila a tela e sobe em http://localhost:3210 (dados em ./.data-dev)
npm run seed       # grava 5 Entregas "(exemplo)" em ./.data-dev
npm run check      # formato, lint, tipos e testes
npm run test:e2e   # testes de tela no Edge
```

O servidor reinicia sozinho quando `src/server` ou `src/core` mudam. Mudou a tela (`src/web`)? Rode `npm run dev` de novo.
