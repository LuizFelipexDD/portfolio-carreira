# 602 · Avaliações
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: Designer e Arquiteto do M6 · Risco: sim (migração)

## Resultado para o usuário
Uma tela "Avaliações" para registrar cada ciclo de avaliação formal (ex.: "Avaliação 2026-S1"): período, nota ou conceito final, pontos fortes, pontos a melhorar e resumo. Aparece também no Painel e vai para a Lixeira ao apagar. O anexo vem no 603.

## Critérios de aceite (Dado/Quando/Então)
1. Dado a tela vazia, quando registra "Avaliação 2026-S1" com período, conceito e textos, então aparece na lista (mais recente primeiro) e persiste. Só o ciclo é obrigatório.
2. Dado uma Avaliação, quando edita qualquer campo, então a mudança persiste. Dois ciclos com o mesmo nome são permitidos, com aviso.
3. Dado apagar, então vai para a Lixeira (30 dias) e restaurar a traz de volta, no menu de 3 pontinhos como as outras listas.
4. Dado o Painel, então mostra a última Avaliação (ciclo e conceito) num cartão; sem Avaliação, o cartão convida a registrar.
5. Dado o "Novo registro", então Avaliação é mais um tipo na gaveta, igual aos outros.
6. Dados antigos continuam iguais depois da migração.
7. Textos em português e termos do glossário.

## Riscos e cuidados
(Arquiteto: regra técnica — migração aditiva 0008, cópia antes, sem DROP.)

## Cuidados de tela
Os de `docs/TEAM.md` + `docs/design/M6-*.md`. Tema escuro, foco, menu de 3 pontinhos.

## O que ler
docs/TEAM.md, este ticket, docs/design/M6-*.md, docs/ARCHITECTURE.md, docs/GLOSSARY.md.

## Onde testar (costuras)
Core, API HTTP, tela (lista, gaveta, Painel, Lixeira).

## Fora de escopo
Anexo (603); gráficos de notas; IA gravar (604).
