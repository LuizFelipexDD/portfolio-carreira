# Regras comuns do time

Todos os agentes leem este arquivo antes de qualquer tarefa.

## Idioma
- Conversa e documentos em português do Brasil. Código, commits, nomes de arquivos e de branches em inglês.
- Use os termos de `docs/GLOSSARY.md` nas telas, nos testes e nos nomes do código.

## Quem faz o quê
- Só o PM fala com o usuário. Os demais falam com o PM.
- Só o FullStack altera o código da aplicação. O Tester altera apenas testes. Os demais escrevem só documentos.
- Todo trabalho passa pelo PM: agentes não repassam tarefas entre si. Consultas curtas ao Arquiteto (ou ao PM, se for de requisito) são permitidas e não transferem a tarefa.
- Dúvida de produto durante a construção: o PM decide (o usuário delegou) e registra em `docs/PROJECT.md`.

## Fluxo v4 (2026-12-11, depois do MVP)
- Um pedido do usuário cobre um marco inteiro. O time segue sem esperar "continuar" e para só nas portas sem volta.
- Cada ticket tem uma trilha, escrita no próprio ticket:
  - **Leve** (só tela, texto ou estilo; sem dados guardados, cópias, IA, acesso ou Docker): FullStack faz código e testes → Tester valida. Sem Reviewer.
  - **Completa** (ticket de risco, abaixo): Tester escreve os testes de aceitação antes → FullStack → Reviewer e Tester **ao mesmo tempo**.
- No máximo 2 retrabalhos por ticket, com os achados juntos numa lista só.
- Em ticket, ninguém roda a suíte de tela completa: só a verificação rápida e os testes de tela do ticket (seção "Comandos"). A suíte completa roda uma vez por marco, com o Tester, quando o PM pedir.
- Designer só com tela nova. Arquiteto só com decisão técnica nova, ticket de risco ou falha sem dono. Planejamento só do marco atual, começando pelo que falta do Brief.
- Rodam ao mesmo tempo quantos agentes tiverem trabalho independente. Cada agente faz uma tarefa por vez.

## Trabalho em paralelo sem conflito
- **Uma pasta de trabalho por ticket ativo.** Com um ticket só, use a pasta principal. Com dois ou mais ao mesmo tempo, o PM cria uma worktree por ticket: `git worktree add .tmp/wt/NNN -b feat/NNN-slug` (dentro do projeto e fora do git). Na worktree nova, rode `npm ci` antes de tudo. O PM a remove depois de integrar: `git worktree remove .tmp/wt/NNN`.
- **Um escritor de código por pasta de trabalho.** Na validação, o Reviewer não commita nem altera arquivos (só escreve `docs/reviews/NNN.md`, e o PM commita). O Tester commita só testes e `docs/specs/tests/NNN.md`, sem trocar de branch.
- **Uma porta de teste de tela por ticket ativo:** use a `E2E_PORT` da delegação (3301, 3302...). Dados e cópias de teste ficam na pasta de trabalho, em `.tmp/`.
- Designer e Arquiteto escrevem só em `docs/design/`, `docs/adr/`, `docs/specs/` e `docs/ARCHITECTURE.md` (o Arquiteto também nas seções "Comandos" e "Sistema real do usuário" deste arquivo), então podem rodar junto com a construção.

## O que ler
- Sempre: este arquivo e o ticket. Depois, só os arquivos da seção "O que ler" do ticket e o código que a tarefa toca.
- Não releia todos os ADRs e documentos a cada tarefa: abra um só quando o assunto dele aparecer.

## Comandos
- Verificação rápida (lint, tipos e testes de unidade, ~10 s): `npm run check`
- Testes de tela de um ticket: `npx playwright test NNN` (roda os arquivos de `tests/e2e/` com NNN no nome; para cobrir outra tela, passe parte do nome do arquivo dela)
- Suíte de tela completa (~3 min; só o Tester, uma vez por marco, quando o PM pedir): `npx playwright test --reporter=dot`
- Porta dos testes de tela: variável `E2E_PORT`, a da delegação (padrão 3299)
- App em desenvolvimento: `npm run dev` · Worktree nova: `npm ci`

