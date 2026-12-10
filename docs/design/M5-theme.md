# M5 · Ticket 503 · Tema escuro e seletor de Tema

**Ideia:** "papel à noite". O escuro é o mesmo diário do claro com a luz apagada: fundo marrom-carvão quente (não preto), terracota mais clara, verde e âmbar suaves. Só as cores mudam. Valores e contrastes: `tokens.css`, bloco `:root[data-theme="dark"]`. Protótipo: `prototypes/M5/index.html` (botão Tema funciona).

## Seletor de Tema
- **Onde:** no cabeçalho, à esquerda do "Novo registro". No celular, na linha da marca, à direita (o "Novo registro" segue com a largura toda embaixo).
- **Como:** botão redondo de 44 px, contorno `--field-line`, fundo transparente, hover `--acc-w`. O ícone mostra a escolha atual: ☀ sol (Claro), ☾ lua (Escuro), ◐ meio círculo (Automático), SVG de traço 2px como a seta.
- **Nome acessível:** "Tema: Automático" (ou "Tema: Claro", "Tema: Escuro"); `aria-haspopup="menu"`, `aria-expanded`.
- **Abre o mesmo menu dos 3 pontinhos** (reaproveita o `CardMenu`), com 3 itens `menuitemradio` + `aria-checked`, 44 px, ✓ à direita do escolhido:
  1. "Automático (igual ao computador)"
  2. "Claro"
  3. "Escuro"
- **3 opções, não 2.** Concordo com o padrão "segue o computador"; com só 2 opções, quem escolhe uma vez não consegue voltar a seguir o computador. Ajuste proposto ao PM: manter o Automático como 1º item.
- Teclado: igual ao menu de 3 pontinhos (Enter/Espaço abre, setas andam, Esc fecha e devolve o foco ao botão). Escolher aplica na hora, fecha o menu e devolve o foco ao botão. Sem aviso (toast): a mudança já é visível e o nome do botão muda.

## Como guardar e aplicar
1. A escolha fica no navegador (localStorage), chave `theme`: `light` ou `dark`. **Automático = sem a chave.**
2. O tema vale pelo atributo `data-theme="light"` ou `"dark"` no `<html>`. No Automático, ele vem de `prefers-color-scheme` e acompanha a troca do Windows com a página aberta (ouvir a mudança).
3. **Sem "flash" (piscar no tema errado):** o atributo é posto **antes da primeira pintura**, por um script pequeno e próprio carregado no `<head>`, sem `type=module`, `defer` ou `async`, antes do CSS. Tem que ser arquivo separado: o servidor bloqueia script escrito dentro do HTML (`default-src 'self'`). O mesmo script troca o `<meta name="theme-color">` (claro `#f7f3ec`, escuro `#1c1916`). Se o localStorage falhar, usa o Automático.
4. Trocar de tema **não anima cores** (nada de transição em `background`/`color` na página toda).

## Cores fixas → tokens (para o Fullstack)
- O `styles.css` já usa tokens quase sempre. Trocas necessárias:
  - Texto sobre `--acc`/`--err` (`.rec`, `.save`, `.danger`): `var(--white)` → `var(--on-acc)`.
  - Texto sobre `--ink` (`.skip`, `.toast`, segmento ativo `.pdi-seg [aria-pressed=true]`): `var(--white)` → `var(--on-ink)`.
  - Disco do "Novo registro": fundo `var(--on-acc)`, "+" `var(--rec-plus)`.
  - Sombra do menu (`.pdi-menu-list`): `var(--shadow-drawer)` → `var(--shadow-menu)`.
  - `--white` como **fundo** (campos, Ação, menus) fica como está: no escuro ele vira superfície.
- Regra: nenhuma cor `#…`, `rgb()` ou palavra (`white`, `black`) fora do `tokens.css`. Exceção já existente: sombra interna `rgba(0,0,0,.22)` do botão ativo (serve nos dois). Conferir com uma busca por `#[0-9a-f]` e `white|black` em `src/web`.
- Ícones em SVG com `currentColor`; `accent-color: var(--ok)` nas caixas de marcar já acompanha.

## Onde cada estado fica no escuro (todos por token, sem regra nova)
Foco: anel `--acc` (5,33 a 6,39). Hover: `--acc-w`. Erro e faixa de falha: `--err` sobre `--err-w` 5,95. Sucesso/Elogio/Concluído: `--ok` sobre `--ok-w` 6,53. Ponto de melhoria: 6,94. Atrasada: borda `--err` + etiqueta 5,95. Etiquetas (selo): neutra `--ink`/`--track` 9,86; métrica `--acc-d`/`--acc-w` 6,90. Gaveta e confirmação: `--paper` + fundo `--scrim` .55 + sombra mais forte. Painel: meses `--paper`, mês ativo borda `--acc`, vazio tracejado `--line-hover` 3,14, barras `--ok` sobre `--track` 6,03, "· mês atual" `--acc` 5,84. Lixeira: "sai de vez" `--err` 6,61. Aviso (toast): `--ink` claro com texto `--on-ink` 13,88.

## Estados da tela
Vazio, carregando, erro e sucesso não mudam de texto; só de cor, pelos tokens.

## NÃO verificado
Leitor de tela no menu de Tema; Safari; impressão (sugestão: imprimir sempre no claro).
