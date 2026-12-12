# 604 · A IA registra, edita, apaga e restaura
Marco: 6 · Trilha: completa (IA gravando dados reais) · Rótulo: AFK · Bloqueado por: 601, 602 · Risco: sim

## Resultado para o usuário
No Claude Code ou Claude Desktop, ele diz "registra que hoje entreguei X", "muda a data daquele Feedback", "apaga aquele Curso" ou "marca a Ação Y como feita", e o Claude faz. Apagar manda para a Lixeira e dá para restaurar (pela tela ou pela IA). Antes de gravar, o sistema guarda uma cópia de segurança. A IA também lê Competências e Avaliações.

## Critérios de aceite (Dado/Quando/Então)
1. Dado cada tipo da tela (Entrega, Feedback, Curso, Resultado, Competência, Avaliação, Objetivo e Ação do PDI), quando a IA registra, então o item existe na tela com os mesmos campos e regras (obrigatórios, tamanhos, datas) de quem registra pela tela.
2. Dado um item existente, quando a IA edita campos, então só esses campos mudam e as ligações (Resultado a Entregas, Competências) se mantêm.
3. Dado apagar pela IA, então o item vai para a Lixeira, nunca some de verdade, e a IA pode restaurá-lo. Não existe ferramenta de apagar de verdade.
4. Dado um erro de regra (ex.: data inválida, tipo errado, id que não existe), então a IA recebe mensagem clara em português e nada é gravado.
5. Dado gravações da IA, então existe uma cópia de segurança feita antes e as 30 cópias diárias do usuário continuam preservadas, mesmo se a IA gravar muitas vezes.
6. Dado listar, então a IA vê Competências e Avaliações (com nome e tipo do anexo), além do que já via; a Lixeira continua escondida.
7. Dado a descrição das ferramentas, então ela diz à IA para dizer ao usuário o que vai gravar e pedir confirmação antes de apagar; ferramentas que apagam são marcadas como destrutivas.
8. A IA não sobe anexos, não mexe em cópias de segurança e não altera nada fora do portfólio.
9. O guia de conexão (README) ganha 3 exemplos de pedido de gravação e o aviso de que apagar vai para a Lixeira.

## Riscos e cuidados
Regra técnica (Arquiteto, ADR 0010). Estimativa: ~4 h, **passa de 3 h**. Sugestão: 604a (as 4 ferramentas, a cópia antes, Entrega, Feedback, Curso e Avaliação, e `list_items` com `competency` e `appraisal`) e 604b (Resultado, Competência, Objetivo e Ação do PDI, e o README).
- **4 ferramentas genéricas:** `create_item`, `update_item`, `delete_item` e `restore_item`, com `kind` ∈ `delivery | feedback | course | outcome | competency | appraisal | pdi_goal | pdi_action`. Uma tabela `kind → { campos, create, get, update, remove }` em `src/mcp`, como no 404. **Proibido:** purge, anexo, cópia, restaurar cópia, `kind: pdi`.
- **Mesma validação da tela:** chamar só os `create`/`update`/`remove` do core e o `trash.restore`. `ValidationError` e `ConflictError` voltam como `isError` com as frases do core. Campo desconhecido em `data` → `isError` com a lista de campos do tipo. Id que não é inteiro positivo ou não existe → `isError`, sem gravar.
- **Editar só o que veio:** o core ganha `get(id)` onde falta (base `records.ts`, Resultado, PDI). O MCP lê, sobrepõe `data` e chama `update`. Ligações só mudam se vierem.
- **Dicas e textos:** `delete_item` e `update_item` com `destructiveHint: true`, `create_item` e `restore_item` com `false`. Descrições: "Antes de gravar, diga ao usuário o que vai gravar. Antes de apagar, peça confirmação." Linhas do `list_items` começam com `#id` (os testes do 404 que conferem a linha exata são atualizados).
- **Cópia antes:** antes de **cada** chamada que grava (inclusive apagar e restaurar), `ensureAiBackup()`. Se a pasta mais nova em `BACKUP_DIR/ia/` tiver menos de 60 minutos, segue; senão chama `backupDatabase(db, <BACKUP_DIR>/ia, now, { keep: 10 })`. Mexa só no parâmetro `keep` de `backup.ts` (padrão 30). O relógio é injetável (`now`) para testar.
- **Cópia falhou ou sem `BACKUP_DIR`:** `isError` com a frase do ADR 0010 e **nada gravado**. `main.ts` passa `backupDirFor(process.env.BACKUP_DIR, dataDir)` e continua com `migration: "new-database-only"`.
- **Dois processos:** a tela e a IA gravando juntas. Prove com 2 `openPortfolio` na mesma pasta de `.tmp/` (WAL, `busy_timeout`).
- Testes só com `InMemoryTransport` e pasta em `.tmp/`. Ninguém cria `.mcp.json` nem conecta ao container real; a conexão real fica no 605.
- **Depois de 601 e 602; paralelo com o 603.** Arquivos em comum: `src/mcp/server.ts` (o 603 põe o anexo no Curso e na Avaliação) e `src/core/backup.ts`. Quem integra por último faz o rebase.

