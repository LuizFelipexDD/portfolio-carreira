# Roteiro de atualização (ticket 504, Marcos 4 e 5)

Leva uns 15 minutos. Substitui o roteiro 405: uma só atualização leva tudo o que você ainda não tem.
- **PDI mais limpo:** Ações recolhidas, menu de 3 pontinhos, formulário de Ação só com "Ação" e "Prazo".
- **Painel:** "Seu ano, mês a mês" e "Feedbacks recentes".
- **IA:** passa a ler Feedbacks, Cursos, Resultados e o PDI, além das Entregas.
- **Listas:** Entregas, Feedbacks, Resultados e Cursos trocam os botões Editar e Apagar por 3 pontinhos.
- **Cartões:** a seta fica sempre no mesmo canto, e abrir e fechar ficou mais suave.
- **Tema:** claro, escuro ou igual ao computador.

**Esta atualização não muda o banco** (a última mudança, a 0006, você já aplicou no ticket 303). Mesmo assim, o sistema faz uma cópia de segurança ao ligar, e você vai conferir que ela existe.

Só faça isto depois de me dizer "ok" no chat. Antes disso, o time roda um ensaio completo com nomes temporários, sem encostar no seu sistema real.

## Passo 1 · Abrir o terminal na pasta do projeto
1. Confira que o Docker Desktop está aberto. A baleia na barra perto do relógio deve estar parada.
2. **Feche o Claude Code** (e o Claude Desktop, se você o conectou), para nenhuma conversa ficar presa à versão antiga.
3. Aperte a tecla Windows, digite `PowerShell` e aperte Enter.
4. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
   Você deve ver `PS C:\PortifolioCarreira>`.
5. Anote a hora do relógio. Ela vai servir no passo 3.

## Passo 2 · Atualizar e ligar a versão nova
1. Copie, cole e aperte Enter:
   ```
   docker compose up -d --build
   ```
2. Vão aparecer várias linhas por cerca de 30 segundos enquanto a versão nova é montada. É normal.
3. Terminou quando o prompt `PS C:\PortifolioCarreira>` voltar sem a palavra `ERROR`.

## Passo 3 · Conferir a cópia de segurança
Faça isto logo agora, antes de reiniciar o Docker ou o computador.
1. Abra no Explorador a pasta `C:\PortifolioCarreira\backups`.
2. Abra a pasta mais nova. A hora no nome tem que ser de depois da hora que você anotou no passo 1 (exemplo: `2026-12-11_093015` quer dizer 11/12 às 09:30:15).
3. Abra o arquivo `manifest.json` com o Bloco de Notas e confira se aparece `"schemaVersion": 6`. É a mesma versão de antes: o banco não mudou, e a cópia foi feita ao ligar.

## Passo 4 · Conferir a tela
1. No navegador, abra ou recarregue **http://localhost:3210**. Aperte **Ctrl+F5** uma vez, para o navegador largar a versão antiga.
2. **Tema:** ao lado de "Novo registro" há um botão redondo com um ícone (meio círculo, sol ou lua). Clique nele: aparecem **"Automático (igual ao computador)"**, **"Claro"** e **"Escuro"**. Escolha **Escuro**: a tela toda escurece, em tons de marrom, sem ficar preta.
3. **Tema, ao recarregar:** aperte **F5**. A tela tem que voltar já escura, sem piscar no claro. Depois escolha o tema que preferir (Automático segue o Windows).
4. **Painel:** os 4 contadores continuam com os seus números. Abaixo deles aparece **"Seu ano, mês a mês"**, com 12 blocos. O mês atual traz "· mês atual". Clique num mês com registros: embaixo aparece o que aconteceu nele. Clique de novo para fechar.
5. **Painel, lateral:** acima do checklist "O que fazer" aparece **"Feedbacks recentes"**, com até 5 Feedbacks seus (Elogio ou Ponto de melhoria, de quem, um trecho e a data).
6. **PDI, Ação:** cada Ação aparece **recolhida**, com o título e uma seta no **canto direito de cima**. Clique nela: o cartão abre suave, mostra o prazo e a situação, e a seta **continua no mesmo canto**, só virada. Os **3 pontinhos** aparecem à esquerda da seta.
7. **PDI, 3 pontinhos:** no Objetivo, e na Ação aberta, os 3 pontinhos mostram **Editar** e **Excluir**. Não exclua nada; feche o menu com Esc.
8. **PDI, nova Ação:** clique em **"+ Ação neste Objetivo"**. O formulário tem só **Ação** e **Prazo**, sem a escolha de Objetivo. Feche sem salvar (ou salve uma Ação de teste e depois a exclua).
9. **Listas com 3 pontinhos:** abra **Entregas**, **Feedbacks**, **Resultados** e **Cursos**. Em cada registro, os botões Editar e Apagar viraram **3 pontinhos**, que mostram **Editar** e **Excluir**. Em um deles, escolha Editar e feche sem salvar.
10. **Seus dados:** todos os Objetivos e Ações continuam lá, e Entregas, Feedbacks, Cursos e Resultados continuam com os seus registros.
11. Abra a **Lixeira** e confira que o que você tinha apagado antes continua lá.

