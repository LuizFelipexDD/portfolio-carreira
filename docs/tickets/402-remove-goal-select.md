# 402 · Tirar o campo "Objetivo" do formulário de Ação
Marco: 3 (ajustes) · Rótulo: AFK · Bloqueado por: nada · Risco: não

## Resultado para o usuário
A Ação é criada pelo botão "+ Ação neste Objetivo" e o formulário pede só Ação e Prazo.

Pedido, nas palavras do usuário (2026-12-10), com a imagem do campo "Objetivo (obrigatório)": "So gostaria que voce tirasse essa checkbox de associar ao objetivo [...] porque ja tem um botão de '+ Ação neste objetivo'".

## Critérios de aceite
1. Dado um Objetivo, quando clico em "+ Ação neste Objetivo", então o formulário tem só "Ação" e "Prazo", e a Ação salva fica naquele Objetivo.
2. Quando edito uma Ação, então o formulário não tem o campo "Objetivo", e salvar mantém a Ação no mesmo Objetivo.
3. O botão "+ Nova Ação do PDI" do fim de cada prazo some (sem o campo, ele não teria onde pôr a Ação), junto com a frase "Crie um Objetivo antes...".
4. Depois de excluir uma Ação, o foco vai para "+ Ação neste Objetivo" do mesmo Objetivo. Cancelar o formulário devolve o foco ao botão que o abriu.
5. Em 390 px não há rolagem lateral.

## Riscos e cuidados
Só tela. Não toca em dados reais, cópias, Docker, IA nem migração. A API continua igual.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Testes antigos que usam o campo "Objetivo" da Ação ou o botão "+ Nova Ação do PDI" precisam ser ajustados, **sem afrouxar** o que conferem. Testes de "mover Ação pela tela" saem.

## Decisões já tomadas (PM)
- Deixa de existir mover uma Ação de um Objetivo para outro pela tela (o usuário pode pedir de volta).
- Sem Designer. Atualize as linhas de `docs/design/SYSTEM.md` (seções 5 e 10) que mudarem.

## O que ler
docs/TEAM.md, este ticket, docs/design/SYSTEM.md (seções 5, 8 e 10). Técnicos: `src/web/Pdi.tsx`, `src/web/styles.css`, `tests/e2e/pdi-compat.ts` e os testes de tela `102-*`, `103-*`, `301-*`, `302-*`, `401-*`.

## Onde testar (costuras)
Tela (E2E_PORT da delegação): criar e editar Ação; foco; prazo sem Objetivo; 390 px.

## Fora de escopo
Mudar dados ou API; mudar o Painel.
