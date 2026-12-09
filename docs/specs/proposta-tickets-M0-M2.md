# Proposta de tickets M0 a M2 e pré-requisitos do usuário

> Sugestão do Arquiteto (2026-12-09). O PM decide a ordem, o recorte e a prioridade. AFK = o time faz sozinho. HITL = precisa do usuário.

## 1. O que o usuário precisa instalar ou ativar

Verificado neste computador em 2026-12-09: Windows 11 Home (build 26300), 16 GB de RAM, virtualização ligada no processador, hipervisor do Windows ativo, WSL 2.6.3 (versão padrão 2, sem distribuição Linux; não é preciso instalar uma), Node 24.14, Git 2.53, Claude Code 2.1.337 e Claude Desktop (Microsoft Store) já instalados.

| # | Programa ou ajuste | Versão mínima | Administrador? | Reinicia? | Custo e licença |
|---|---|---|---|---|---|
| 1 | **Docker Desktop para Windows**, motor WSL 2 (padrão do instalador) | A atual. A documentação pede WSL 2.1.5 ou mais nova (aqui é a 2.6.3) e cita a versão 4.97 | A instalação por usuário não pede, segundo a documentação. A instalação "para todos os usuários" pede | Pode pedir para sair da conta ou reiniciar. O WSL já existe, então é provável que não precise. NÃO VERIFICADO | Grátis para uso pessoal e para empresas com menos de 250 pessoas **e** menos de US$ 10 milhões de receita. Empresa maior exige assinatura paga |
| 2 | Abrir o Docker Desktop uma vez e aceitar os termos | — | Não | Não | — |
| 3 | (Opcional) No Docker Desktop, ligar "iniciar ao entrar no Windows" | — | Não | Não | Usa memória em segundo plano (estimativa de 1 a 2 GB; NÃO VERIFICADO) |
| 4 | Claude Code: 1 comando (`claude mcp add ...`, no README) | Já instalado | Não | Não | Plano Claude que o usuário já tem |
| 5 | Claude Desktop: colar um trecho na configuração (Configurações › Desenvolvedor › Editar configuração) e reabrir | Já instalado | Não | Não | Idem |

**Nada mais.** O usuário não precisa de Node, Python nem distribuição Linux, nem de conta no Docker (NÃO VERIFICADO se o instalador pede login; a documentação não exige).

Atenção para o roteiro:
- A documentação do Docker lista "Enterprise, Pro ou Education 23H2" para o motor WSL 2 e diz que as edições Home rodam containers Linux. O nosso caso é container Linux, então a Home deve funcionar. Só a instalação confirma.
- O Docker Desktop não abre sozinho depois de instalado.
- Os passos 4 e 5 vêm depois que o M0 estiver construído e o container estiver no ar.

## 2. Tickets

### M0 · Tracer bullet (spec `M0-tracer.md`)
| Ticket | Fatia | Rótulo | Depende de | Costura de teste |
|---|---|---|---|---|
| 001 | Fundação + registrar e listar Entrega + contador no Painel (tela, HTTP, core, Docker files, README, gancho, seed) | AFK | — | Tela (e2e) + HTTP |
| 002 | IA lista as Entregas (`list_items` via MCP stdio) + instrução de conexão do Claude Code no README | AFK | 001 | MCP |
| 003 | Backup na partida e antes de migrações, 30 cópias | AFK | 001 | Core |
| 004 | Usuário instala o Docker, sobe com 1 comando, registra, reinicia, confere e pergunta ao Claude Code | HITL | 001, 002, 003 e Docker instalado | Roteiro manual |

### M1 · Todas as seções e Painel completo
| Ticket | Fatia | Rótulo | Depende de | Costura |
|---|---|---|---|---|
| 101 | Entrega completa: campos opcionais, editar, gaveta com relógio | AFK | M0 | Tela |
| 102 | Lixeira: apagar (marca), tela Lixeira, restaurar, limpeza automática depois de 30 dias (valendo para todos os tipos) | AFK | 101 | Core |
| 103 | Competências: cadastro, níveis 1 a 5, etiquetas da Entrega criam Competência técnica, tela de Evidências | AFK | 101 | Core |
| 104 | Resultados ligados a uma ou mais Entregas | AFK | 101 | Core |
| 105 | Feedbacks (Elogio ou Ponto de melhoria, competências citadas) + "Feedbacks recentes" no Painel | AFK | 103 | Tela |
| 106 | Anexos: enviar, guardar no volume, baixar, checar tipo e tamanho; backup passa a levar os anexos | AFK | 102 | HTTP |
| 107 | Cursos com Certificado + contador "Cursos concluídos" | AFK | 103, 106 | Tela |
| 108 | Avaliações com documento oficial anexo | AFK | 106 | HTTP |
| 109 | PDI: plano ativo + histórico, 3 blocos, Ações com prazo, situação e Competência | AFK | 103 | Core |
| 110 | Painel completo: 4 contadores por ano, barra do PDI com Curto/Médio/Longo, resumo mensal com seletor de ano e detalhe do mês, checklist das Ações | AFK | 104, 105, 107, 109 | Tela + Core (contagens) |
| 111 | Backup a cada 24 h + comando de restore com backup prévio | AFK | 106 | Core |
| 112 | Ensaio de restauração com o usuário (apagar uma cópia de teste e restaurar) | HITL | 111 | Roteiro manual |

### M2 · IA via MCP completa
| Ticket | Fatia | Rótulo | Depende de | Costura |
|---|---|---|---|---|
| 201 | Leitura: `list_items`, `get_item`, `search_items` (texto, período, Competência) para todos os tipos | AFK | M1 | MCP |
| 202 | `get_dashboard` e `get_period_summary` (tudo de um período, para preparar 1:1 e Avaliação) | AFK | 201 | MCP |
| 203 | `create_item` e `update_item` para todos os tipos, com a mesma validação da tela | AFK | 201 | MCP |
| 204 | `delete_item` (vai para a Lixeira), `list_trash`, `restore_item` | AFK | 203 | MCP |
| 205 | Conectar o Claude Desktop e testar o critério 3 do Brief com o usuário, nos dois clientes | HITL | 202, 204 | Roteiro manual |

Observação: com o 205 dá para medir o critério de sucesso 3 ("quais foram minhas principais entregas no trimestre e o que melhorar?").
