# Retro M1 · Dados (tickets 101–104)
Fontes: git log/reflog (horário do committer, porque o rebase guarda a data antiga do autor), mtime de arquivos, canal seq 353–749. Horário local de 09/12. Não medido: tokens e início real de cada agente.

## 1. Linha do tempo
| Ticket | Teste antes | FullStack | Reviewer | Tester | Retrabalho | Na main |
|---|---|---|---|---|---|---|
| 101 | 15:48–15:58 | 16:00–16:05 | até 16:10 | FAIL 16:13 | 16:25–16:34 | 16:35 |
| 102 | 15:58–16:08 | 16:10–16:19 | final 16:48 | FAIL 16:30, PASS 16:55 | 16:30–16:45 (+integração) | 17:00 |
| 103 | — | 16:50–16:59 | 17:01–17:02 | 17:00–18:11 | 0 | 18:13 |
| 104 | — | ensaio 17:00–18:02 | 18:14–18:19 | 18:14–18:22 | 0 | 18:22 |
- Início 15:25:51 · integração 18:22:44 (**2h57m**) · fechamento 951be29 18:46:15 (**3h20m**). Construção 15:57→18:22 = 2h25m.

## 2. Planejamento vs construção
- Perguntas do PM e plano: 15:25–15:38 (13 min, dos quais 6,3 min esperando o "ok").
- Arquiteto e Designer: 15:38:51→15:47:17 (**~8,5 min**), commit 8eadece: tickets 170 linhas, spec 46, ADR 0007 24, design ~282.
- Primeiro teste às 15:57:52 e primeiro código às 16:00:32: **32 min** depois do início, **19 min** depois do "ok". No M0, só o planejamento gerou ~5.900 linhas de doc.

## 3. Paralelo real vs fila
- Em paralelo: Tester escreve testes do 102 enquanto o FullStack faz o 101; Reviewer e Tester do 101 com o FullStack do 102; retrabalhos 101 e 102 ao mesmo tempo (16:25–16:34); 103 com a validação final do 102; ensaio 104 com o Tester do 103; Reviewer e Tester do 104 juntos.
- Em fila: um só Tester fez os testes antes do 101 e depois os do 102 (~20 min em série). O 104 ficou parado das 18:02 às 18:13 (**11 min**) esperando o Tester do 103 e o rebase.
- Caminho crítico: o Tester do 103 levou **71 min** (17:00→18:11) num ticket sem risco, mais que o próprio ensaio do 104 (62 min). Causa a confirmar: casos de borda, um teste de foco feito e depois retirado, e a troca de 3 seletores.

## 4. Retrabalho
- 2 ciclos (101=1, 102=1; 103=0, 104=0).
- 101 · D-01: o foco cai no `<body>` ao fechar a confirmação. Não estava previsto (o "Riscos e cuidados" do 101 trata só de dados).
- 102 · D-02: o inert não cobre o cabeçalho e o menu, **a mesma família de foco do D-01**. O D-01 apareceu às 16:13 e não foi repassado ao 102, que falhou às 16:30.
- 102 · sugestões do Reviewer: o padrão da migração deve ser "só banco novo" e a cópia antes do purge (interação 101×102). Nenhuma das duas estava prevista nas regras 1–4.
- 103: a mudança quebrou 16 e2e do 102 (seletor "PDI" sem exact); custou 1 decisão do PM e 3 linhas. Um D-01 baixo ficou aberto.
- Nenhum ticket cita foco ou inert nos riscos. Repetição do M0: teste de regressão nunca visto falhar (não houve); FullStack sem relatório (não houve). Respostas em inglês **repetiram** (seq 538, 542 e várias narrações).

## 5. Papel vs código (diff 8eadece^..951be29)
| | docs/ | src (código) | src (*.test.*) | tests/ | código + testes |
|---|---|---|---|---|---|
| M1 | 1.298 (~1.050 só do M1, estimativa) | 2.314 | 1.750 | 1.490 | **5.554** |
| M0 | ~5.900 | — | — | — | ~2.300 |
- A proporção virou: o M0 tinha 2,6 linhas de doc por linha de código; o M1 tem 1 de doc para 4,3 de código. Dentro da construção (8eadece..951be29), docs foram só +464.

## 6. Coordenação: falhas e custo
- Paradas do PM esperando o usuário, contra a regra v3 de não pedir "continuar": 16:22→16:25 (~5,5 min) e 16:48→16:50 (~2 min). Total **~7,5 min** que dava para evitar.
- O roteiro do 104 com o usuário levou 22 min (18:23→18:45). Era esperado (HITL).
- Somando as esperas pelo usuário, foram **~39 min** (2 + 1 + 6,3 + 5,5 + 2 + 22). Estimativa.
- Troca de modelo por limite de uso: PM (seq 654), Reviewer (701), Arquiteto (702). Custo em qualidade e tempo: a confirmar.
- O docker não estava no PATH do bash do Tester no 104 (Docker reinstalado por usuário às 12:25). O custo coube nos 8 min do Tester. Minutos exatos: a confirmar.
- Rebase em cadeia do 104 (d1768bf→6b99a31→754e8c7): a evidência ficou citando 4094c9d. O Reviewer confirmou que o src não mudou, então não houve retrabalho.
- Conflito de CSS no rebase do 102 sobre o 101, resolvido em ~1 min (cae38a0).
- Mensagens no canal: ~397 para 4 tickets (M0: ~350), contando as narrações.
