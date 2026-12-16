# Polimento visual · etapa 1 (auditoria)

Base: main em c4ae9fd. Telas vistas renderizadas, com dados de exemplo, em 1280 e 360 px, tema claro e escuro: as 9 do menu, a gaveta "Novo registro" (com erro), o menu de 3 pontinhos e os vazios das listas e da Lixeira.
Modo: polimento. Nada de cor, fonte, layout, ordem, navegação ou função novos. Só valores e tokens que já existem em `tokens.css`.
Não achei gradiente, brilho, emoji, `transition: all` nem texto com exclamação. O sistema já tem identidade; os sinais abaixo são de acabamento.

**Para o FullStack:** cada item cabe sozinho e não muda estrutura nem comportamento. Regras novas de CSS vão no fim de `src/web/styles.css`, em um bloco `/* Polimento (docs/design/polimento.md) */`, nesta ordem. Se um item pedir mais do que está escrito, pare e avise o PM.
Capturas "antes": `.tmp/polimento/antes/`, com a região do sinal marcada em vermelho. Dados: `.tmp/polimento/seed.mjs`; capturas: `.tmp/polimento/capturar.js` (trocar `PASTA` para "depois").

## Lista, em ordem de impacto

**1 · Gaveta de registro (todos os tipos) · campo de texto longo sem o estilo do sistema**
- Onde: `src/web/styles.css:310` (regra `input`); os `<textarea>` de `RecordDrawer.tsx` e `KindDrawer.tsx` não têm regra.
- Como está: "Resultado", "Número ou métrica", os 4 campos de "Quer contar mais?", "O que disseram?", "O que aprendi" e os textos da Avaliação usam o padrão do navegador: fonte monoespaçada de 13 px, canto reto, borda cinza, espaço interno de 2 px e, no escuro, fundo cinza `#3b3b3b` em vez de `--white`.
- Como deve ficar: igual aos outros campos. Troque o seletor `input {` por `input,\ntextarea {` (as mesmas 7 declarações: `font: inherit`, `color: inherit`, `width: 100%`, borda `--field-line`, fundo `--white`, raio `--r-field`, `padding: var(--field-pad)`) e acrescente `textarea { resize: vertical; }`.
- Capturas: `01-gaveta-1280-claro.png`, `01-gaveta-360-escuro.png`.

**2 · Painel, Avaliações, Preparar 1:1 e títulos · algarismos da serifa desalinhados**
- Onde: números e títulos em Georgia (`.kpi .n`, `.months .tot b`, `.yr strong`, `.ap-cycle`, `.metric`, `h1`, `h2`, `.title`, `.entry-title`, `.q`, `.pdi-goal`, `.prep-day`).
- Como está: a Georgia usa por padrão algarismos "de texto": o 4 desce e o 8 sobe. Os contadores do Painel (8, 20%, 4, 2) ficam em alturas diferentes e "2026-S1" parece "2o26".
- Como deve ficar: algarismos alinhados, com a mesma fonte. A Georgia do Windows tem essa variante (testado no navegador). Regra nova:
  `.title, h1, h2, .kpi .n, .entry-title, .q, .pdi-goal, .metric, .yr strong, .months .tot b, .ap-cycle, .prep-day { font-variant-numeric: lining-nums; }`
  Precisa ser seletor por seletor: o atalho `font:` dessas regras zera o valor herdado do `body`.
- Captura: `02-painel-1280-claro.png`.

**3 · Preparar 1:1 · coluna do dia torta nas Entregas**
- Onde: `styles.css:1782` (`.prep-day`).
- Como está: "08/12", "21/11" e "02/09" têm larguras diferentes (de 37 a 45 px), então o título de cada Entrega começa num x diferente. Na tela de 360 px fica mais visível.
- Como deve ficar: regra nova, depois da do item 2: `.prep-day { font-variant-numeric: lining-nums tabular-nums; }`. Todos os dias ficam com a mesma largura e os títulos alinham numa coluna só.
- Capturas: `03-preparar-1280-claro.png`, `03-preparar-360-claro.png`.

**4 · Feedbacks · título do mês com "De" maiúsculo**
- Onde: `styles.css:1016` (`.month-h { text-transform: capitalize }`).
- Como está: "Dezembro De 2026", "Novembro De 2026". O `capitalize` sobe a primeira letra de cada palavra.
- Como deve ficar: "Dezembro de 2026". Troque a linha 1016 por `text-transform: none;` e acrescente `.month-h::first-letter { text-transform: uppercase; }`. `.month-h.own` não muda.
- Captura: `04-feedbacks-1280-claro.png`.

