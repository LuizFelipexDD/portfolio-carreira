# 001 · Registrar e listar Entrega, com contador no Painel
Marco: 0 · Rótulo: AFK · Bloqueado por: nada

## Resultado para o usuário
Abre o Portfólio de Carreira no navegador (visual da variante C), clica em "+ Registrar", escreve o título e salva. A Entrega aparece na lista e o contador "Entregas registradas em <ano>" do Painel aumenta. Os dados continuam salvos depois de fechar e abrir de novo. O projeto já traz os arquivos do Docker e o README com o comando único.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o Painel aberto, quando clico "+ Registrar", escrevo um título e salvo com a data de hoje, então vejo o aviso "Entrega “X” salva" e a Entrega na lista.
2. Dado a gaveta aberta, quando salvo sem título, então vejo "Escreva um título para a Entrega." e nada é gravado.
3. Dado Entregas em datas diferentes, quando abro a lista, então a mais recente vem primeiro (no mesmo dia, a criada por último antes); itens apagados não aparecem.
4. Dado 2 Entregas em 2026 e 1 em 2025, quando vejo o Painel de 2026, então o contador mostra 2. Os outros 3 contadores mostram "—" (sem dado falso).
5. Dado uma Entrega salva, quando fecho e abro o sistema de novo na mesma pasta de dados, então ela continua lá.
6. Pedidos de outro site (Host ou Origin estranhos) são recusados.

## Decisões já tomadas (links para ADRs)
`docs/specs/M0-tracer.md` (Decisões de implementação 1 a 6, 9), `docs/ARCHITECTURE.md`, ADRs 0001, 0002, 0003, 0005, 0006. Visual: `docs/design/SYSTEM.md`, `docs/design/tokens.css`, `docs/design/prototypes/C/index.html`.

## Onde testar (costuras)
Tela (Playwright + Edge contra `npm run dev` com pasta temporária), HTTP (`app.inject`), Core (Vitest). Ver "Decisões de teste" da spec, histórias 1 a 4.

## Fora de escopo
MCP (002), backup (003), subir de fato no Docker (004, HITL), campos opcionais, editar, apagar, demais seções.
