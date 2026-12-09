# Sistema de design · Portfólio de Carreira

Base: variante **C · Diário guiado**, escolhida pelo usuário em 2026-12-09 ("gostei das cores").
Referência viva: `docs/design/prototypes/C/index.html`. Em caso de dúvida, o protótipo manda no visual; este arquivo manda nas regras.

**Tokens prontos para código: [`docs/design/tokens.css`](tokens.css).** Cores, fontes, tamanhos, espaçamento, raios, sombras, áreas de toque, layout, movimento e breakpoints como variáveis CSS (`var(--acc)`, `var(--sp-12)`…). O FullStack importa esse arquivo e não escreve cor ou medida solta no código. O protótipo C usa os mesmos nomes no seu `:root`.

Princípios:
1. **Registrar em menos de 2 minutos.** O botão "+ Registrar" aparece em toda tela e pede só título e data.
2. **Calmo e legível.** Fundo cor de papel, títulos com serifa, muito respiro. Nada pisca nem chama atenção sem motivo.
3. **Nunca depender só de cor.** Todo estado tem texto (ex.: "Elogio", "Feita", "obrigatório").
4. **Termos do `docs/GLOSSARY.md`** em todos os textos.

---

## 1. Cores

| Nome (token) | Valor | Uso |
|---|---|---|
| `--bg` | `#f7f3ec` | Fundo da página |
| `--paper` | `#fffdf9` | Cartões, blocos de mês, gaveta |
| `--white` | `#ffffff` | Campos de formulário, cartões de Ação do PDI |
| `--ink` | `#2a2622` | Texto principal; fundo do item ativo (navegação, seletores) |
| `--muted` | `#6b6259` | Texto secundário, datas, legendas |
| `--line` | `#e6ddd0` | Bordas e divisórias |
| `--acc` | `#b5532c` | Ação principal ("+ Registrar", "Salvar"), anel de foco |
| `--acc-d` | `#8f3f1f` | Hover da ação principal, links de "Ver todos →", rótulo de prazo do PDI |
| `--acc-w` | `#f8e7dc` | Fundo de etiqueta e hover suave |
| `--ok` | `#2f6b45` | Barras de progresso, checkbox marcado, texto de Elogio |
| `--ok-w` | `#e5f1e8` | Fundo da etiqueta Elogio |
| `--warn` | `#8a5a00` | Texto de Ponto de melhoria |
| `--warn-w` | `#fbefd6` | Fundo da etiqueta Ponto de melhoria |
| `--track` | `#efe6d8` | Parte vazia das barras de progresso |
| `--field-line` | `#d6cab8` | Bordas de campos e seletores segmentados |
| `--err` | `#a1281b` | Mensagens de erro |
| `--line-hover` | `#cdbfa9` | Borda no hover do mês; borda tracejada de "+ Nova Ação do PDI" |
| `--scrim` | `rgba(42,38,34,.35)` | Fundo escurecido atrás da gaveta |
| `--note-bg` / `--note-ink` | `#efe5d4` / `#5b4a2c` | Faixa "Dados de exemplo" (só em protótipo) |

Contraste medido (WCAG AA pede 4,5:1 para texto normal e 3:1 para elementos gráficos):

| Texto / fundo | Razão |
|---|---|
| `--ink` sobre `--bg` | 13,57 |
| `--muted` sobre `--bg` / `--paper` | 5,40 / 5,88 |
| branco sobre `--acc` (botão principal) | 4,95 |
| branco sobre `--ink` (item ativo) | 15,01 |
| `--acc-d` sobre `--paper` | 7,13 |
| Elogio (`--ok` sobre `--ok-w`) | 5,46 |
| Ponto de melhoria (`--warn` sobre `--warn-w`) | 5,20 |
| erro sobre `--paper` | 7,29 |
| barra `--ok` sobre trilho `#efe6d8` | 5,13 |

Regra: não use `--acc` como cor de texto pequeno em fundo `--acc-w`. Use `--acc-d`.

## 2. Tipografia

Só fontes do sistema, sem fonte baixada da internet.

| Papel | Fonte | Tamanho / peso |
|---|---|---|
| Títulos (marca, seção, objetivo do PDI, números grandes) | `Georgia, "Times New Roman", serif` | 600 |
| Texto | `"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif` | 400, 16px, altura de linha 1,55 |

| Elemento | Tamanho |
|---|---|
| Marca "Portfólio de Carreira" | 26px serifa |
| Título de seção (h2) | 20px serifa |
| Número do contador do Painel | 40px serifa (30px no celular) |
| Total do mês | 28px serifa |
| Pergunta do formulário ("O que você entregou?") | 18px serifa |
| Campo de título no registro | 19px |
| Texto | 16px |
| Secundário (meta) | 13px |
| Rótulo em caixa alta (grupo da navegação, prazo do PDI, mês) | 12–13px, maiúsculas, espaçamento 0,06–0,07em |

Feedback citado: itálico serifado 16px, entre aspas curvas.

## 3. Espaçamento e forma

