# Passagem de bastão · fim do Marco 0 (2026-12-09)

Para quem abrir uma conversa nova: leia `docs/STATUS.md`, depois este arquivo.

## Onde estamos
- Marco 0 fechado: registrar e listar Entregas, IA lendo as Entregas, cópia de segurança automática, primeiro uso real no Docker confirmado pelo usuário.
- Main em e103bdf (sem push). Docs do fechamento: commit `docs(pm)` pendente.
- O usuário acha o sistema "bem cru" e quer conversar antes do próximo passo.

## Decisões já tomadas
- Design variante C, com a barra do PDI Curto/Médio/Longo.
- Stack: Node 24 + TypeScript, Fastify, React com Vite, SQLite (better-sqlite3), zod; Biome, Vitest, Playwright.
- Roda no Docker em `127.0.0.1:3210`; só o próprio computador acessa.
- Cópias em `C:\PortifolioCarreira\backups`, 30 mais recentes, horário de Brasília.
- IA via MCP só lê nesta versão.
- Fluxo de trabalho e portas sem volta: ver STATUS.md, seção "Fluxo combinado".

## Próximo marco (proposta, a discutir com o usuário)
- Marco 1: tickets 101–112 em `docs/specs/proposta-tickets-M0-M2.md` (112 com o usuário).
- Marco 2: tickets 201–205 (205 com o usuário).
- Ouvir primeiro o que o usuário sente que falta; reordenar o M1 conforme isso.

## Pontos em aberto
- Usuário: Lixeira de 30 dias; cópia extra em HD externo; IA ler PDFs no M2.
- Designer: 3 tokens novos, sombra da gaveta fechada, sugestões S1–S8.
- Arquiteto: caminho do docker.exe no ADR 0004; nota no ADR 0006; levantamento de arquitetura do M0.
- README: corrigir "Parar: `docker compose stop`" para `docker compose down` (os dois mantêm os dados).
- `taste-skill-kit/` na pasta do projeto não é do projeto (não versionado).

## Arquivos
- `docs/PROJECT.md`, `docs/specs/M0-tracer.md`, `docs/specs/proposta-tickets-M0-M2.md`
- `docs/BACKLOG.md`, `docs/STATUS.md`, `CHANGELOG.md`, `docs/TEAM.md`
- `docs/retro/M0.md`, `docs/roteiro-004.md`, `docs/reviews/`, `docs/specs/tests/`
