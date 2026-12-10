# Prompt de retrospectiva de fluxo (reutilizável)

> Para enviar ao PM no fim de cada marco, numa conversa nova. Troque `<N>` pelo número do marco. O PM coordena a retro e o Arquiteto levanta os números técnicos, para que o PM não precise abrir código nem o git.

---

@PM Retrospectiva de fluxo do Marco <1>. O objetivo não é avaliar o produto, e sim descobrir **onde o tempo e os tokens foram gastos** e mudar o fluxo para o próximo marco ser mais rápido, sem perder a segurança dos meus dados.

**Regras da retro**
- Só fatos com evidência: horário de commit, horário de arquivo, contagem, painel do OpenBot. O que não der para medir, marque "estimativa" ou "a confirmar".
- Não proponha tirar uma proteção que pegou um problema real neste marco sem mostrar o que a substitui.
- A retro tem que ser barata: uma delegação ao Arquiteto (ao mesmo tempo, se quiser, uma consulta curta ao Reviewer e ao Tester) e o resto com você. Sem rodar build, testes ou Docker.

**Passo 1 · Números (delegue ao Arquiteto; ele devolve em `docs/retro/M<N>-dados.md`, até 50 linhas)**
1. **Linha do tempo:** horário de início do marco (primeira mensagem ou primeiro arquivo do marco) e de fim (integração do último ticket). Para cada ticket, início e fim de cada etapa (FullStack, Reviewer, Tester, retrabalho), tirados do `git log` e da data de alteração de `docs/reviews/` e `docs/specs/tests/`.
2. **Planejamento × construção:** quanto tempo passou antes do primeiro commit de código, e o que foi produzido nesse intervalo (spec, tickets, ADRs, design).
3. **Paralelismo real:** em quantos momentos 2 ou mais agentes trabalharam ao mesmo tempo, e onde o fluxo permitia paralelo mas rodou em fila.
4. **Retrabalho:** ciclos por ticket, a causa de cada ciclo e se a causa estava prevista em "Riscos e cuidados". Achado de revisão ou teste que já tinha aparecido em marco anterior.
5. **Papel × código:** linhas de documento novas contra linhas de código e de teste novas no marco (`git diff --stat` do início ao fim do marco, separando `docs/` de `src/` e `tests/`).
6. **Falhas de coordenação:** agente que encerrou sem relatório, comando travado, Docker parado, delegação recusada pelo app, retorno longo ou em inglês. Quanto tempo cada uma custou.

**Passo 2 · Seus números (você mesmo)**
7. **Tokens:** total do marco pelo painel do OpenBot (por agente, se o app mostrar), tickets entregues e tokens por ticket. Compare com os marcos anteriores; referência do Marco 0: ~3 milhões, 4 tickets, ~750 mil por ticket.
8. **Esperas por mim:** quantas vezes o trabalho parou esperando o usuário, por quê (quebra do marco, porta sem volta, "continuar", pergunta) e quanto tempo ficou parado. Quais dessas paradas eram evitáveis.
9. **Mensagens no canal** no marco e tamanho médio dos retornos.
10. **O que a retro anterior prometeu:** para cada mudança da última retro (`docs/retro/M<N-1>.md`), diga se foi aplicada e se funcionou, com o número que mostra isso.

**Passo 3 · Análise**
11. Os **3 maiores gargalos**, do maior para o menor, cada um com: o número que o prova, a causa raiz (regra de fluxo, instrução de um agente, skill, limite do app ou falha técnica) e o arquivo onde ela está (`docs/TEAM.md`, o `AGENTS.md` de um agente ou a descrição no app).
12. O que **funcionou e deve ficar**, com evidência (ex.: teste que pegou um problema real).

**Passo 4 · Entrega (`docs/retro/M<N>.md`, até 40 linhas, e mensagem para mim com até 20 linhas)**

~~~
Marco N · retro de fluxo
Duração: planejamento Xh · construção Yh · esperando o usuário Zh
Tokens: total · por ticket · comparação com o marco anterior
Retrabalho: ciclos por ticket e causa
Gargalos: 1, 2 e 3, com número e causa raiz
O que fica: até 3 linhas
Mudanças propostas: tabela Mudança | Onde (arquivo) | Efeito esperado (com número) | Risco
Texto exato: para cada mudança em instrução de agente ou em descrição do app, o trecho antigo e o novo, prontos para colar
Já aplicado por mim: o que você mudou em docs/TEAM.md ou nas suas próprias regras
Decisões do usuário: até 3 perguntas de sim ou não
~~~

Fale em português simples. Os detalhes técnicos ficam no arquivo de dados do Arquiteto, não na mensagem para mim.
