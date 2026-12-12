# 0010 · A IA grava por 4 ferramentas genéricas, com cópia própria antes de gravar
Estado: aceita · Reversível: sim (as ferramentas podem sair; os dados gravados ficam) · Completa o ADR 0004

Contexto: M6 (ticket 604). A IA passa a registrar, editar, apagar (Lixeira) e restaurar Entrega, Feedback, Curso, Resultado, Competência, Avaliação, Objetivo e Ação do PDI. É preciso ter uma cópia antes, mas sem gastar as 30 cópias diárias do usuário. Nunca apagar de verdade e nunca mexer em anexo.

Opções: (1) 32 ferramentas, uma por tipo e ação: lotam o contexto da IA; (2) 4 ferramentas genéricas por `kind`, como no ADR 0004 e no `list_items`. Opção 2.

Decisão:
- **Ferramentas:** `create_item {kind, data}`, `update_item {kind, id, data}`, `delete_item {kind, id}` e `restore_item {kind, id}`. `kind` ∈ `delivery | feedback | course | outcome | competency | appraisal | pdi_goal | pdi_action`. Uma tabela `kind → { campos, create, get, update, remove }` em `src/mcp`, como no 404. Não há ferramenta de purge, de anexo nem de cópia.
- **Mesma validação:** o MCP chama os mesmos `create`/`update` do core. Erro de validação vira `isError` com as mensagens por campo, em português. Campo desconhecido em `data` é recusado e a mensagem lista os campos do tipo. Id inexistente ou na Lixeira: "Não achei <tipo> <id> (ou está na Lixeira)."
- **Editar só o que veio:** o core ganha `get(id)` nos tipos que não têm. O MCP lê o item, sobrepõe `data` e chama `update`. Ligações (Entregas do Resultado, Competências) só mudam se vierem em `data`.
- **Dicas:** `delete_item` com `destructiveHint: true`, `update_item` com `destructiveHint: true` e `idempotentHint: true`, e `create_item`/`restore_item` com `destructiveHint: false`. As descrições dizem: "Antes de gravar, diga ao usuário o que vai gravar. Antes de apagar, peça confirmação." O resultado de `delete_item` ensina como desfazer (`restore_item` com o `kind` e o `id`).
- **Cópia antes (só para a IA):** antes de cada gravação, se a cópia mais nova em `BACKUP_DIR/ia/` tiver menos de 60 minutos, segue; senão faz uma (`backupDatabase` com `keep: 10`) em `BACKUP_DIR/ia/AAAA-MM-DD_HHMMSS/`. A limpeza das 30 cópias só olha as pastas do topo com nome de data, então `ia/` nunca empurra uma cópia do usuário para fora. São no máximo 10 cópias da IA, com a hora pela data da pasta.
- **Se a cópia falhar:** nada é gravado. A ferramenta volta com `isError` "Não consegui fazer a cópia de segurança antes de gravar, então não gravei nada. Confira se o sistema está ligado e se a pasta de cópias tem espaço." Sem `BACKUP_DIR` acontece o mesmo.
- **Leitura:** `list_items` ganha `competency` e `appraisal`, e cada linha de texto passa a começar com `#id`, para a IA citar o item.

Consequências: dentro de 1 hora pode haver várias gravações com uma só cópia; a Lixeira cobre o que foi apagado, e a cópia da IA cobre as edições daquela hora. A tela e a IA gravam no mesmo banco (WAL, `busy_timeout` 5000), e o 604 prova isso com dois processos.
