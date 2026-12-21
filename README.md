# Portfólio de Carreira

Sistema pessoal para registrar a própria carreira (o que você entregou, os feedbacks que recebeu, os cursos, as avaliações e o plano de desenvolvimento) e ver o progresso num Painel. Roda só no seu computador, sem internet e sem login, e uma IA (Claude) pode ler e gravar os mesmos dados.

## O que o sistema faz

- **Painel:** contadores do ano, Entregas mês a mês, Feedbacks recentes e o checklist das Ações do PDI.
- **Entregas:** o que você fez, com o resultado (métrica e impacto), as ferramentas usadas e as Competências mostradas.
- **Feedbacks:** Elogios e Pontos de melhoria, de 1:1, conversa informal ou Avaliação, com as Competências citadas.
- **Cursos:** em andamento ou concluídos, com o Certificado anexado.
- **Competências e Avaliações:** Competências técnicas e comportamentais com as evidências ligadas a cada uma; Avaliações com o documento anexado.
- **PDI (Plano de Desenvolvimento Individual):** Objetivos de curto, médio e longo prazo, cada um com as suas Ações e prazos. Marcar uma Ação como feita guarda a data.
- **Preparar 1:1 ou Avaliação:** junta numa página o que aconteceu no período (Entregas, Feedbacks, Ações feitas) e copia tudo como texto para a pauta.
- **Lixeira:** apagar nunca apaga de vez. O item vai para a Lixeira, pode voltar, e só sai sozinho depois de 30 dias.
- **Cópias de segurança:** uma cópia ao ligar o sistema e outra quando você pedir, com restauração por comando.
- **IA pelo MCP:** o Claude lê tudo e cria, edita, apaga (para a Lixeira) e restaura registros, com as mesmas regras da tela.
- **Tema:** Automático, Claro ou Escuro.

## Usar (Docker)