**5 · PDI e todas as listas · os 3 pontinhos são um caractere fino ao lado de ícones desenhados**
- Onde: `src/web/CardMenu.tsx:89` (`<span aria-hidden="true">⋯</span>`); `styles.css:1252` (`.pdi-icon-btn`).
- Como está: o "⋯" de texto fica pequeno e claro. No cartão de Objetivo e no de Ação aberto, ele fica perto da seta, que é um desenho de 20 px com traço de 2 px, e o botão de Tema também é desenhado.
- Como deve ficar: o mesmo tamanho dos outros ícones. Troque só o conteúdo padrão (o `icon` passado pelo Tema continua):
  `<svg className="menu-dots" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="4" cy="10" r="2" /><circle cx="10" cy="10" r="2" /><circle cx="16" cy="10" r="2" /></svg>`
  CSS novo: `.menu-dots { display: block; margin: 0 auto; width: var(--chev-icon); height: var(--chev-icon); fill: currentColor; }`. O nome acessível do botão não muda.
- Captura: `05-pdi-1280-claro.png`.

**6 · Entregas, Feedbacks, Cursos, Competências e Avaliações vazias · vazio sem a caixa tracejada**
- Onde: `Deliveries.tsx:26` e `RecordList.tsx:54` (`<p className="empty">`); a Lixeira já usa `.empty-box` (`styles.css:462`).
- Como está: a lista vazia mostra só uma linha de texto solta. A Lixeira vazia mostra a caixa tracejada, que o SYSTEM (seções 5 e 9) pede para todas.
- Como deve ficar: troque `className="empty"` por `className="empty empty-box"` nas duas linhas. O texto não muda.
- Capturas: `06-entregas-vazio-1280-claro.png`, `06-feedbacks-vazio-1280-claro.png`, `06-feedbacks-vazio-360-escuro.png` e, como modelo, `06-lixeira-vazio-1280-claro.png`.

**7 · PDI · tracejado do prazo vazio com o dobro da espessura**
- Onde: `styles.css:732` (`.pdi-empty { border: var(--sp-2) dashed … }`).
- Como está: 2 px, logo acima do "+ Novo Objetivo", que tem 1 px, como o mês vazio e a Lixeira.
- Como deve ficar: `border: var(--bw) dashed var(--line-hover);`.
- Captura: `07-pdi-1280-claro.png`.

**8 · PDI · único rótulo com peso 700**
- Onde: `styles.css:560` (`.pdi-when { font-weight: var(--fw-bold) }`).
- Como está: "CURTO PRAZO · ATÉ 6 MESES" em 700. Todo o resto do sistema usa no máximo 600.
- Como deve ficar: `font-weight: var(--fw-semibold);`.
- Captura: `08-pdi-1280-claro.png`.

**9 · Painel, "O que fazer" · etiqueta "Objetivo: …" pesada, repetida em toda linha**
- Onde: `styles.css:797` (`.pdi-chip { font-weight: var(--fw-semibold) }`).
- Como está: as 6 linhas do checklist terminam com a etiqueta em negrito, que pesa mais que o título da Ação, logo acima dela.
- Como deve ficar: `font-weight: var(--fw-regular);`. A cor e o fundo continuam iguais.
- Captura: `09-painel-1280-claro.png`.

**10 · Navegação, Painel e PDI · rótulos em maiúsculas espaçadas**
- Onde: `nav .gl` (`styles.css:136-137`), `.months .mn` (`:1382-1383`) e `.pdi-when` (`:557-558`).
- Como está: "REGISTROS", "CRESCIMENTO", "JAN", "CURTO PRAZO · ATÉ 6 MESES", em caixa alta com `letter-spacing` de 0,06 a 0,07em.
- Como deve ficar: "Registros", "Jan", "Curto prazo · até 6 meses", com o mesmo tamanho e a mesma cor.
  - `nav .gl` e `.pdi-when`: `text-transform: none; letter-spacing: 0;`
  - `.months .mn`: `text-transform: capitalize; letter-spacing: 0;`
  - O teste 403 compara o mês sem diferenciar maiúsculas, então continua passando.
  - Isto troca uma linha da tabela de Tipografia do SYSTEM. Se o usuário aprovar, eu atualizo o SYSTEM depois.
