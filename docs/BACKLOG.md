# Backlog

> Mantido pelo PM. Só o marco atual tem tickets; as ideias futuras ficam numa linha cada. Os Marcos 0 e 1 foram fechados em 2026-12-09 e o Marco 2 em 2026-12-10.

## Marco 8 · Preparar 1:1 ou Avaliação (spec `docs/specs/M8.md`) · EM CONSTRUÇÃO
| Ticket | Título | Trilha | Bloqueado por | Estado |
|---|---|---|---|---|
| 801 | Tela Preparar 1:1: período, Entregas e Feedbacks | leve | nada (spec `docs/design/M8.md`) | feito (main fbd471a; Tester PASS e Designer FIEL, 1 retrabalho) |
| 802 | Cursos concluídos e Ações feitas no período | completa | 801 (tela) | feito (main 14b15e8; Reviewer APROVADO, Tester PASS, Designer sem Importantes, 0 retrabalhos) |
| 803 | Copiar como texto | leve | 802 | feito (main f9e7d14; Tester PASS, Designer sem Importantes, 0 retrabalhos) |
| Ensaio | Atualizar o sistema real do M7 para o M8 (migração 0012) | completa | 803 | ensaio PASS (2026-12-15); espera o usuário (`docs/roteiro-M8.md`) |

## Marco 7 · Resultado na Entrega, ordem do Feedback, Certificado à vista (spec `docs/specs/M7.md`) · PRONTO NA MAIN (falta o sistema real)
| Ticket | Título | Risco | Estado |
|---|---|---|---|
| 701 | Feedback com título e nova ordem; Certificado à vista | sim | feito (main) |
| 702 | Resultado vira parte da Entrega | sim | feito (main) |
| 703 | Atualizar o sistema real (`docs/roteiro-703.md`, substitui o 605) | sim | ensaio PASS; espera o "ok" do usuário |
| 704 | Feedback: conversa e pessoa na mesma linha | não | feito (main); falta o usuário atualizar |
| 705 | Feedback: nova ordem dos campos no formulário | não | feito (main); falta o usuário atualizar |
| 706 | Feedback: card na ordem tipo, título, conversa, data | não | feito (main, Tester PASS 2026-12-14); falta o usuário atualizar |
| 707 | Feedback: linha da conversa abaixo do título | não | já era assim desde o 706; só teste novo (main) |

## Marco 6 · Terminar o Brief e a IA que grava (spec `docs/specs/M6.md`) · PRONTO NA MAIN (falta o sistema real, 605)
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 601a | Competências: banco, tela e evidências | AFK | sim | Designer, Arquiteto (feitos) | feito (main 18ca287) |
| 602 | Avaliações | AFK | sim | Designer, Arquiteto (feitos) | feito (main) |
| 601b | Etiquetas em Entrega, Curso, Feedback; Competência na Ação; campos da Entrega do Brief | AFK | sim | 601a | feito (main) |
| 603a | Anexos: banco, arquivos, cópias | AFK | sim | 602 | feito (main) |
| 606 | Restaurar uma cópia de segurança | AFK | sim | nada | feito (main) |
| 603b | Anexos na tela (Curso e Avaliação) | AFK | sim | 603a | feito (main) |
| 604a | IA grava: ferramentas, cópia antes, Entrega, Feedback, Curso, Avaliação | AFK | sim | 601b, 602 | feito (main) |
| 604b | IA grava: Resultado, Competência, PDI; lê anexos | AFK | sim | 604a, 603a | feito (main) |
| 605 | Atualizar o sistema real | HITL | sim | 601 a 604, 606 | substituído pelo 703 |

## Brief pendente
- Preparar 1:1 ou Avaliação (ideia 6 do Produto, aprovada em 2026-12-14): Marco 8 em construção.
- Histórico de PDIs antigos (o Brief diz "antigos no histórico"). Fora do M6, por decisão do PM; o usuário pode puxar para dentro.

