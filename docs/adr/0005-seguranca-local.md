# 0005 · Segurança local: só 127.0.0.1, sem login, com proteção contra sites maliciosos no navegador
Estado: aceita · Reversível: sim

Contexto:
- Sem login e sem nada publicado (Brief). Só o usuário, no computador dele. Entregas podem ser sigilosas da empresa.
- Um servidor em `localhost` sem login pode ser alcançado por uma página maliciosa aberta no navegador (ataques de "DNS rebinding" e envio de formulário de outro site).

Opções consideradas:
1. Sem nenhuma proteção. Mais simples, mas qualquer site aberto poderia tentar ler ou gravar os dados.
2. Login local com senha. O usuário excluiu login da primeira versão.
3. Porta só em 127.0.0.1, mais três checagens baratas no servidor. Não muda nada para o usuário e fecha os ataques comuns.

Decisão e motivo:
- Opção 3. Protege os dados sem acrescentar nenhum passo para o usuário.
- O Docker publica a porta só em `127.0.0.1` (`127.0.0.1:${APP_PORT}:3000`): nenhuma outra máquina da rede alcança o sistema.
- O servidor recusa pedidos cujo cabeçalho `Host` não seja `localhost:<porta>` ou `127.0.0.1:<porta>`.
- Gravações (POST, PATCH, DELETE) exigem `Origin` igual ao do próprio sistema. Pedidos com JSON exigem `Content-Type: application/json`.
- Sem CORS. Sem fontes, scripts, análises de uso ou qualquer endereço de internet na tela (o design já usa só fontes do sistema).
- Anexos: tipo checado pelo conteúdo (assinatura do arquivo), não só pela extensão. Nome salvo gerado pelo sistema. Download com `Content-Disposition: attachment` e `X-Content-Type-Options: nosniff`.

Consequências:
- Qualquer programa do próprio computador consegue acessar a API, o que é aceitável para uso pessoal.
- Não há segredos no M0. `.env` guarda só configuração (porta, fuso, pasta de backup); `.env.example` fica no git e `.env` não.
- O servidor MCP não abre porta (ADR 0004): só quem consegue rodar `docker exec` no computador chega a ele.
