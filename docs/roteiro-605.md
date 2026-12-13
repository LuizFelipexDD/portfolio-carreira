> **Não use este roteiro.** Ele foi substituído por `docs/roteiro-703.md` (Marco 7), que traz também o que está aqui.

# Roteiro de atualização (ticket 605, Marco 6)

Leva uns 20 minutos. O que chega:
- **Competências:** uma tela nova, e etiquetas de Competência nas Entregas, Cursos, Feedbacks e Ações do PDI.
- **Avaliações:** uma tela nova para guardar as suas avaliações de desempenho.
- **Anexos:** um arquivo (PDF ou imagem) no Curso ("Certificado") e na Avaliação ("Documento da Avaliação").
- **IA:** além de ler, passa a registrar, editar e apagar (sempre para a Lixeira).

**Esta atualização muda o banco** (da versão 6 para a 9, só acrescentando coisas). O sistema faz uma cópia de segurança sozinho ao ligar, antes de mudar, e você vai conferir que ela existe.

Só faça isto depois de me dizer "ok" no chat. O time já ensaiou tudo com nomes temporários (passou), sem encostar no seu sistema.

## Passos
1. **Preparar.** Abra o Docker Desktop (a baleia perto do relógio deve estar parada). **Feche o Claude Code** e o Claude Desktop. Anote a hora do relógio.
2. **Abrir o terminal.** Aperte a tecla Windows, digite `PowerShell` e aperte Enter. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
3. **Atualizar.** Copie, cole e aperte Enter:
   ```
   docker compose up -d --build
   ```
   Leva uns 30 segundos. Terminou quando `PS C:\PortifolioCarreira>` voltar sem a palavra `ERROR`.
4. **Conferir a cópia de antes.** Abra a pasta `C:\PortifolioCarreira\backups`. A pasta mais nova tem hora de depois da que você anotou (exemplo: `2026-12-12_093015` é 12/12 às 09:30:15). Abra o `manifest.json` dela com o Bloco de Notas: deve aparecer `"schemaVersion": 6`, ou seja, a cópia foi feita **antes** da mudança.
5. **Abrir a tela.** No navegador, abra **http://localhost:3210** e aperte **Ctrl+F5** uma vez. Confira que os seus registros, o PDI e a **Lixeira** continuam como antes.
6. **Competências.** No menu, em "Crescimento", clique em **Competências**. Clique em **Novo registro**, crie uma de teste (nome "Teste 605", Tipo, "Nível atual" e "Nível desejado") e clique em **Salvar Competência**.
7. **Etiquetas.** Abra uma Entrega com os 3 pontinhos → **Editar**. Clique em **Quer contar mais?**. No campo **Competências**, digite "Teste 605", escolha e salve. Volte a **Competências** e clique em "Teste 605": a Entrega aparece em **Evidências**.
8. **Avaliações.** No menu, clique em **Avaliações** → **Novo registro**. Preencha "Qual é o ciclo?" (ex.: "Teste 605") e clique em **Salvar Avaliação**. Ela aparece na lista.
9. **Anexo.** Edite essa Avaliação. Em **Documento da Avaliação**, clique em **Escolher arquivo**, escolha um PDF qualquer e clique em **Salvar Avaliação**. Na lista aparece "Documento: nome do arquivo (tamanho)". Clique em **Abrir**: o PDF abre numa aba nova. (No Curso, o mesmo campo se chama **Certificado** e fica em "Quer contar mais?".)
10. **IA: conferir a ligação.** No PowerShell, rode `claude mcp list`. Deve aparecer `portfolio` com **✓ Connected**. A ligação é a mesma de antes: não precisa refazer.
11. **IA gravando.** Abra o Claude Code numa conversa **nova** e peça: **registra uma Entrega de hoje com o título "Teste 605 IA"**. Ela diz o que vai gravar e registra. Na tela, em **Entregas**, aperte F5: a Entrega aparece.
12. **IA apagando.** Peça: **apaga a Entrega "Teste 605 IA"**. Ela pede confirmação; confirme. A Entrega some da lista e aparece na **Lixeira** (dá para **Restaurar**, se quiser).
13. **Arrumar.** Pela tela, apague a Competência "Teste 605" e a Avaliação "Teste 605" (3 pontinhos → **Excluir**). Elas vão para a Lixeira.
14. **Pasta nova.** Em `backups` agora existe a pasta `ia`: é a cópia que o sistema faz antes de a IA gravar (no máximo uma por hora, guarda 10), e as suas 30 cópias comuns não mudam.

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` | O Docker Desktop está fechado. Abra, espere "Engine running" e repita o passo 3 |
| `port is already allocated` | Outro programa usa a porta 3210. Feche-o e repita o passo 3 |
| Não há pasta nova em `backups` depois do passo 3 | Pare aqui e mande para o PM a saída de `docker logs portfolio-carreira` |
| A tela parece a antiga, sem Competências ou Avaliações no menu | Aperte Ctrl+F5. Se continuar, mande a saída de `docker compose ps` para o PM |
| `claude mcp list` mostra ✗ | Confira `docker compose ps` (deve mostrar `Up`), feche o Claude Code e rode de novo |
| A IA diz que só consegue ler | A conversa é da versão antiga: feche o Claude Code e comece uma conversa nova |
| A IA diz que não conseguiu fazer a cópia de segurança | Ela não gravou nada. Mande a frase para o PM |
| Falta algum registro | Não crie nada: mande um print e `docker logs portfolio-carreira` para o PM |

## Como voltar atrás (só se o PM pedir)
Os seus dados ficam no Docker, e a versão anterior aceita abrir o banco novo. No PowerShell, em `C:\PortifolioCarreira`, uma linha de cada vez:
```
git stash
git switch --detach 7279345
docker compose up -d --build
```
`git stash` guarda, sem apagar, mudanças em documentos do projeto; sem ele o passo seguinte é recusado. Para voltar à versão nova: `git switch main`, `git stash pop` (se aparecer "No stash entries found", está certo) e `docker compose up -d --build`.
Isso volta para a versão do fim do Marco 5. Se precisar dos dados de antes, a cópia do passo 4 pode ser restaurada (veja "Restaurar uma cópia" no README), com o PM acompanhando.

## Ao terminar, me responda (sim ou não)
1. A atualização terminou sem `ERROR`, e a pasta mais nova em `backups` tinha `"schemaVersion": 6`?
2. Na tela, você criou a Competência, a etiqueta apareceu em Evidências, salvou a Avaliação e abriu o PDF anexado, e os seus dados e a Lixeira estavam como antes?
3. A IA registrou a Entrega de teste e, ao apagar, ela foi para a Lixeira?

Se algo falhar, mande o que apareceu na tela (pode ser foto ou texto copiado).