## Sobras técnicas
- (polimento) 18 avisos `noDescendingSpecificity` do Biome no bloco Polimento de `src/web/styles.css` (nenhum anula um item; conferido pelo Tester).
- (polimento) `docs/design/SYSTEM.md`: linha 82 ainda diz "Feedback citado: itálico serifado" (o item 12 tirou o itálico); seções 4, 5, 9 e 13 ainda dão "REGISTROS" e "CURTO PRAZO" como exemplo.
- (polimento) Se os rótulos "Registros" e "Crescimento" do menu parecerem fracos em 12 px, subir para `--fs-13` (sugestão do Designer).
- (polimento) Sugestões 2 a 9 de `docs/design/polimento.md`, não aprovadas em 2026-12-16 (selos de Elogio e Ponto de melhoria, erro logo abaixo do campo, menu no celular, entre outras).
- (705) Um "De quem?" muito longo e sem espaços cria rolagem lateral no celular (já era assim).
- (702) A frase de aviso ao restaurar um Resultado existe em duas cópias (tela e servidor).
- Ver "Ideias futuras" (itens marcados M5, 401, 403/404, M2): achados não bloqueantes dos Reviewers e Testers.
- (601a) A trava do Tab da gaveta não cobre select nem tabindex (a gaveta não tem nenhum hoje).
- (602) Ordem das Avaliações repetida em 3 lugares; aviso de ciclo repetido não trata acentos compostos.
- (M6) Com a máquina carregada, testes estouram 5 s e o commit só passa na 2ª vez.
- (601b) 203-r2 (D-02) falhou uma vez na rodada conjunta e passou isolado.
- (601b) `asObject` repetido em vários arquivos.
- (603a) Conferir o formato do nome guardado antes de abrir; CSP do "Abrir" sem `frame-ancestors` (Arquiteto); tirar do nome do arquivo os caracteres que invertem o texto.
- (604a) Relógio voltando atrasa a cópia da IA; motivo da cópia que falhou não vai para o log.
- (606) Sem banco, se a troca falhar, a mensagem cita uma pasta que não é cópia restaurável.
- (603b) Se o item salva, o arquivo falha e a gaveta é fechada, a lista não recarrega (risco de registrar duas vezes); a recusa do arquivo não avisa que o item já foi salvo.
- (603b) Arquivo pouco acima de 20 MB mostra "tem 20 MB. O limite é 20 MB."; "Abrir" da gaveta não avisa o leitor de tela que abre em nova aba.

- (604b) Comentário repetido em `src/mcp/writes.ts:159`.
- (M6) A Lixeira vazia ainda diz "uma Entrega ou uma Ação do PDI"; hoje todo tipo vai para lá (ideia 2 do Produto).
- (603b) Tester propõe juntar testes de tela repetidos (teclado, 390 px, 21 MB, "Abrir").
- (801) Quando a busca do período falha, o botão novo fica marcado, mas a frase e a lista ainda são do período anterior.
- (801) Na lista de Entregas, a coluna do dia muda de largura e desalinha os títulos (largura fixa e algarismos de mesma largura).
- (801) A tela Preparar 1:1 não busca de novo ao voltar o foco para a janela, ao contrário do Painel.
- (802) Em 360 px, o link "Abrir Cursos →" quebra em duas linhas; pelo teclado, ao abrir Cursos, o foco vai para o início da página e não para o título.
- (802) Comentário errado em `src/testing/old-database.ts:127` (done_on não é preenchido ao abrir).
- (802) Limite conhecido: quem voltar ao programa antigo e desmarcar e marcar uma Ação lá fica com a data antiga da Ação feita.
- (M8, Produto) A frase do período diz "desde a Avaliação Avaliação 2026-S1" quando o nome do ciclo já começa com "Avaliação".
- (M8, Produto) O Painel conta 2 Cursos concluídos e o mês a mês soma 1 (Curso concluído sem data; ideia 1 resolve).
- (M8, ensaio) Atualização a partir do Marco 5 ou 6 e a IA depois da atualização não foram ensaiadas.
- (803) Se o navegador recusar a cópia duas vezes, a 2ª vez não leva o foco ao campo nem seleciona o texto (teste D-01 com test.fail).
- (803) No texto copiado, pôr uma linha em branco antes de cada grupo, para ler melhor num e-mail (spec e teste do prepareText juntos).
- (M8) Suíte de tela passa de 4 min: juntar testes repetidos do 502 e do 603b e apagar 802-fullstack-prepare-groups (proposta do Tester, ~15 testes).
- (802) Os testes com cópia no migration-0012 e no restore-v11.802 passam de 5 s com a máquina carregada (1 em 7), como o 606: dar mais tempo só a eles.

## Marco 5 · Acabamento: cartões, menus e tema escuro (spec `docs/specs/M5.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 502 | Menu de 3 pontinhos em Entregas, Feedbacks, Resultados e Cursos | AFK | não | nada | feito (main) |
| 501 | Seta fixa e bonita, pontinhos à esquerda, animação fluida | AFK | não | Designer | feito (main) |
| 503 | Tema claro e escuro | AFK | não | 501 | feito (main) |
| 504 | Atualizar o sistema real (inclui 401 a 404 e 501 a 503; substitui o 405) | HITL | sim | 501–503 | feito (uso real confirmado) |

## Marco 4 · Painel completo e IA que enxerga tudo (spec `docs/specs/M4.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 403 | Painel: resumo mês a mês e Feedbacks recentes | AFK | não | nada | feito (main 9d164c6) |
| 404 | A IA lê Feedbacks, Cursos, Resultados e o PDI (só leitura) | AFK | não | nada | feito (main 48e072f) |
| 405 | Atualizar o sistema real (inclui 401, 402, 403, 404) | HITL | sim | 403, 404 | substituído pelo 504 |

## Ajustes do Marco 3 · PDI mais limpo (spec `docs/specs/M3-ajustes.md`) · FEITO (falta atualizar o sistema real)
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 401 | Ação recolhível e menu de 3 pontinhos no Objetivo e na Ação | AFK | não | nada | feito (main) |
| 402 | Tirar o campo "Objetivo" do formulário de Ação | AFK | não | nada | feito (main) |

