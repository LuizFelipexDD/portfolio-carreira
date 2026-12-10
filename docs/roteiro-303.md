# Roteiro de atualização (ticket 303)

Leva uns 10 minutos. Você vai atualizar o sistema para a versão nova (PDI com vários Objetivos por prazo, botão **Novo registro**, Painel que se atualiza sozinho e "Situação" sem marrom). Depois, vai conferir que uma cópia de segurança foi feita antes da mudança e que tudo o que você já tinha continua lá.

Só faça isto depois de me dizer "ok" no chat. Antes disso, o time roda um ensaio completo com nomes temporários, sem encostar no seu sistema real.

## Passo 1 · Abrir o terminal na pasta do projeto
1. Confira que o Docker Desktop está aberto. A baleia na barra perto do relógio deve estar parada.
2. Aperte a tecla Windows, digite `PowerShell` e aperte Enter.
3. Copie, cole e aperte Enter:
   ```
   cd C:\PortifolioCarreira
   ```
   Você deve ver `PS C:\PortifolioCarreira>`.
4. Anote a hora do relógio. Ela vai servir no passo 3.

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
2. Abra a pasta mais nova. A hora no nome tem que ser de depois da hora que você anotou no passo 1 (exemplo: `2026-12-11_093015` quer dizer 11/12 às 09:30:15). Ao abrir o Docker Desktop, o sistema antigo também faz uma cópia, e ela não vale para esta conferência.
3. Abra o arquivo `manifest.json` com o Bloco de Notas e confira se aparece `"schemaVersion": 5`. Isso confirma que a cópia foi feita **antes** da atualização do banco.

## Passo 4 · Conferir o que já existia e o que é novo
1. No navegador, abra ou recarregue **http://localhost:3210**.
2. **Painel:** suas Entregas antigas continuam na lista e nos contadores.
3. **PDI:** em cada prazo (Curto, Médio, Longo), o objetivo que você tinha escrito aparece agora como o **primeiro Objetivo**, com as mesmas Ações debaixo dele. Se um prazo tinha Ações mas nenhum objetivo escrito, ele aparece como **"Sem objetivo definido"**, com as Ações no lugar.
4. **Painel automático:** no PDI, marque uma Ação como Feita e volte ao Painel sem apertar F5. A barra e a lista já devem mostrar a mudança. Depois, desmarque a Ação, se quiser deixá-la como estava.
5. **Botão novo:** no alto da tela, o botão agora se chama **Novo registro** e abre a mesma gaveta de antes.
6. **"Situação" sem marrom:** em **Cursos**, abra um Curso para editar e clique no campo "Nome". O título "Situação" mantém a cor normal. Feche sem salvar.
7. **Menus do Marco 2:** **Feedbacks**, **Cursos** e **Resultados** continuam no menu, com os seus registros.
8. Abra a **Lixeira** e confira que o que você tinha apagado antes continua lá.

## Se a versão nova não ligar ou algo estiver errado (caminho de volta)
Primeiro, **mande para o PM** o texto do terminal ou um print. Seus dados continuam no volume do Docker (`portfolio-data`), e a cópia de antes da mudança fica guardada em `backups`. Por isso, **não tente restaurar a cópia por conta própria**. Ainda não existe um restaurador testado, e a cópia fica como garantia.

Se o PM pedir para voltar à versão anterior:
1. No PowerShell, dentro de `C:\PortifolioCarreira`, copie, cole e aperte Enter, uma linha de cada vez:
   ```
   git switch --detach 83650a2
   docker compose up -d --build
   ```
2. A versão anterior abre o banco já atualizado e mostra suas Entregas, Feedbacks, Cursos, Resultados e todas as Ações do PDI. Só não mostra os Objetivos que você criou na versão nova, nem os textos novos.
3. **Enquanto estiver na versão anterior, não crie nem edite Ações e Objetivos do PDI.** Se criar, ao voltar para a versão nova essas Ações não se perdem, mas vão para o primeiro Objetivo do prazo, talvez não o que você queria. O que você mudar no objetivo da versão antiga não aparece na versão nova.
4. Para voltar à versão nova depois do conserto, o PM vai mandar os comandos (`git switch main` e `docker compose up -d --build`).

## Se algo der errado
| O que aparece | O que fazer |
|---|---|
| `failed to connect to the docker API` ou `daemon is running` | O Docker Desktop está fechado ou abrindo. Abra, espere aparecer "Engine running" e repita o passo 2 |
| `ports are not available` ou `port is already allocated` | Outro programa usa a porta 3210. Confira se `APP_PORT` está no `.env` ou feche o programa que usa a porta e repita o passo 2 |
| Navegador diz "Não é possível acessar esse site" | Veja se o sistema está ligado com `docker compose ps` (deve mostrar `Up`); se não estiver ou mostrar erro, copie a saída e mande para o PM |
| Navegador mostra "Pedido recusado: origem desconhecida." | Use exatamente http://localhost:3210 (ou a porta que você configurou no `.env`) |
| Não apareceu pasta nova com `"schemaVersion": 5` em `backups` | Não siga mexendo: mande para o PM a saída do comando `docker logs portfolio-carreira` |
| O PDI aparece vazio ou falta alguma Ação | Não crie nada: mande um print do PDI e a saída de `docker logs portfolio-carreira` para o PM |

## Ao terminar, me responda (sim ou não)
1. O comando `docker compose up -d --build` terminou sem `ERROR`?
2. A pasta mais nova em `C:\PortifolioCarreira\backups`, vista logo depois da atualização e com hora de depois do passo 1, tem `"schemaVersion": 5` no `manifest.json`?
3. Em http://localhost:3210, o PDI mostra seus objetivos antigos como primeiro Objetivo de cada prazo, com as mesmas Ações? E o resto confere: Painel se atualizando sozinho, botão **Novo registro**, "Situação" sem marrom, e Feedbacks, Cursos e Resultados com os seus registros?

Se algo falhar, mande o que apareceu na tela (pode ser uma foto ou o texto copiado).
