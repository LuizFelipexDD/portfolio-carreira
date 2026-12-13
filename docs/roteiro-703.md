# Roteiro de atualização (ticket 703, Marco 7)

Leva uns 15 minutos. O que chega:
- **Entregas e Resultados juntos:** a tela Resultados sai do menu. Cada Entrega ganha os campos **Resultado** e **Número ou métrica**. Os seus Resultados antigos entram sozinhos na Entrega a que estavam ligados; um Resultado sem Entrega vira uma Entrega nova. Nada é apagado.
- **Feedbacks:** um campo **Título** e a ordem nova: tipo, título, como foi a conversa, de quem e a data.
- **Certificado do Curso:** à vista no formulário do Curso, sem precisar abrir "Quer contar mais?".

Serve para quem está no **Marco 5** (não fez o roteiro 605) e para quem está no **Marco 6** (fez o 605). O sistema faz uma cópia de segurança sozinho ao ligar, antes de mudar o banco.

Só faça isto depois de me dizer "ok" no chat. O time já ensaiou com nomes temporários, sem encostar no seu sistema.

## Passos
1. **Preparar.** Abra o Docker Desktop e espere "Engine running". **Feche o Claude Code** e o Claude Desktop. Anote a hora do relógio.
2. **Abrir o terminal.** Aperte a tecla Windows, digite `PowerShell` e aperte Enter. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
3. **Pegar a versão nova.** Copie, cole e aperte Enter (se você já voltou atrás alguma vez, isto também traz de volta):
   ```
   git switch main
   ```
   Se aparecer `Already on 'main'` ou `Switched to branch 'main'`, está certo.
4. **Atualizar.** Copie, cole e aperte Enter:
   ```
   docker compose up -d --build
   ```
   Leva uns 30 segundos. Terminou quando `PS C:\PortifolioCarreira>` voltar sem a palavra `ERROR`.
5. **Conferir a cópia de antes.** Abra a pasta `C:\PortifolioCarreira\backups`. A pasta mais nova tem hora de depois da que você anotou (exemplo: `2026-12-12_093015` é 12/12 às 09:30:15). Abra o `manifest.json` dela com o Bloco de Notas: deve aparecer `"schemaVersion": 6` (se você vinha do Marco 5) ou `"schemaVersion": 9` (se vinha do Marco 6). Isso quer dizer que a cópia foi feita **antes** da mudança.
6. **Abrir a tela.** No navegador, abra **http://localhost:3210** e aperte **Ctrl+F5** uma vez. No menu **não** existe mais "Resultados".
7. **Resultados dentro das Entregas.** Abra **Entregas**. Escolha uma Entrega que tinha um Resultado ligado: o cartão mostra o texto do Resultado e o número embaixo do título. Se um Resultado não tinha Entrega, ele aparece como uma Entrega nova, com a data dele e o começo do texto como título.
8. **Editar sem perder.** Nessa Entrega, use os 3 pontinhos → **Editar**. Confira **Resultado** e **Número ou métrica** (um número por linha). Feche no **×** do formulário, sem mudar nada.
9. **Lixeira.** Abra a **Lixeira**. Um Resultado que você tinha apagado aparece como **Resultado**, com "Apagado em". Se quiser, clique em **Restaurar**: a tela diz em qual Entrega o texto entrou (e avisa se essa Entrega também está na Lixeira).
10. **Feedback com título.** Abra **Feedbacks** → **Novo registro**. Logo depois do tipo há o campo **Título**. Crie um de teste com o título "Teste 703" e salve: na lista aparecem, nesta ordem, o tipo, o título, a conversa, de quem e a data.
11. **Certificado.** Abra **Cursos** → **Novo registro** (ou edite um Curso). O campo **Certificado** já aparece no formulário. Se quiser, escolha um PDF e salve; na lista aparece o nome do arquivo e o botão **Abrir**.
12. **IA.** Abra o Claude Code numa conversa **nova** e peça: **lista as minhas Entregas deste ano**. Ela mostra cada Entrega com o Resultado e a métrica. Pedidos para criar "Resultado" agora recebem a resposta de que o Resultado faz parte da Entrega.
13. **Arrumar.** Apague o Feedback "Teste 703" (3 pontinhos → **Excluir**). Ele vai para a Lixeira.

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` | O Docker Desktop está fechado. Abra, espere "Engine running" e repita o passo 4 |
| `error: Your local changes ... would be overwritten` no passo 3 | Rode `git stash` e repita o passo 3. Isso guarda, sem apagar, mudanças em documentos |
| `port is already allocated` | Outro programa usa a porta 3210. Feche-o e repita o passo 4 |
| Não há pasta nova em `backups` depois do passo 4 | Pare aqui e mande para o PM a saída de `docker logs portfolio-carreira` |
| O menu ainda mostra "Resultados" | Aperte Ctrl+F5. Se continuar, mande a saída de `docker compose ps` para o PM |
| Falta o texto de algum Resultado | Não crie nem edite nada: mande um print e `docker logs portfolio-carreira` para o PM. O texto continua guardado no banco |

## Como voltar atrás (só se o PM pedir)
Os seus dados ficam no Docker, e a versão anterior aceita abrir o banco novo. No PowerShell, em `C:\PortifolioCarreira`, uma linha de cada vez:
```
git stash
git switch --detach 1b27326
docker compose up -d --build
```
`git stash` guarda, sem apagar, mudanças em documentos do projeto; sem ele o passo seguinte é recusado. Isso volta para a versão do fim do Marco 6, mesmo para quem vinha do Marco 5.
**Na versão antiga, não crie nem edite Resultados.** Lá os Resultados antigos reaparecem por um tempo (alguns em dobro), e uma edição feita neles não volta para a Entrega quando você retornar. Ao voltar para o Marco 7, eles somem de novo.
Para voltar à versão nova: `git switch main`, `git stash pop` (se aparecer "No stash entries found", está certo) e `docker compose up -d --build`.
Se precisar dos dados de antes, a cópia do passo 5 pode ser restaurada (veja "Restaurar uma cópia" no README), com o PM acompanhando.

## Ao terminar, me responda (sim ou não)
1. A atualização terminou sem `ERROR`, e a pasta mais nova em `backups` tinha `"schemaVersion": 6` ou `9`?
2. Os textos dos seus Resultados apareceram dentro das Entregas, e a Lixeira estava como antes?
3. O Feedback de teste mostrou o título na ordem nova, e o campo Certificado apareceu no Curso sem abrir "Quer contar mais?"?

Se algo falhar, mande o que apareceu na tela (pode ser foto ou texto copiado).