## Passo 5 · Testar a IA de verdade
A conexão que você fez no ticket 004 continua valendo: ela chama o container pelo nome (`portfolio-carreira`), e o nome não muda na atualização. **Não precisa refazer a conexão.** Só a conversa que estava aberta antes perde a ligação, e por isso você fechou o Claude no passo 1.
1. No PowerShell, copie, cole e aperte Enter:
   ```
   claude mcp list
   ```
   Deve aparecer a linha `portfolio` com **✓ Connected**.
2. Abra o Claude Code e comece uma conversa **nova**. Pergunte: **o que preciso fazer esta semana?**
   Ele deve responder com as suas Ações do PDI, com prazo, e dizer quais estão atrasadas.
3. Na mesma conversa, pergunte: **quais Feedbacks recebi no trimestre?**
   Ele deve listar os seus Feedbacks com data, de quem e o tipo (Elogio ou Ponto de melhoria).
4. A IA só lê: ela não cria, não muda e não apaga nada.

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` ou `daemon is running` | O Docker Desktop está fechado ou abrindo. Abra, espere aparecer "Engine running" e repita o passo 2 |
| `ports are not available` ou `port is already allocated` | Outro programa usa a porta 3210. Feche esse programa (ou confira `APP_PORT` no `.env`) e repita o passo 2 |
| Navegador diz "Não é possível acessar esse site" | Rode `docker compose ps` (deve mostrar `Up`). Se não mostrar, copie a saída e mande para o PM |
| Navegador mostra "Pedido recusado: origem desconhecida." | Use exatamente http://localhost:3210 (ou a porta do seu `.env`) |
| A tela parece a antiga, sem o botão de Tema ou sem os 3 pontinhos nas listas | Aperte Ctrl+F5. Se continuar, rode `docker compose ps` e mande a saída para o PM |
| O tema escolhido não fica ao recarregar (volta ao claro) | O navegador pode estar bloqueando dados de sites (modo anônimo ou limpeza ao fechar). Teste numa janela normal. A tela funciona, só não guarda a escolha |
| Não há pasta nova em `backups` com hora de depois do passo 1 | Não siga mexendo: mande para o PM a saída de `docker logs portfolio-carreira` |
| `claude mcp list` mostra `portfolio` com ✗ ou "Failed to connect" | Confira que o sistema está `Up` (`docker compose ps`), feche todo o Claude Code e rode `claude mcp list` de novo. Se continuar, mande a saída para o PM |
| No Claude Code, a ferramenta `portfolio` não aparece ou dá erro | Digite `/mcp` na conversa, escolha `portfolio` e clique em **Reconnect**. Se não resolver, feche o Claude Code e abra de novo |
| A IA responde só sobre Entregas e diz que não vê Feedbacks ou PDI | A conversa ainda é da versão antiga: feche o Claude Code, abra de novo e comece uma conversa nova |
| Falta algum Objetivo, Ação ou registro | Não crie nada: mande um print e a saída de `docker logs portfolio-carreira` para o PM |

## Se a versão nova não ligar (caminho de volta)
Seus dados continuam no volume do Docker (`portfolio-data`), e esta versão não muda o banco. Por isso a volta é segura. Faça só se o PM pedir. No PowerShell, dentro de `C:\PortifolioCarreira`, uma linha de cada vez:
```
git switch --detach 06c8351
docker compose up -d --build
```
Isso volta para a versão do fim do Marco 3. Para voltar à versão nova depois do conserto, o PM manda os comandos (`git switch main` e `docker compose up -d --build`).

## Ao terminar, me responda (sim ou não)
1. O `docker compose up -d --build` terminou sem `ERROR`, e a pasta mais nova em `backups`, com hora de depois do passo 1, tem `"schemaVersion": 6`?
2. Na tela, você viu o botão de Tema com Automático, Claro e Escuro (e o Escuro ficou ao apertar F5), o Painel mês a mês com "Feedbacks recentes", a seta da Ação parada no mesmo canto, os 3 pontinhos no PDI e nas 4 listas, e os seus dados e a Lixeira como antes?
3. Numa conversa nova do Claude Code, a IA respondeu "o que preciso fazer esta semana?" com as suas Ações e listou os seus Feedbacks?

Se algo falhar, mande o que apareceu na tela (pode ser uma foto ou o texto copiado).
