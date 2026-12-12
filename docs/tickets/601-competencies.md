# 601 · Competências
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: Designer e Arquiteto do M6 · Risco: sim (migração)

## Resultado para o usuário
Uma tela "Competências" com a lista (nome, tipo, nível atual e desejado). Em cada Competência ele vê as evidências: Entregas, Feedbacks e Cursos que a citam. Ao registrar Entrega, Curso ou Feedback ele escolhe as Competências (etiquetas); a Ação do PDI também liga uma Competência (opcional).

## Critérios de aceite (Dado/Quando/Então)
1. Dado a tela Competências vazia, quando o usuário cria "Python" (técnica, atual 3, desejado 4), então ela aparece na lista e persiste ao recarregar. Nome e tipo obrigatórios; níveis opcionais (1 a 5).
2. Dado "Python" existente, quando registra uma Entrega com a etiqueta "python", então a Entrega liga à mesma Competência (sem duplicar) e ela aparece nas evidências.
3. Dado uma etiqueta nova, quando salva, então nasce uma Competência técnica sem nível.
4. Dado Curso (ferramentas) e Feedback (competências citadas), então os dois ligam e aparecem nas evidências, em ordem do mais recente.
5. Dado uma Ação do PDI, quando liga uma Competência, então ela aparece no cartão da Ação e nas evidências; a Ação sem Competência continua válida.
6. Dado editar nome, tipo ou níveis, então tudo se mantém ligado. Apagar vai para a Lixeira; a ligação some da tela e volta ao restaurar.
7. Dado evidência que está na Lixeira, então não aparece nas evidências.
8. Dados antigos (Entregas, Cursos, Feedbacks, Ações sem Competência) continuam iguais depois da migração.
9. Textos em português, com os termos do glossário. Competência com menos de 1 ou mais de 5 de nível dá aviso claro.

## Riscos e cuidados
(Arquiteto: regra técnica — migração só aditiva, cópia antes, numeração 0007, nenhum DROP, teste de migração com dados do M3.)

## Cuidados de tela
Os de `docs/TEAM.md` + os do protótipo do Designer (`docs/design/M6-*.md`). Menu de 3 pontinhos, tema escuro, foco e teclado como nas outras listas.

## O que ler
docs/TEAM.md, este ticket, docs/design/M6-*.md, docs/ARCHITECTURE.md, docs/GLOSSARY.md. Técnicos: o Arquiteto lista.

## Onde testar (costuras)
Core (regras e migração), API HTTP, tela (Competências, gaveta de Entrega/Curso/Feedback, Ação do PDI).

## Fora de escopo
Gráficos de evolução de nível; sugestão de nível pela IA; IA gravar (604).
