# Roteiro de atualização (ticket 104)

Leva uns 5 minutos. Você vai: atualizar o sistema para a versão nova (com o PDI), conferir que uma cópia de segurança foi feita antes da mudança e verificar que suas Entregas continuam lá.

## Passo 1 · Abrir o terminal na pasta do projeto
1. Confira que o Docker Desktop está aberto. A baleia na barra perto do relógio deve estar parada.
2. Aperte a tecla Windows, digite `PowerShell` e aperte Enter.
3. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
   Você deve ver `PS C:\PortifolioCarreira>`.

## Passo 2 · Atualizar e ligar a versão nova
1. Copie, cole e aperte Enter:
   ```
   docker compose up -d --build
   ```
2. Vão aparecer várias linhas por cerca de 30 segundos enquanto a versão nova é montada. É normal.
3. Terminou quando o prompt `PS C:\PortifolioCarreira>` voltar sem a palavra `ERROR`.

## Passo 3 · Conferir a cópia de segurança
1. Abra no Explorador a pasta `C:\PortifolioCarreira\backups`.
2. Abra a pasta mais nova (com a data e hora de agora no nome).
3. Abra o arquivo `manifest.json` (com o Bloco de Notas) e confira se aparece `"schemaVersion": 1`. Isso confirma que a cópia foi feita **antes** da atualização do banco.

## Passo 4 · Conferir suas Entregas e o PDI
1. No navegador, abra ou recarregue **http://localhost:3210**.
2. Confira que todas as suas Entregas antigas continuam na lista e nos contadores do Painel.
3. Confira que o bloco do **PDI** aparece no Painel e que o link **PDI** no menu abre a tela nova.

## Se a versão nova não ligar (caminho de volta)
Se o sistema não abrir depois da atualização, **não tente restaurar a cópia por conta própria**:
- Seus dados continuam intactos dentro do volume do Docker (`portfolio-data`), porque esta atualização só acrescenta tabelas e colunas novas, sem apagar nada.
- A cópia de segurança feita antes da mudança está salva em `C:\PortifolioCarreira\backups`.
- Copie o texto que apareceu no terminal ou tire um print da tela e mande para o PM.

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` ou `daemon is running` | O Docker Desktop está fechado ou abrindo. Abra, espere aparecer "Engine running" e repita o passo 2 |
| `ports are not available` ou `port is already allocated` | Outro programa usa a porta 3210. Confira se `APP_PORT` está no `.env` ou feche o programa que usa a porta e repita o passo 2 |
| Navegador diz "Não é possível acessar esse site" | Veja se o sistema está ligado com `docker compose ps` (deve mostrar `Up`); se não estiver ou mostrar erro, copie a saída e mande para o PM |
| Navegador mostra "Pedido recusado: origem desconhecida." | Use exatamente http://localhost:3210 (ou a porta que você configurou no `.env`) |
| Não apareceu pasta nova com `"schemaVersion": 1` em `backups` | Não siga mexendo: mande para o PM a saída do comando `docker logs portfolio-carreira` |

## Ao terminar, me responda (sim ou não)
1. O comando `docker compose up -d --build` terminou sem `ERROR`?
2. A pasta mais nova em `C:\PortifolioCarreira\backups` tem `"schemaVersion": 1` no `manifest.json`?
3. Em http://localhost:3210, suas Entregas antigas continuam lá e o PDI aparece?

Se algo falhar, mande o que apareceu na tela (pode ser uma foto ou o texto copiado).