- Capturas: `10-painel-1280-claro.png`, `10-pdi-1280-escuro.png`.

**11 · Todas as telas · hover e gaveta com movimentos diferentes**
- Onde: `.rec` (`styles.css:98`) faz a cor surgir em 200 ms com curva `ease`. A seta (`.pdi-chev`, `:1155`) usa 180 ms e `--ease-card`. Os outros botões trocam de cor de uma vez. A gaveta (`:257` e `:922`) usa `--ease`, e o cartão usa `--ease-card`.
- Como deve ficar: uma só curva e uma só duração para o hover.
  - Linha 98: `transition: background-color var(--dur-fade) var(--ease-card);`.
  - Regra nova para `nav a, .save, .lnk, .ghost, .danger, .pdi-btn, .pdi-add, .pdi-icon-btn, .x, .chip-x, .months .m, .year .yr button, .pdi-menu-list [role="menuitem"], .pdi-menu-list [role="menuitemradio"]`: `transition: background-color var(--dur-fade) var(--ease-card), border-color var(--dur-fade) var(--ease-card), color var(--dur-fade) var(--ease-card);`.
  - Linhas 257 e 922: troque `var(--ease)` por `var(--ease-card)`. A duração continua `--dur`.
  - Nada se move. A troca de Tema e o "reduzir movimento" continuam valendo.
- Captura: `11-entregas-1280-claro.png`. Por ser movimento, compare ao vivo.

**12 · Preparar 1:1 · a fala do Feedback em itálico, só nesta tela**
- Onde: `styles.css:1773` (`.prep-said { font: italic var(--fs-16) / var(--lh-quote) var(--serif) }`).
- Como está: no Painel ("Feedbacks recentes") e na lista de Feedbacks, a fala aparece em texto normal entre aspas. No Preparar 1:1 ela aparece em itálico serifado.
- Como deve ficar: igual às outras telas: `font: var(--fs-16) / var(--lh-quote) var(--sans);`.
- Captura: `12-preparar-1280-claro.png`.

## Decisões do usuário (2026-12-16)
- Aprovados os itens 1 a 12, sem cortes.
- Aprovada também a sugestão 1 (vira o item 13): **13 · Todas as telas · cabeçalho** · tirar " · aconteceu algo hoje? Registre agora." e deixar só a data (ex.: "Quarta-feira, 16 de dezembro de 2026"). Só o texto sai; data, posição e estilo continuam.
- Sugestões 2 a 9: não aprovadas agora.

## Sugestões, fora deste pedido
Mudam texto, comportamento, estrutura ou uma regra do SYSTEM. Por isso dependem de decisão do usuário.
1. **Cabeçalho:** "· aconteceu algo hoje? Registre agora." é um convite repetido em toda tela. Poderia ficar só a data. É um texto de produto (princípio 1 do SYSTEM).
2. **Etiquetas:** "Elogio" aparece em terracota e "Ponto de melhoria" em tinta, os dois como texto. O SYSTEM pede selos `--ok`/`--ok-w` e `--warn`/`--warn-w`. O mesmo vale para "Concluído".
3. **Métrica:** na lista de Entregas ela é um texto pequeno; no Preparar 1:1 é um selo serifado. Igualar pede separar as métricas por linha, o que muda a estrutura.
4. **Feedback sem título:** a fala vira o título do cartão, em serifa negrito e maior que a fala de um Feedback com título.
5. **Erro na gaveta:** "Escreva um título para a Entrega." aparece abaixo de "Quer contar mais?", longe do campo. O SYSTEM pede o erro logo abaixo do campo obrigatório.
6. **Celular:** o seletor Curto | Médio | Longo do Painel fica com 36 a 42 px por botão, e a navegação ocupa 4 linhas, com "Lixeira" sozinha.
7. **Ícones:** os de texto (×, ‹ ›, ←, →, +) convivem com os desenhados. Trocar todos seria um conjunto de ícones novo.
8. **Escala de espaço:** o SYSTEM tem passos de 2 px (6, 10, 14, 18, 22), fora da grade de 4 px. Mudar a escala mexe em todas as telas.
9. **Exemplos dos campos:** terminam sem "…" ("Ex.: Cortou o tempo de deploy pela metade").
