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

### Restaurar uma cópia

1. Escolha a pasta da cópia em `backups\` (o nome é a data e a hora, por exemplo `2026-12-01_100000`).
2. Pare o sistema: `docker compose stop`.
3. Restaure: `docker compose run --rm app node src/cli/restore.ts /backups/2026-12-01_100000` (troque pelo nome da sua pasta).
4. Leia a mensagem: antes de trocar, o comando guarda o estado atual numa cópia nova e mostra o nome dela. Se algo der errado, nada é trocado e a mensagem diz qual cópia restaurar.
5. Ligue de novo: `docker compose up -d`. Se a cópia for de uma versão anterior do programa, ele a atualiza sozinho ao ligar; você não precisa fazer nada.

## Conectar ao Claude Code

Com o sistema rodando (`docker compose up -d --build`), rode uma vez:

```sh
claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts
```

Depois é só pedir. O Claude Code lê os mesmos dados da tela com `list_items` (Entregas, Feedbacks, Cursos, Avaliações, Competências e o PDI; o que está na Lixeira não aparece) e também grava, com as mesmas regras da tela. Perguntas e pedidos de exemplo:

- "O que preciso fazer esta semana?" (lê as Ações do PDI, com prazo e atrasadas)
- "Quais Feedbacks recebi no trimestre?"
- "Quais resultados tive nas Entregas deste ano?"

- "Registra uma Entrega de hoje: publiquei o painel de vendas"
- "Edita a Entrega 3: a métrica do resultado agora é 35%"
- "Marca a Ação 'Ler o livro' do PDI como feita"
- "Apaga o Feedback 12" (vai para a Lixeira)

Antes de gravar, a IA diz o que vai gravar; antes de apagar, pede confirmação. Apagar manda o item para a Lixeira, e dá para restaurar pela tela ou pedindo "restaura o Feedback 12". Antes de cada gravação o sistema faz uma cópia de segurança (no máximo uma por hora). Anexos continuam só pela tela. Listas muito longas vêm cortadas nas 100 mais recentes, e a IA avisa e pode pedir um ano só.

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
