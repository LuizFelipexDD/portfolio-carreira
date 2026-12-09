# 0002 · Banco: SQLite num arquivo, SQL puro com migrações numeradas e Lixeira por marcação
Estado: aceita · Reversível: sim (os dados podem ser exportados do SQLite)

Contexto:
- 1 usuário, poucos milhares de registros em anos de uso. Dados só no computador do usuário.
- Dois programas leem e gravam os mesmos dados: o servidor da tela e o servidor MCP (ADR 0004).
- Itens apagados (pela tela ou pela IA) vão para a Lixeira e podem ser restaurados por 30 dias (decisão do PM em `docs/PROJECT.md`).

Opções consideradas:
1. SQLite (arquivo único) com `better-sqlite3`. Maduro, sem servidor de banco, backup = copiar um arquivo.
2. SQLite embutido no Node (`node:sqlite`). Zero dependências, mas ainda é experimental no Node 24 (mostra aviso; testado em 2026-12-09).
3. PostgreSQL num segundo container. Robusto, mas é um serviço a mais para subir, atualizar e copiar, sem ganho para 1 usuário.
4. Arquivos JSON. Simples no começo, mas a gravação simultânea da tela e da IA corrompe dados.

Decisão e motivo:
- Opção 1. É o banco mais simples que aguenta dois programas gravando ao mesmo tempo, e o backup é um arquivo.
- Modo WAL e `busy_timeout = 5000`, para a tela e a IA gravarem sem conflito. Chaves estrangeiras ligadas (`foreign_keys = ON`).
- Sem ORM. Migrações em arquivos `src/core/migrations/NNNN-slug.sql`, aplicadas em ordem na partida. A versão fica em `PRAGMA user_version`. Antes de aplicar qualquer migração, o sistema faz um backup (ADR 0003).
- Identificadores inteiros (`INTEGER PRIMARY KEY`): fáceis de citar numa conversa com a IA ("Entrega 12").
- Datas do usuário em texto `AAAA-MM-DD`. Momentos do sistema (`created_at`, `updated_at`, `deleted_at`) em ISO 8601 UTC.
- **Lixeira:** apagar só preenche `deleted_at`. Toda consulta normal ignora itens com `deleted_at`. Restaurar limpa o campo. Na partida e a cada 24 h, o sistema remove de vez o que tem `deleted_at` com mais de 30 dias, junto com os anexos desses itens. O prazo fica numa constante (`TRASH_RETENTION_DAYS = 30`) para o usuário poder mudar.
- Ligações (Resultado↔Entrega, Etiqueta↔Competência, Ação do PDI↔Competência) em tabelas de ligação. Apagar um item não apaga as ligações; elas somem só na remoção definitiva.

Consequências:
- Só o módulo `src/core` toca no banco (ADR 0004). Se um dia trocarmos `better-sqlite3` por `node:sqlite`, muda um arquivo.
- `better-sqlite3` é um módulo nativo: no Windows do time ele baixa um binário pronto na instalação. Se não houver binário pronto, a alternativa é `node:sqlite`, sem instalar compiladores (NÃO VERIFICADO no Windows; no container Linux há binário pronto).
- O arquivo do banco não pode ficar numa pasta do Windows compartilhada com o container (ADR 0003).