Precisa do [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```sh
docker compose up -d --build
```

Depois abra http://localhost:3210.

- **Parar:** `docker compose stop`
- **Configurar:** copie `.env.example` para `.env` e ajuste a porta (`APP_PORT`), o fuso (`TZ`) ou a pasta das cópias (`BACKUP_HOST_DIR`). Não há segredos.
- **Seus dados** ficam no volume do Docker `portfolio-data`, fora do código. O sistema só aceita conexões do próprio computador (127.0.0.1).
- **Atualizar** para uma versão nova: baixe o código novo e rode `docker compose up -d --build` de novo. Antes de mudar o banco, o sistema faz uma cópia de segurança sozinho.

## Cópias de segurança

Toda vez que o sistema liga, ele grava uma cópia na pasta `backups/` do projeto (ou na pasta de `BACKUP_HOST_DIR`). Cada cópia é uma pasta `AAAA-MM-DD_HHMMSS` (hora do fuso de `TZ`) com `portfolio.db`, os anexos e `manifest.json`. Ficam as 30 mais recentes; as mais antigas o próprio sistema apaga. Outras pastas e arquivos que você puser lá não são tocados.

Fazer uma cópia agora, com o sistema rodando:

```sh
docker exec portfolio-carreira node src/cli/backup.ts
```

O comando mostra o nome da pasta criada.

### Restaurar uma cópia

1. Escolha a pasta da cópia em `backups/` (o nome é a data e a hora, por exemplo `2026-12-01_100000`).
2. Pare o sistema: `docker compose stop`.
3. Restaure: `docker compose run --rm app node src/cli/restore.ts /backups/2026-12-01_100000` (troque pelo nome da sua pasta).
4. Leia a mensagem: antes de trocar, o comando guarda o estado atual numa cópia nova e mostra o nome dela. Se algo der errado, nada é trocado e a mensagem diz qual cópia restaurar.
5. Ligue de novo: `docker compose up -d`. Se a cópia for de uma versão anterior do programa, ele a atualiza sozinho ao ligar.

## Conectar ao Claude Code (IA pelo MCP)

O sistema traz um servidor MCP (o protocolo que deixa a IA usar ferramentas) que roda dentro do mesmo container. Com o sistema rodando, conecte o Claude Code uma vez:

```sh
claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts
```

Ferramentas: `list_items` (lê Entregas, Feedbacks, Cursos, Competências, Avaliações e o PDI; o que está na Lixeira não aparece), `create_item`, `update_item`, `delete_item` e `restore_item`. Pedidos de exemplo:

- "O que preciso fazer esta semana?" (lê as Ações do PDI, com prazo e atrasadas)
- "Quais Feedbacks recebi no trimestre?"
- "Qual foi o resultado das minhas Entregas deste ano?"
- "Registra uma Entrega de hoje: publiquei o painel de vendas"
- "Marca a Ação 'Ler o livro' do PDI como feita"
- "Apaga o Feedback 12" (vai para a Lixeira; "restaura o Feedback 12" traz de volta)

Antes de gravar, a IA diz o que vai gravar; antes de apagar, pede confirmação. Antes de cada gravação o sistema faz uma cópia de segurança própria da IA (no máximo uma por hora, guarda 10). Anexos só pela tela; a IA vê apenas o nome e o tipo deles. Listas longas vêm cortadas nas 100 mais recentes, e a IA avisa e pode filtrar por ano.

Para o Claude Desktop, a configuração equivalente está em [docs/adr/0004-mcp-e-conexao-claude.md](docs/adr/0004-mcp-e-conexao-claude.md).

## Desenvolver

Precisa do Node 24. Os testes de tela usam o Microsoft Edge.

```sh
npm install        # instala as dependências e liga o gancho de pre-commit (roda npm run check)
npm run seed       # grava Entregas de exemplo em ./.data-dev
APP_PORT=3398 npm run dev   # compila a tela e sobe em http://localhost:3398 (dados em ./.data-dev)
npm run backup     # cópia de ./.data-dev em ./.data-dev/backups
```

No PowerShell, defina a porta antes: `$env:APP_PORT='3398'; npm run dev`.

- Use sempre `APP_PORT` numa porta livre. Sem ela, o app usa a 3210, a mesma do sistema em Docker.
- Em desenvolvimento, as cópias vão para `./.data-dev/backups`, nunca para `./backups`, que guarda as cópias reais do Docker. Para outra pasta, defina `BACKUP_DIR`.
- Mudou o código? Pare com Ctrl+C e rode `npm run dev` de novo.

## Testar

```sh
npm run check                          # formato, lint, tipos e testes de unidade (Biome, tsc, Vitest)
npx playwright test                    # todos os testes de tela, no Edge
npx playwright test 803                # só os arquivos de tests/e2e com 803 no nome
```

Os testes de tela sobem o app sozinhos, na porta de `E2E_PORT` (padrão 3299), com dados e cópias numa pasta temporária em `.tmp/`. Nada toca nos dados reais.

## Estrutura das pastas

```
src/
  core/      regras, banco SQLite, migrações, Lixeira, anexos e cópias (único que toca nos dados)
  server/    servidor HTTP (Fastify) e a API usada pela tela
  mcp/       servidor MCP: as ferramentas da IA
  cli/       comandos de cópia, restauração e dados de exemplo
  web/       a tela (React + Vite)
  testing/   bancos de versões antigas para testar atualizações
tests/e2e/   testes de tela (Playwright)
scripts/     ensaio de atualização no Docker
docs/        projeto, arquitetura, decisões (adr/), design, especificações e histórico do time
Dockerfile · compose.yaml · .env.example
```

Para entender as escolhas técnicas, comece por [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e [docs/PROJECT.md](docs/PROJECT.md).

## Licença

Todos os direitos reservados. Nenhuma permissão de uso, cópia ou distribuição é concedida sem autorização.
