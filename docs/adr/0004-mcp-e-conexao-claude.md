# 0004 · MCP: servidor stdio dentro do mesmo container, chamado por `docker exec`, com o mesmo módulo de regras da tela
Estado: aceita · Reversível: sim

Contexto:
- A IA é "Claude code e claude desktop". Ela lê tudo, cria, edita e apaga; apagar vai para a Lixeira (ADR 0002).
- Sem nada publicado na internet. Claude Code 2.1.337 e Claude Desktop (instalado pela Microsoft Store) já estão no computador (verificado em 2026-12-09).
- O Claude Desktop liga servidores locais por um comando no `claude_desktop_config.json` (stdio). Os conectores remotos dele precisam de um endereço público, o que está fora do escopo. O Claude Code aceita stdio e HTTP.

Opções consideradas:
1. Servidor MCP stdio, chamado por `docker exec -i portfolio-carreira node src/mcp/main.ts`. Funciona igual nos dois clientes e não precisa de porta nova nem de programa no Windows além do Docker.
2. MCP por HTTP em `localhost` para o Claude Code e uma ponte (`npx mcp-remote`) para o Claude Desktop. São dois caminhos para manter e dependem do Node no Windows do usuário.
3. MCP como cliente da API HTTP da tela. Uma só porta de entrada nos dados, mas cada ferramenta da IA vira um pedido HTTP a mais.

Decisão e motivo:
- Opção 1. É um caminho só para os dois clientes, sem porta nova e sem nada publicado.
- **Módulo profundo `src/core`** (interface pequena: `openPortfolio({ dataDir })`), com validação, regras, Lixeira, contagens do Painel e acesso ao banco. Ele tem **dois adaptadores**: `src/server` (HTTP para a tela) e `src/mcp` (ferramentas para a IA). Dois adaptadores fazem dele uma costura real: a regra de "título obrigatório" ou de "apagar vai para a Lixeira" existe uma vez só.
- O processo MCP abre o mesmo `/data/portfolio.db` (modo WAL). Ele só existe enquanto o Claude está conectado.
- **Poucas ferramentas genéricas**, para não lotar o contexto da IA. Nomes em inglês, descrições e mensagens em português:
  - M0: `list_items` (só `kind: "delivery"`).
  - M2: `list_items`, `get_item`, `search_items` (texto, período, Competência), `get_dashboard`, `get_period_summary` (tudo de um período, para preparar 1:1 e Avaliação), `create_item`, `update_item`, `delete_item` (vai para a Lixeira; marcada como `destructiveHint`), `list_trash`, `restore_item`.
  - `kind` ∈ `delivery | outcome | feedback | course | competency | appraisal | pdi_action | pdi`, com os mesmos esquemas zod da tela.
- **Claude Code:** escopo de usuário, nunca de projeto:
  `claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts`
  Não versionar `.mcp.json` no projeto: os agentes do time trabalham nesta pasta e não podem tocar nos dados reais do usuário.
- **Claude Desktop:** em Configurações › Desenvolvedor › Editar configuração (caminho da documentação do MCP; como a versão é da Microsoft Store, o arquivo fica numa pasta própria do pacote, e é esse menu que abre o arquivo certo), acrescentar:
  ```json
  { "mcpServers": { "portfolio": {
      "command": "C:\\Users\\<usuário>\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker.exe",
      "args": ["exec", "-i", "portfolio-carreira", "node", "src/mcp/main.ts"] } } }
  ```
  O `docker.exe` fica em `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` (corrigido em 2026-12-09; instalação por usuário). No JSON vai o caminho por extenso, porque o arquivo não expande `%LOCALAPPDATA%`. O caminho completo evita depender do PATH do Claude Desktop. Reiniciar o Claude Desktop depois.

Consequências:
- O container precisa estar ligado para a IA funcionar (`restart: unless-stopped` e Docker Desktop aberto). Se estiver desligado, o Claude mostra erro de conexão; o README diz como subir.
- A tela não vê na hora o que a IA mudou: ela busca os dados de novo quando a janela volta ao foco. Sem WebSocket.
- Verificado no M0: caminho do `docker.exe` e Claude Code conectado pelo `docker exec`. NÃO VERIFICADO: o menu exato do Claude Desktop nesta versão e a conexão real dele (ticket HITL do M2).
