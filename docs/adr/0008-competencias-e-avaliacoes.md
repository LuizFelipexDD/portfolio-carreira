# 0008 · Competências numa lista única com ligações por tabela; Avaliação como tipo simples
Estado: aceita · Reversível: não (formato dos dados guardados)

Contexto: M6 (tickets 601 e 602). Brief: ferramentas, linguagens e competências são uma lista só. Nome único sem diferenciar maiúsculas. Ligam a Entrega, Curso, Feedback e Ação do PDI. A Lixeira religa ao restaurar (ADR 0002).

Opções: (1) uma tabela de ligação genérica `(competency_id, owner_kind, owner_id)`, sem chave estrangeira do dono; (2) uma tabela de ligação por dono, todas com o mesmo formato e `ON DELETE CASCADE` dos dois lados; (3) coluna de texto com etiquetas em cada tipo.

Decisão e motivo: opção 2. A limpeza definitiva da Lixeira (purge) apaga as ligações sozinha, sem código; o formato igual deixa um só ajudante genérico no core.
- **Migração 0007 (601):** `competency (id, name, name_key, type CHECK IN ('technical','behavioral'), current_level, target_level CHECK NULL ou 1 a 5, created_at, updated_at, deleted_at)`. `name_key` = nome sem espaços nas pontas, `normalize('NFC')` e `toLocaleLowerCase('pt-BR')`, calculado só no core. Índice único `competency(name_key) WHERE deleted_at IS NULL`. Acento conta ("Comunicação" ≠ "Comunicacao").
- Ligações: `delivery_competency`, `course_competency`, `feedback_competency` (PK do par) e `pdi_action_competency` (PK `pdi_action_id`: no máximo 1 por Ação). Nenhuma coluna nova nas tabelas antigas.
- **Entrada:** Entrega, Curso e Feedback recebem `competencies: string[]` (nomes, até 20, até 80 caracteres cada, repetidos viram um). Nome sem Competência ativa cria uma técnica sem nível, na mesma transação. `competencies` ausente ao editar = mantém as ligações; lista = troca. Ação recebe `competencyId` (número ou null), sem criar Competência nova.
- **Lixeira:** apagar não toca nas ligações; toda leitura filtra `deleted_at IS NULL` nos dois lados. Restaurar religa. Restaurar uma Competência cujo nome já está em uso por outra ativa lança `ConflictError` "Já existe uma Competência com esse nome. Renomeie uma delas antes de restaurar."
- **Evidências:** Entregas (`date`), Cursos (`completed_on` ou a data de criação), Feedbacks (`date`) e Ações (`due_date` ou a data de criação), só ativos, da mais recente para a mais antiga.
- **Migração 0008 (602):** `appraisal (id, cycle, period_start, period_end, grade, strengths, improvements, summary, created_at, updated_at, deleted_at)` na base `records.ts`, com uma linha no `TRASHABLE`. Ordem: `COALESCE(period_end, period_start, substr(created_at,1,10)) DESC, id DESC`. Ciclo repetido é permitido.
- **Numeração:** 601 = 0007, 602 = 0008, 603 = 0009 (`attachment`), 604 sem migração. Integração em ordem de número. Se 602 ficar pronto antes, ele espera o 601 ou troca o próprio arquivo para 0007 antes do merge (ainda não está na main, então pode mudar); o 601 passa a 0008.

Consequências: 6 tabelas novas. `name_key` exige que todo INSERT e UPDATE de Competência passe pelo core. Os testes antigos que esperam `userVersion` 6 passam a comparar com a última versão.