## Como o Tester prova
1. `listTools` → `list_items` mais as 4 ferramentas, com as dicas acima, e nenhuma outra. Nenhuma tem `purge`, `attachment` ou `backup` no nome nem no esquema.
2. **Cada um dos 8 tipos:** criar, editar 1 campo (os outros e as ligações iguais), apagar (vai para a Lixeira do core) e restaurar.
3. **Erros:** data inválida, título vazio, `kind` errado, id 999, id na Lixeira e campo `foo` → `isError` em português e contagem do banco igual.
4. **Cópia:** a 1ª gravação cria `ia/<data>/` com `portfolio.db` e manifest; outra gravação 10 min depois não cria; 61 min depois cria. Com 35 cópias do usuário já na pasta, depois de 15 gravações (relógio avançando) continuam as mesmas 30 do topo, e `ia/` tem 10.
5. **Cópia falhando** (pasta de cópias apontando para um arquivo) → `isError` e nada gravado.
6. `list_items` com `competency` e `appraisal` funciona; a Lixeira continua escondida.
7. **Dois processos** gravando 50 vezes cada ao mesmo tempo → 100 itens, sem `SQLITE_BUSY`.

## O que ler
docs/TEAM.md, este ticket, docs/ARCHITECTURE.md (regra 10), docs/adr/0004-mcp-e-conexao-claude.md, docs/adr/0010-ia-grava.md, docs/tickets/404-ai-reads-everything.md. Técnicos: `src/mcp/server.ts`, `src/mcp/main.ts`, `src/mcp/*.test.ts`, `src/core/index.ts`, `records.ts`, `outcome.ts`, `pdi.ts`, `trash.ts`, `backup.ts` e `errors.ts`.

## Onde testar (costuras)
MCP (Vitest + InMemoryTransport): cada tipo cria, edita, apaga e restaura; erros; Lixeira escondida; cópia antes. Conexão real fica no 605.

## Fora de escopo
Anexos pela IA; apagar de verdade; restaurar cópias de segurança; ler PDFs.

## Divisão (PM, 2026-12-12; estimativa do Arquiteto passa de 3 h)
- **604a** (as 4 ferramentas, a cópia antes, Entrega, Feedback, Curso e Avaliação, e `list_items` com `competency` e `appraisal`): critérios 1 e 2 desses tipos, 3, 4, 5, 7 e 8. Inclui os campos da Entrega do 601b (o que foi feito, valor entregue, desafios, como resolvi) e as Competências por etiqueta. Bloqueado por 601b e 602.
- **604b** (Resultado, Competência, Objetivo e Ação do PDI; nome e tipo do anexo na leitura): critérios 1 e 2 dos outros tipos, 6 e 9. Bloqueado por 604a e 603a.