- Escala: **4 · 6 · 8 · 10 · 12 · 14 · 18 · 22 · 24 · 28 · 32 px**.
- Largura máxima do conteúdo: 1180px, margem lateral de 24px (14px no celular).
- Espaço entre blocos do Painel: 28–32px. Entre cartões: 12px (meses) e 18px (PDI).
- Raios: campos 10px · cartões de mês e de Ação 12–14px · cartões grandes 16px · botões, etiquetas e seletores 999px (pílula).
- Sombra: só no botão principal (`0 2px 0 --acc-d`) e na gaveta. O resto usa borda `--line`.
- Alvos de toque: botão principal com no mínimo 48px de altura, demais itens clicáveis com no mínimo 32px. Botão fechar com 44×44px.

## 4. Layout e responsividade

| Área | Computador (> 1000px) | Tablet (601–1000px) | Celular (≤ 600px) |
|---|---|---|---|
| Cabeçalho | Marca à esquerda, "+ Registrar" à direita | igual | "+ Registrar" ocupa a largura toda |
| Navegação | Uma linha com grupos: Painel, PDI · REGISTROS · CRESCIMENTO · Lixeira | quebra em linhas | quebra em linhas |
| Contadores | 4 colunas numa faixa só | 2×2 | 2×2 |
| Painel | Meses (4 colunas) + lateral de 340px | lateral vai para baixo | meses em 3 colunas |
| PDI | 3 colunas (curto, médio, longo) | 1 coluna | 1 coluna |
| Gaveta de registro | 560px à direita | igual | tela inteira |

O celular está fora da primeira versão (PROJECT.md), mas a tela não pode quebrar numa janela estreita.

## 5. Componentes

### Botão principal "+ Registrar"
- Pílula `--acc`, texto branco 17px 600, altura mínima de 52px. Fica sempre no cabeçalho.
- Abre a gaveta de registro. Variante de salvar: "Salvar Entrega" (48px).

### Navegação
- Links em pílula. O item ativo fica com fundo `--ink` e texto branco, e tem `aria-current="page"`.
- Os rótulos de grupo (REGISTROS, CRESCIMENTO) não são clicáveis.

### Contador do Painel
- Faixa única `--paper` com 4 células separadas por borda.
- Número grande em serifa e legenda `--muted` abaixo ("Entregas registradas em 2026").
- Os contadores de Entregas, Feedbacks e Cursos concluídos seguem o ano escolhido no Painel.

### Contador "Progresso do PDI" (ajustado a pedido do usuário em 2026-12-09)
- Mostra o % do prazo escolhido e, ao lado, "N de M ações" em 14px `--muted`.
- Legenda: "Progresso do PDI · curto prazo" (ou médio, ou longo).
- **Barra horizontal**: 10px de altura, trilho `#efe6d8`, preenchimento `--ok`, cantos de pílula, `role="progressbar"` com `aria-valuenow`.
- **Seletor de prazo**: 3 botões "Curto | Médio | Longo", com `aria-label` "Curto prazo", "Médio prazo" e "Longo prazo" e `aria-pressed`. Abre sempre em **Curto prazo** (decisão do PM).
- O % conta só as Ações daquele prazo: feitas ÷ total do bloco. Marcar uma Ação no checklist atualiza a barra na hora.
- Não usar gráfico de pizza.

### Seletor segmentado (pílula)
- Usado no seletor de prazo do Painel e na situação da Ação do PDI ("A fazer | Em andamento | Feita").
- Borda `#d6cab8`, opção ativa com fundo `--ink` e texto branco, `aria-pressed`.

### Seletor de ano
- Botões redondos de 40px ‹ ›, com o ano em serifa 20px no meio.
- O botão fica desativado quando não há dados no ano vizinho.

### Bloco do mês
- Cartão `--paper`, raio 14px, mínimo de 112px de altura.
- Mostra o mês (em maiúsculas), o total em serifa ("9 registros") e o detalhe "x entregas · x resultados / x feedbacks · x cursos".
- O mês atual ganha o sufixo "· mês atual" em `--acc`.
- Ao clicar, abre embaixo o detalhe do mês. O mês ativo fica com borda `--acc` e `aria-pressed`.
- Mês sem registro: opacidade 0,75 e "0 registros".

### Feedback na lista
- Etiqueta de tipo, com texto sempre escrito: "Elogio" (`--ok` / `--ok-w`) ou "Ponto de melhoria" (`--warn` / `--warn-w`).
- Depois vem a meta "data · de quem, contexto", a citação em itálico serifado e a Competência em `--muted`.

### Checklist de Ações do PDI
- Checkbox de 22px na cor `--ok`, título da Ação e a meta "Curto prazo · até dd/mm/aaaa".
- Ação feita: texto riscado em `--muted`.

### Bloco do PDI (tela PDI)
- Rótulo do prazo em maiúsculas `--acc-d` ("CURTO PRAZO · ATÉ 6 MESES"), objetivo em serifa 19px e "N de M ações feitas (x%)".
- Barra de 6px e cartões de Ação com prazo, Competência ligada e seletor de situação.
- Ao final, o botão tracejado "+ Nova Ação do PDI".

