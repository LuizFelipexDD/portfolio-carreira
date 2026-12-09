# Roteiro do primeiro uso (ticket 004)

Leva uns 10 minutos. Você vai: ligar o sistema, registrar uma Entrega, desligar e ligar de novo, e perguntar à IA quais são suas Entregas.

Antes de começar: se houver na tela uma janela do Docker perguntando sobre a pasta `.tmp\fullstack-004\backups`, clique **No**. Ela sobrou do ensaio do time e essa pasta já foi apagada.

## Passo 1 · Abrir o terminal na pasta do projeto
1. Confira que o Docker Desktop está aberto. A baleia na barra perto do relógio deve estar parada; ele já abre sozinho com o Windows.
2. Aperte a tecla Windows, digite `PowerShell` e aperte Enter.
3. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
   Você deve ver `PS C:\PortifolioCarreira>`.

## Passo 2 · Ligar o sistema
1. Copie, cole e aperte Enter:
   ```
   docker compose up -d --build
   ```
2. Vão aparecer várias linhas por cerca de 30 segundos. É normal.
3. **Janela do Docker:** na primeira vez, o Docker pergunta "Docker wants to access to C:\PortifolioCarreira\backups. Do you want to share it?". Clique **Yes**. Se o terminal parecer parado, essa janela deve estar aberta, talvez atrás de outra.
4. Terminou quando o prompt `PS C:\PortifolioCarreira>` voltar sem a palavra `ERROR`.

## Passo 3 · Abrir o Painel e registrar uma Entrega
1. No navegador, abra **http://localhost:3210**. Você vê o Painel.
2. Clique em **+ Registrar**, escreva um título de uma entrega real sua, escolha a data e salve.
3. A Entrega aparece na lista e o contador de Entregas sobe para 1.

## Passo 4 · Desligar e ligar de novo
1. No terminal:
   ```
   docker compose down
   ```
2. Depois:
   ```
   docker compose up -d
   ```
3. Recarregue http://localhost:3210. A sua Entrega continua lá.
4. Abra no Explorador a pasta `C:\PortifolioCarreira\backups`. Deve haver 2 pastas com data e hora de Brasília no nome, uma para cada vez que o sistema ligou.

## Passo 5 · Conectar o Claude Code e perguntar
Este passo muda a configuração do seu Claude Code: ele passa a enxergar o sistema. A IA só lê; não cria, não muda e não apaga nada.
1. Com o sistema ligado, no terminal:
   ```
   claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts
   ```
2. Abra uma conversa **nova** do Claude Code e pergunte: **quais são minhas entregas?**
3. Ele deve responder com a data e o título da Entrega que você registrou.

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` ou `daemon is running` | O Docker Desktop está fechado ou abrindo. Abra, espere aparecer "Engine running" e repita o comando |
| `ports are not available` ou `port is already allocated` | Outro programa usa a porta. Crie o arquivo `C:\PortifolioCarreira\.env` com a linha `APP_PORT=3211`, rode `docker compose up -d` e abra http://localhost:3211 |
| Navegador mostra "Pedido recusado: origem desconhecida." | Use exatamente http://localhost:3210 |
| Navegador diz "Não é possível acessar esse site" | Veja se o sistema está ligado com `docker compose ps` (deve mostrar `Up`); se não, rode o passo 2 |
| O Claude diz que não acha a ferramenta `portfolio` | Confira que o sistema está ligado e abra uma conversa nova do Claude Code |

## Ao terminar, me responda (sim ou não)
1. Você viu o Painel e registrou a Entrega?
2. Depois de desligar e ligar, a Entrega continuou lá e havia 2 pastas em `backups`?
3. O Claude respondeu com a sua Entrega?

Se algo falhar, mande o que apareceu na tela (pode ser uma foto ou o texto copiado).