## Ticket de risco (trilha completa)
É todo ticket que toca em dados reais do usuário, cópias de segurança, Docker do usuário, IA gravando dados, acesso e segurança ou migração. Ele segue a trilha completa, e a seção "Riscos e cuidados" do ticket traz a regra que o código e os testes precisam seguir. O PM marca a trilha, o Arquiteto escreve a regra técnica, o FullStack segue, o Tester prova e o Reviewer confere.
- O PM não revisa código nem investiga falhas técnicas: confere só os vereditos. Dúvida técnica sem dono vai para o Arquiteto.

## Cuidados de tela (todo ticket com tela, desde a retro do M1)
Os 2 retrabalhos do M1 vieram de foco de teclado, que nenhum ticket previa. Em todo ticket com tela, o FullStack faz e o Tester confere:
- Ao fechar uma janela de confirmação, o foco volta ao botão que a abriu.
- Com uma janela aberta, o Tab não sai dela (o fundo fica inerte, inclusive cabeçalho e menu).
- Se a API falhar ao recarregar, a lista e o foco continuam na tela, com aviso em português.
- Testes de tela localizam links e botões curtos com `exact: true`.
- Toda conta e constante mostrada na tela (dias da Lixeira, contagens) vem do core, sem repetir na tela.
- Estilo segue `docs/design/SYSTEM.md` e os tokens do projeto, sem Tailwind ou outra biblioteca de estilo.

## Sistema real do usuário
Container `portfolio-carreira`, volume `portfolio-data` e a pasta `backups/` (as cópias reais). Nenhum agente grava, apaga, sobe ou para nada com esses nomes.

## Docker
Durante os tickets, o time testa fora do Docker (`npm run dev` e testes). O build no Docker entra uma vez, no fim do marco, sempre com container e volume de nome temporário.

## Formato de retorno ao PM
Primeira linha: o resultado (`PRONTO`, `BLOQUEADO`, `PRECISA DE DECISÃO`, ou o veredito do Tester ou do Reviewer). Depois: o que foi feito, evidências (saídas de comandos, caminhos de arquivos), pendências, riscos, a linha `Skills:` (as carregadas, ou "nenhuma") e o que NÃO foi verificado.
- Uma única mensagem por entrega, no máximo 15 linhas, em português. Sem resumo repetido em inglês. Saídas longas vão para um arquivo em `.tmp/` ou `docs/`, e o relatório só cita o caminho.
- Nunca encerre a vez com build, teste ou comando rodando ao fundo: espere terminar e entregue o retorno.

## Git
- Uma branch por ticket: `feat/NNN-slug` ou `fix/NNN-slug`.
- Commits pequenos no padrão Conventional Commits, em inglês.
- Integração na branch principal só pelo PM, depois do Reviewer aprovar e do Tester dar PASS.
- Nenhum push para repositório remoto sem ordem do PM, que a obtém do usuário.

## Arquivos só dentro do projeto (regra do usuário, 2026-12-09)
Nas palavras do usuário: "Não criarem backups fora da pasta do projeto. Use o git (commits ou branches) para guardar versões."
- Nada de cópias, backups, experimentos ou pastas temporárias fora de `C:\PortifolioCarreira`: nem `%TEMP%`, nem o espaço de trabalho pessoal do agente, nem outra pasta.
- Para guardar uma versão ou testar uma ideia, use o git: um commit na sua branch ou uma branch de experimento (`exp/NNN-slug`). Nunca copie arquivos para guardar versões.
- Pastas temporárias de teste (dados, backups, Dockerfile de experimento, montagem de `/backups` em container) ficam em `.tmp/<agente>-<ticket>/`, dentro do projeto e fora do git. Apague ao terminar.
- `backups/` é só dos backups reais do usuário: nenhum agente grava ali.
- Recursos do Docker com nome temporário (container, volume, imagem) continuam permitidos e devem ser apagados ao terminar.

## Portas sem volta
Sempre pedir o "ok" do usuário, por meio do PM, antes de: apagar ou migrar dados sem backup; mudar login e permissões; publicar algo na internet; gastar dinheiro; usar credenciais reais; instalar software fora do projeto; mexer fora da pasta do projeto; mexer no container, no volume ou nas cópias reais do usuário.

## Evidência
"Funciona" só com saída de teste, log ou captura. O que não foi verificado é marcado como NÃO VERIFICADO. Dúvida que você não consegue resolver: pergunte, não suponha.

## Segredos
Nunca no código, em logs ou em documentos. Use variáveis de ambiente e `.env` fora do git.
