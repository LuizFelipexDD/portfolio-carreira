# 301 · Ajustes rápidos: Painel automático, "Situação" sem marrom e botão novo
Marco: 3 · Rótulo: AFK · Bloqueado por: nada · Risco: não

## Resultado para o usuário
(1) Marcar uma Ação como Feita, criar ou editar Ação ou Objetivo, e apagar ou restaurar uma Ação já atualizam o Painel sem F5 (contador e barra "Progresso do PDI" e checklist "O que fazer"). (2) No formulário de Curso, o título "Situação" não muda de cor quando o campo "Nome" está em foco. (3) O botão "+ Registrar" é trocado pelo visual novo do Designer (protótipo do M3), no mesmo lugar.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o Painel já carregado, quando o usuário vai ao PDI e marca uma Ação como Feita, então ao voltar ao Painel a barra e o checklist já mostram a mudança, sem recarregar a página.
2. Quando ele cria ou edita um Objetivo, uma Ação, ou apaga ou restaura uma Ação, então o Painel também aparece atualizado.
3. Dado o formulário de Curso aberto, quando ele clica no campo "Nome", então o título "Situação" e os demais rótulos mantêm a cor de sempre; só o campo ativo ganha o destaque de foco do `docs/design/SYSTEM.md`.
4. O botão novo faz o mesmo que o antigo: abre a gaveta com o seletor de tipos; ao fechar a gaveta, o foco volta a ele; tem nome acessível em português; tem tamanho mínimo de toque de 44 px no celular (390 px).
5. Os textos de estado vazio que citam "+ Registrar" passam a citar o nome novo do botão.
6. (técnico) Se o recarregar depois de uma gravação do PDI falhar, a tela PDI segue normal com o aviso de sucesso dela, e o Painel mostra o aviso de dados desatualizados que já existe; nada some.
7. (técnico) O teste de tela prova o critério 1 sem `page.reload()` e sem esperar o foco da janela (o `load` ao focar a janela já existia e mascararia o defeito).

## Riscos e cuidados
Toca em dados, cópias ou Docker do usuário? Não. Migração? Não. A IA grava? Não.
Toca em ticket aberto ao mesmo tempo? Não (302 só começa depois). O 302 mexe nas mesmas telas (PDI e Painel): este ticket entra na main antes.
Cuidados de tela (fixo, `docs/TEAM.md`): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Ordem de atualização do Painel: preferir um jeito único para o Painel pegar dados novos depois de qualquer mudança no PDI (como Feedbacks e Cursos já fazem), em vez de um aviso por tela.
**Regra técnica (Arquiteto):** a causa do F5 é que a tela PDI grava direto pela API e não avisa o `App`, que é quem guarda o Painel. Feedbacks e Cursos passam pelo `useRecordKinds`, que chama `onChanged` (= `load()` do `App`) depois de cada gravação. O conserto é o mesmo: o `PdiView` recebe um `onChanged` do `App` (o mesmo `load`) e o chama num único lugar, depois de toda gravação que deu certo (Objetivo, criar ou editar Ação, situação e apagar). Restaurar na Lixeira e marcar no checklist do Painel já chamam `load`. Nada de rota nova, evento global ou recarregar ao trocar de tela. Sem mudança no core nem na API.

## Decisões já tomadas
`docs/specs/M3.md`; `docs/design/SYSTEM.md`; protótipo do Designer do M3 (botão).

## O que ler
docs/TEAM.md, este ticket, docs/specs/M3.md, docs/design/SYSTEM.md e o protótipo do M3. Técnicos: `src/web/App.tsx`, `src/web/Panel.tsx`, `src/web/Pdi.tsx`, `src/web/KindDrawer.tsx`, `src/web/useRecordKinds.tsx`, `src/web/styles.css`, e as telas que citam "+ Registrar" (`courseUi.tsx`, `feedbackUi.tsx`, `outcomeUi.tsx`, `Deliveries.tsx`).

## Onde testar (costuras)
Tela (E2E_PORT da delegação): fluxo PDI para Painel; foco no campo Nome do Curso e cor do título; botão novo com teclado, foco e 390 px.

## Fora de escopo
Mudar o formato das gavetas; vários Objetivos (302).
