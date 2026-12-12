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
Regra técnica (Arquiteto, ADR 0008). Estimativa: ~5 h, **passa de 3 h**. Sugestão de divisão: 601a (migração, core, API e tela Competências com evidências) e 601b (etiquetas nas gavetas de Entrega, Curso e Feedback, mais a Competência na Ação e no cartão).
- **Migração `0007-competency.sql`, só aditiva:** `competency` e as 4 tabelas de ligação (`delivery_competency`, `course_competency`, `feedback_competency`, `pdi_action_competency`), com `ON DELETE CASCADE` dos dois lados e índices. Nenhum `ALTER`, `DROP` ou `RENAME` nas tabelas antigas. A cópia antes de migrar já é feita pelo servidor (`openPortfolioForServer`): não mexa nisso.
- **`name_key` só no core** (sem espaços nas pontas, NFC, `toLocaleLowerCase('pt-BR')`), com índice único entre as ativas. A colisão vira `ValidationError` em `fields.name`: "Já existe uma Competência com esse nome." Nunca o erro cru do SQLite.
- **Etiquetas:** `competencies: string[]` no core de Entrega, Curso e Feedback (até 20 nomes, até 80 caracteres). O item, as Competências novas (técnicas, sem nível) e as ligações gravam numa só transação: se uma falhar, nada fica. Ausente ao editar = mantém; lista = troca. Um ajudante genérico (`competencyLinks(table, ownerColumn)`) serve os 3 tipos, sem SQL repetido.
- **Ação:** `competencyId` (número ou null). Id inexistente ou na Lixeira é erro de validação. No máximo 1 por Ação.
- **Lixeira:** `competency` entra no `TRASHABLE` (título `name`). Apagar não toca nas ligações; toda leitura filtra `deleted_at IS NULL` nos dois lados. Restaurar com nome já usado lança `ConflictError` (409).
- Os testes de migração antigos que esperam `userVersion` 6 passam a comparar com a última versão (calculada pelos arquivos), para não quebrar a cada migração.
- Dados de teste só em memória ou `.tmp/`. Nunca o container, o volume ou `backups/` reais.
- **Paralelo com o 602:** arquivos em comum são `src/core/index.ts`, `src/core/trash.ts` (1 linha cada), `src/server/app.ts` (rotas), o menu, a lista do "Novo registro" e os rótulos da Lixeira. Cada um acrescenta a sua linha no fim da lista. **O 601 integra primeiro (0007).** O 602 faz rebase e roda `npm run check`.

## Como o Tester prova
1. **Migração:** banco da versão 6 com uma linha em cada tabela (Lixeira incluída), migrado pelo servidor → `userVersion` 7, as linhas antigas idênticas e uma cópia antes com `schemaVersion: 6` no manifest.
2. **Nome único:** "Python", "python" e " PYTHON " dão o mesmo id; "Ética" e "ÉTICA" também. Criar duplicada dá 400 com a frase acima.
3. **Transação:** Entrega com `["python","Go"]` cria "Go" técnica sem nível. Entrega com título vazio e `["Rust"]` não grava "Rust" nem ligação (contagem das tabelas igual).
4. Editar sem `competencies` mantém as ligações; com `[]`, limpa.
5. **Lixeira:** apagar a Competência a tira das evidências e das etiquetas da Entrega; restaurar traz tudo igual. O mesmo vale para apagar a Entrega. O purge (+31 dias) zera as ligações do item purgado e mantém as outras.
6. Restaurar uma Competência cujo nome já está em uso → 409 com mensagem em português.
7. Ação com `competencyId` inexistente ou na Lixeira → 400; `null` vale. Níveis 0, 6 e 2.5 → "O nível vai de 1 a 5."

## Cuidados de tela
Os de `docs/TEAM.md` + os do protótipo do Designer (`docs/design/M6-*.md`). Menu de 3 pontinhos, tema escuro, foco e teclado como nas outras listas.

## O que ler
docs/TEAM.md, este ticket, docs/design/M6.md, docs/ARCHITECTURE.md, docs/GLOSSARY.md, docs/adr/0008-competencias-e-avaliacoes.md. Técnicos: `src/core/index.ts`, `records.ts`, `trash.ts`, `db.ts`, `course.ts`, `feedback.ts`, `pdi.ts`, `schemas.ts`, `src/core/migrations/0005-outcome.sql` (modelo de ligação), `src/server/app.ts`, `records.ts`, `pdi.ts`, `src/server/migration-0006.acceptance.test.ts` (modelo de teste de migração) e `src/testing/`.

## Onde testar (costuras)
Core (regras e migração), API HTTP, tela (Competências, gaveta de Entrega/Curso/Feedback, Ação do PDI).

## Fora de escopo
Gráficos de evolução de nível; sugestão de nível pela IA; IA gravar (604).

## Divisão (PM, 2026-12-12; estimativa do Arquiteto passa de 3 h)
- **601a** (migração 0007, core, API, tela Competências): critérios 1, 6, 7, 8 e 9, mais a lista de evidências (por ligação, testada pelo core e pela API, antes das gavetas ligarem).
- **601b** (gavetas e PDI): critérios 2, 3, 4 e 5, e o novo critério 10. Bloqueado por 601a.
10. (novo, 601b) Dado a gaveta de Entrega, quando abre "Quer contar mais?", então há os campos opcionais "O que foi feito", "Valor entregue", "Desafios" e "Como resolvi" (as colunas já existem no banco, sem migração). Salvam, aparecem ao editar e persistem. Entregas antigas continuam iguais. Estes campos são do Brief (PROJECT.md) e nunca foram para a tela.
