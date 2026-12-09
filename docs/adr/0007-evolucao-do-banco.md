# 0007 · Evolução do banco: migrações só aditivas, com cópia obrigatória antes
Estado: aceita · Reversível: não (vale para todo dado já guardado)

Contexto:
- O M1 traz a 1ª migração sobre dados reais (0002, PDI). O banco do usuário está na versão 1, com Entregas.
- O ADR 0002 manda fazer backup antes de migrar, mas o código do M0 migra dentro de `openDatabase` e só depois faz a cópia da partida (`src/core/db.ts`, `src/server/app.ts`). Hoje a cópia sairia já com a estrutura nova.
- Ainda não existe restauração (`restore.ts` está fora do M1). Voltar atrás depende de a versão antiga continuar abrindo o banco.

Opções consideradas:
1. Migrações livres (renomear, apagar colunas) com restauração pela cópia. Exige restore pronto e testado.
2. Migrações só aditivas, com cópia obrigatória antes e o sistema recusando banco mais novo que o código.

Decisão e motivo: opção 2. É a mais simples e mantém o código anterior funcionando sobre o banco novo, sem precisar de restore.
- **Só aditivas:** `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE … ADD COLUMN` (com default ou que aceite NULL) e `INSERT` de linhas iniciais. Nada de `DROP`, `RENAME` ou recriar tabela sem um ADR novo.
- **Arquivo imutável:** um `NNNN-slug.sql` que já foi para a main nunca muda. Para corrigir, cria-se outro.
- **Ordem na partida do servidor:** abrir → se a versão for ≥ 1 e houver migração pendente, fazer a cópia (manifest com a versão antiga) → migrar → cópia normal da partida (pulada se já foi feita nesta partida).
- **Se a cópia de antes falhar, não migra:** o servidor registra o erro e sai, sem tocar no banco. A cópia comum da partida continua não bloqueando (ADR 0003).
- **Uma transação `IMMEDIATE` por arquivo**, com `user_version` relido dentro dela. Se falhar, desfaz tudo e o servidor sai.
- **Só o servidor migra um banco com dados.** O MCP e o `backup.ts` abrem sem migrar; se a versão estiver atrás, recusam com uma mensagem em português. Banco novo (versão 0) migra em qualquer processo, porque não há o que perder. O `seed.ts` (só `.data-dev/`) pode migrar.
- **Banco mais novo que o código abre normalmente:** como tudo é aditivo, a imagem anterior continua funcionando. Esse é o caminho de volta enquanto não houver restore.

Consequências:
- Colunas sem uso ficam no banco. Uma limpeza de estrutura precisa de ADR e de restore testado.
- Cada ticket com migração prova, a partir de um banco da versão anterior com dados, que nada se perde (costura: core, pasta em `.tmp/`).
