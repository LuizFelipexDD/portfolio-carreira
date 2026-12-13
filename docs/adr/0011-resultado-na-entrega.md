# 0011 · Resultado vira campo da Entrega; a tabela outcome fica como arquivo
Estado: aceita · Reversível: sim (o banco continua abrindo na imagem do M5 e do M6)

Contexto:
- M7 (ticket 702): o Resultado deixa de ser um registro separado e vira dois campos da Entrega. Os Resultados antigos precisam ir para as Entregas sem perda nem corte.
- O ADR 0007 só permite migração aditiva, e a única escrita de dados que ele prevê é o `INSERT` de linhas iniciais. Mover dados é novo.
- O mesmo movimento acontece em 3 momentos: na atualização, ao restaurar um Resultado da Lixeira e quando o usuário volta para uma imagem antiga, cria um Resultado e depois retorna.

Opções:
1. Fazer o movimento dentro do `0011.sql` e apagar `outcome`. Isso viola o ADR 0007, porque some a volta para a imagem antiga, e a Lixeira e a volta pedem uma 2ª implementação.
2. O `0011.sql` só acrescenta colunas, e uma função do core faz o movimento, marcando cada Resultado com `merged_at`.

Decisão e motivo: opção 2. Uma única regra serve aos 3 momentos, e repetir não duplica.
- **Migração `0011-delivery-result.sql`:** `delivery.result`, `delivery.result_metric` e `outcome.merged_at`, todos `TEXT` que aceitam NULL. Sem `DROP`, `DELETE` ou `RENAME`.
- **`mergeOutcomes(db, now, ids?)`** (`src/core/outcome-merge.ts`), numa transação `IMMEDIATE`. Pega os Resultados com `merged_at IS NULL`, junta-os às Entregas pelas regras da spec M7 e marca `merged_at` na mesma transação. Nunca usa `DELETE` nem corta texto.
- **Quem chama:**
  - `openPortfolioForServer`, logo depois de `migrate`, para os Resultados ativos. A cópia antes vale também quando não há migração pendente mas existe um Resultado ativo sem `merged_at`.
  - O restaurar da Lixeira para `outcome`, na tela e na IA, para aquele item.
  - Se a fusão falhar, o servidor sai sem mudar nada, como numa migração que falha.
- **Leitura:** nenhuma tela nem a IA lê `outcome`. Só a Lixeira lista `outcome` com `deleted_at` preenchido e `merged_at IS NULL`, e o purge de 30 dias continua igual.

Consequências:
- A tabela `outcome` e a `outcome_delivery` ficam no banco como arquivo. Na imagem do M5/M6, os Resultados antigos ainda aparecem e a Entrega criada de um Resultado sem Entrega aparece em dobro. Os dois somem ao voltar ao M7.
- O ADR 0007 continua valendo. Isto acrescenta uma exceção registrada: um movimento de dados feito pelo core, idempotente e com cópia antes.
