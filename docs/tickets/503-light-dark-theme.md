# 503 · Tema claro e escuro
Marco: 5 · Rótulo: AFK · Bloqueado por: 501 · Risco: não

## Resultado para o usuário
Um botão de tema (ao lado de "Novo registro") deixa escolher Automático (igual ao computador), Claro ou Escuro. O tema escuro "papel à noite" combina com o claro. A escolha fica guardada no navegador e não pisca ao abrir.

Pedido do usuário (2026-12-10): "uma opção ao usuario de tema claro e escuro ... um tema escuro que fique harmônico com as cores que o tema claro propõe".

## Critérios de aceite
1. Dado o botão de tema (44 px, "Tema"), então o menu tem "Automático (igual ao computador)", "Claro" e "Escuro", com a opção atual marcada.
2. Dado Escuro, então toda tela (Painel, listas, PDI, gaveta, janelas, Lixeira, avisos, meses do Painel) usa as cores escuras de `docs/design/M5-theme.md`; nenhum texto ou controle fica ilegível.
3. Dado Automático, então segue o tema do computador, inclusive se ele mudar com o app aberto.
4. A escolha fica guardada no navegador e vale após recarregar. Ao abrir, não aparece um instante de tema errado (script próprio, como no design).
5. Trocar de tema não anima as cores e não perde o que o usuário digitou.
6. Contraste AA conferido nos pares do design; foco visível nos dois temas.
7. Menu do tema segue as regras do `CardMenu` (teclado, Esc, foco), com itens que mostram a opção marcada.
8. Em 390 px o botão fica na linha da marca, sem rolagem lateral.
9. Cores fixas viram tokens, conforme a tabela do design (`--on-acc`, `--on-ink`, `--shadow-menu`).

## Riscos e cuidados
Só tela e navegador; sem dados, API, Docker, IA ou migração.
Toca em ticket aberto ao mesmo tempo? Parta da main depois do 501 integrado (os dois mexem em `styles.css`).
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar o menu; Tab preso dentro de janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto em português como em `docs/design/SYSTEM.md`.
O servidor bloqueia script dentro do HTML: o script de tema fica em arquivo próprio na pasta pública.

## Decisões já tomadas (PM)
- Três opções em vez de duas (proposta do Designer, aceita): sem "Automático" o usuário não volta a seguir o computador.
- Padrão: Automático. Guardado no navegador; sem tabela nem API.

## O que ler
docs/TEAM.md, este ticket, docs/design/M5-theme.md, docs/design/SYSTEM.md (seção 12), docs/design/tokens.css, `docs/design/prototypes/M5/index.html`, `src/web/index.html`, `src/web/App.tsx`, `src/web/CardMenu.tsx`, `src/web/styles.css`, `src/web/main.tsx`.

## Onde testar (costuras)
Tela (E2E_PORT da delegação): emulação de tema do navegador (claro/escuro) para Automático; escolha guardada após recarregar; sem flash (atributo no `html` antes do primeiro desenho); teclado no menu; 390 px; leitura dos tokens aplicados em elementos chave.

## Fora de escopo
Temas extras; cor de destaque configurável; sincronizar o tema entre computadores.