## Marco 3 · Ajustes de uso e PDI com vários Objetivos (spec `docs/specs/M3.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 301 | Ajustes rápidos: Painel automático, "Situação" sem marrom, botão "Novo registro" | AFK | não | nada | feito (main 82031e4) |
| 302 | PDI com vários Objetivos por prazo, Ações ligadas a um Objetivo | AFK | sim | 301 | feito (main 142aada) |
| 303 | Atualizar o sistema no computador do usuário | HITL | sim | 301, 302 | feito (uso real confirmado) |

## Marco 2 · Feedbacks, Resultados e Cursos (spec `docs/specs/M2.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 201 | Feedbacks completos, contador e script de ensaio Docker (cria a base comum) | AFK | sim | nada | feito (main) |
| 202 | Cursos completos, contador "Cursos concluídos" e 2 acertos do M1 | AFK | sim | 201 (integrado) | feito (main) |
| 203 | Resultados ligados a Entregas | AFK | sim | 201 (integrado) | feito (main) |
| 204 | Atualizar o sistema no computador do usuário | HITL | sim | 201, 202, 203 | feito (uso real confirmado) |

## Marco 1 · PDI com atividades e Entregas editáveis (spec `docs/specs/M1.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 101 | Editar e apagar Entrega, com a Lixeira | AFK | sim | nada | feito (main f315958) |
| 102 | Tela PDI: 3 blocos, objetivo e Ações | AFK | sim | nada | feito (main 71006ab) |
| 103 | PDI no Painel: barra Curto/Médio/Longo e o que fazer | AFK | não | 102 | feito (main e64e2c1) |
| 104 | Atualizar o sistema no computador do usuário | HITL | sim | 101, 102, 103 | feito (uso real confirmado) |

## Ideias futuras
- (M5) D-02: quando a API falha ao salvar uma edição, o foco da gaveta cai no body (já existia antes; Tester marcou fixme em `502-tester`). D-03: com o armazenamento do navegador bloqueado, a escolha de tema não vale nem na visita atual (baixa).
- (M5) Reviewer 503: se outra aba trocar o tema, o botão mostra o nome antigo até recarregar; faltam testes de valor inválido/armazenamento com erro; cores da barra do celular copiadas à mão em `theme.js`. Reviewer 501: valores 120ms, 60ms, -4px e -3px fixos; teste do Tab depois de fechar; teste de reduzir movimento sem checar duração 0. Reviewer 502: classe `.pdi-menu` reaproveitada nas listas (nome neutro evita que mudanças no PDI afetem as listas).
- (M5) Objetivo ainda não recolhe; "Abrir/Recolher todos" continua no backlog. Home/End não movem o foco nos menus de 3 pontinhos.
- Sobras do 403/404 (não bloqueiam): "· mês atual" só no CSS (leitor de tela pode não ler); mês atual usa o relógio do navegador; Resultado com mais de ~29.800 caracteres faz a lista da IA voltar com 0 itens; o corte de 100 itens agora vale também para Entregas na IA (decisão do Arquiteto, aceita pelo PM; a IA recebe aviso e sugestão de filtrar por ano); testes de seletor sem `exact` (revisões 403 e 404).
- Sobras do 401 (não bloqueiam): se a exclusão falhar, o foco do teclado se perde (já existia; `test.fail` em `tests/e2e/401-tester.e2e.ts`); o script de ensaio Docker ainda cria Ações no formato antigo e precisa ser ajustado antes do próximo ticket de risco; teste 103 critério 4 é instável; 5 sugestões em `docs/reviews/401.md`.
- Sobras do M3 (não bloqueiam): "Abrir/Recolher todos" do protótipo, não construído; rodar o reparo de Ações sem Objetivo só quando o banco está na versão 6 (sugestão do Reviewer); mensagem da API para Objetivo vazio é "Escreva o Objetivo: ele não pode ficar vazio." e a da tela "Escreva o Objetivo." (aceito); testes com mais de um PDI (`pdi_id` diferente de 1) não foram feitos; `docs/design/SYSTEM.md` tem 303 linhas.
- Sobras do M2 (não bloqueiam): limite de tempo de 2 s só na contagem de Resultados ao apagar Entrega (`src/web/api.ts:23`; sem ele, se o servidor travar, o teclado fica preso até apertar Esc); D-02 do Tester (trocar de tela durante a espera mostra a confirmação na outra tela; teste `test.fail` em `tests/e2e/203-r2-tester.e2e.ts`).
- Pequenas melhorias do M1: centralizar formatação de data/prazo e recarregar lista com foco se o checklist falhar.
- Marco 2, aprovado pelo usuário na retro do M1: o primeiro ticket de risco inclui um script de ensaio Docker guardado no projeto (caminho do Docker, porta, pasta de cópias e limpeza prontos; só nomes temporários `m2-ensaio*`).
- Histórico de PDIs antigos.
- Backup a cada 24 h.
- Ideias do Produto depois do M6: `docs/produto/M6.md`.
- Referência antiga: `docs/specs/proposta-tickets-M0-M2.md`.