### Gaveta de registro
- Painel à direita (560px), fundo escurecido atrás, `role="dialog"` e `aria-modal`.
- Fecha com Esc, com o × ou clicando fora, e devolve o foco a quem a abriu.
- Topo: seletor do que registrar (Entrega | Feedback | Curso | Resultado).
- Rodapé fixo: relógio "Tempo neste registro: m:ss · meta: menos de 2 min" e o botão Salvar.

### Campos
- Borda `#d6cab8`, raio 10px, fundo branco, padding 11×13px.
- Foco: contorno de 3px `--acc`, deslocado 3px.
- Pergunta acima do campo em serifa. Obrigatório indicado pela palavra "obrigatório" em `--acc-d`, não por asterisco.

### Seções opcionais recolhidas
- Usam `<details>` com "+" e "−", altura mínima de 48px.
- Quando têm conteúdo, mostram "· preenchido" em `--ok`.

### Etiquetas (Ferramentas e linguagens)
- Pílula `--acc-w` com texto `--acc-d` e botão × com rótulo "Remover X".
- Enter ou vírgula adiciona a etiqueta e Backspace com o campo vazio remove a última.
- Sugere as Competências técnicas já existentes.

### Aviso (toast)
- Pílula `--ink` com texto branco, centralizada embaixo, some em cerca de 3,5s e usa `role="status"`.
- Ex.: "Entrega “X” salva em 48s".

## 6. Padrões de registro (valem para Entrega, Feedback, Curso, Resultado…)

1. Todo registro começa no **"+ Registrar"**, de qualquer tela, e abre a gaveta com o foco no primeiro campo.
2. **Primeiro os obrigatórios**, em forma de pergunta ("O que você entregou?", "Quando?"). A data já vem com hoje.
3. **Opcionais recolhidos**, cada um num `<details>` com o nome do campo do Brief. O usuário abre só o que quiser.
4. **Salvar sempre visível** no rodapé da gaveta. Ctrl+Enter também salva.
5. **Erro**: mensagem em texto logo abaixo dos obrigatórios ("Escreva um título para a Entrega."), com o foco levado ao campo. Nada é apagado.
6. **Sucesso**: a gaveta fecha, o Painel se atualiza e aparece o aviso com o tempo gasto.
7. **Etiquetas** de Ferramentas e linguagens criam Competência técnica nova quando não existem (decisão do Brief).

## 7. Estados

| Estado | Como aparece |
|---|---|
| Vazio | Texto em `--muted` que convida a registrar (ex.: "Nenhuma Entrega em março. Use + Registrar."). Mês vazio mostra "0 registros". |
| Carregando | Os números dão lugar a blocos `--line` do mesmo tamanho. Nada de girador por menos de 1s. |
| Erro | Texto na cor de erro, junto ao lugar do problema, com o que fazer. Nunca só borda vermelha. |
| Sucesso | Aviso (toast) com o que foi salvo. |

## 8. Acessibilidade (checklist para o FullStack)

- Contraste dentro da tabela da seção 1. Não criar combinações novas sem medir.
- Tudo alcançável por teclado (Tab e Enter), com foco visível de 3px `--acc`.
- Botões de alternância com `aria-pressed`, barras com `role="progressbar"`, gaveta com `role="dialog"`.
- Respeitar `prefers-reduced-motion`: sem animação na gaveta nem nas barras.
- Rótulos de texto em todo ícone (×, ‹ ›).
- **Pular para o conteúdo:** primeiro Tab da página mostra o link "Pular para o conteúdo", que leva o foco ao `<main>` sem trocar a tela.
- **Gaveta de registro:** fechada, fica `inert` (fora do Tab e do leitor de tela). Aberta, o resto da página fica `inert`, o foco vai para o título e volta para "+ Registrar" ao fechar (Esc, × ou clique fora). A rolagem da gaveta não vaza para a página (`overscroll-behavior: contain`).
- **Foco em grupos arredondados** (seletor Curto | Médio | Longo, situação da Ação): o anel fica por dentro do botão (`outline-offset: -3px`), porque o grupo corta o que passa da borda.
- **HTML válido:** nada de `<div>` dentro de `<button>` (o cartão do mês usa `<span>` em bloco).
- Todo campo tem `name` e `label`; botões com `touch-action: manipulation`; `<meta name="theme-color" content="#f7f3ec">`.
- **Mês sem registros:** não usar opacidade para "apagar" o cartão. Com `opacity: .75` o texto `--muted` cai para 3,44:1 (abaixo de 4,5:1). Ver sugestão S1 em `docs/design/REVIEW-C.md`.
- **Números grandes** (contadores, total do mês) com algarismos proporcionais; `tabular-nums` só em colunas que precisam alinhar (tabelas).
- **No app real:** datas e números com `Intl.DateTimeFormat('pt-BR')` / `Intl.NumberFormat('pt-BR')`; avisar antes de sair com a gaveta preenchida e não salva; `translate="no"` em nomes de ferramentas (Python, AWS…).
