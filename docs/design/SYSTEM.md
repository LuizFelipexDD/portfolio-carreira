# Sistema de design · Portfólio de Carreira

Base: variante **C · Diário guiado**, escolhida pelo usuário em 2026-12-09 ("gostei das cores").
Referência viva: `docs/design/prototypes/C/index.html`. Em caso de dúvida, o protótipo manda no visual; este arquivo manda nas regras.

**Tokens prontos para código: [`docs/design/tokens.css`](tokens.css).** Cores, fontes, tamanhos, espaçamento, raios, sombras, áreas de toque, layout, movimento e breakpoints como variáveis CSS (`var(--acc)`, `var(--sp-12)`…). O FullStack importa esse arquivo e não escreve cor ou medida solta no código. O protótipo C usa os mesmos nomes no seu `:root`.

Princípios:
1. **Registrar em menos de 2 minutos.** O botão "Novo registro" aparece em toda tela e pede só título e data.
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
| `--acc` | `#b5532c` | Ação principal ("Novo registro", "Salvar"), anel de foco |
| `--acc-d` | `#8f3f1f` | Hover da ação principal, links de "Ver todos →", rótulo de prazo do PDI |
| `--acc-w` | `#f8e7dc` | Fundo de etiqueta e hover suave |
| `--ok` | `#2f6b45` | Barras de progresso, checkbox marcado, texto de Elogio |
| `--ok-w` | `#e5f1e8` | Fundo da etiqueta Elogio |
| `--warn` | `#8a5a00` | Texto de Ponto de melhoria |
| `--warn-w` | `#fbefd6` | Fundo da etiqueta Ponto de melhoria |
| `--track` | `#efe6d8` | Parte vazia das barras de progresso |
| `--field-line` | `#d6cab8` | Bordas de campos e seletores segmentados |
| `--err` | `#a1281b` | Mensagens de erro; etiqueta "Atrasada"; botão "Apagar"; "sai de vez" com 3 dias ou menos |
| `--err-w` | `#fbe4e0` | Fundo da etiqueta "Atrasada" (M1) |
| `--line-hover` | `#cdbfa9` | Borda no hover do mês; borda tracejada de "+ Novo Objetivo" e "+ Ação neste Objetivo" |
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
| "Atrasada" (`--err` sobre `--err-w`) | 6,09 |
| branco sobre `--err` (botão "Apagar" da confirmação) | 7,41 |
| `--err` sobre `--white` / `--bg` (botão "Apagar" da lista, data atrasada no checklist) | 7,41 / 6,70 |
| etiqueta de tipo (`--ink` sobre `--track`) | 12,14 |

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
| Rótulo (grupo da navegação, prazo do PDI, mês) | 12px, só a primeira letra maiúscula ("Registros", "Curto prazo · até 6 meses", "Jan"), sem espaçamento extra (polimento, 2026-12-16) |

Feedback citado: itálico serifado 16px, entre aspas curvas.

## 3. Espaçamento e forma

- Escala: **4 · 6 · 8 · 10 · 12 · 14 · 18 · 22 · 24 · 28 · 32 px**.
- Largura máxima do conteúdo: 1180px, margem lateral de 24px (14px no celular).
- Espaço entre blocos do Painel: 28–32px. Entre cartões: 12px (meses) e 18px (PDI).
- Raios: campos 10px · cartões de mês e de Ação 12–14px · cartões grandes 16px · botões, etiquetas e seletores 999px (pílula).
- Sombra: só no botão principal (`0 2px 0 --acc-d`), na gaveta **aberta** e na caixa de confirmação. **Gaveta fechada não tem sombra** (`box-shadow: none`), senão ela vaza na borda direita da tela (decisão M1). O resto usa borda `--line`.
- Alvos de toque: botão principal com no mínimo 48px de altura, demais itens clicáveis com no mínimo 32px. Botão fechar com 44×44px.

## 4. Layout e responsividade

| Área | Computador (> 1000px) | Tablet (601–1000px) | Celular (≤ 600px) |
|---|---|---|---|
| Cabeçalho | Marca à esquerda, "Novo registro" à direita | igual | "Novo registro" ocupa a largura toda |
| Navegação | Uma linha com grupos: Painel, PDI · REGISTROS · CRESCIMENTO · Lixeira | quebra em linhas | quebra em linhas |
| Contadores | 4 colunas numa faixa só | 2×2 | 2×2 |
| Painel | Meses (4 colunas) + lateral de 340px | lateral vai para baixo | meses em 3 colunas |
| PDI | 3 colunas (curto, médio, longo) | 1 coluna | 1 coluna |
| Gaveta de registro | 560px à direita | igual | tela inteira |
| Entregas e Lixeira | lista com os botões à direita de cada item | igual | botões descem para baixo do título |
| Confirmação de apagar | caixa de 440px no centro | igual | caixa na largura da tela, botões dividem a linha |

O celular está fora da primeira versão (PROJECT.md), mas a tela não pode quebrar numa janela estreita.

## 5. Componentes

### Botão principal "Novo registro" (M3, troca do "+ Registrar")
- Pílula `--acc`, texto branco 16px 600, altura 48px (`--hit-rec`), sem sombra dura. À esquerda um disco branco de 32px com "+" em `--acc-d` (`aria-hidden`); o nome acessível é só "Novo registro". Fica sempre no cabeçalho e abre a gaveta de tipos (Entrega, Feedback, Curso, Resultado).
- Estados: normal; hover `--acc-d`; **foco** com anel `--focus-ring` deslocado 3px (fora do botão, então vale também em celular); **ativo** `--acc-d` com sombra interna `inset 0 2px 0 rgba(0,0,0,.22)`. Contraste branco/`--acc` 4,95; "+" `--acc-d`/branco 7,13+. Celular: largura toda, 48px (acima dos 44px mínimos).
- Variante de salvar: "Salvar Entrega" (48px). Textos de vazio que citavam "+ Registrar" passam a dizer "Use Novo registro para guardar a primeira."

### Navegação
- Links em pílula. O item ativo fica com fundo `--ink` e texto branco, e tem `aria-current="page"`.
- Os rótulos de grupo (REGISTROS, CRESCIMENTO) não são clicáveis.

### Contador do Painel
- Faixa única `--paper` com 4 células separadas por borda.
- Número grande em serifa e legenda `--muted` abaixo ("Entregas registradas em 2026").
- O contador de Entregas segue o ano escolhido no Painel. **M2:** "Feedbacks registrados" e "Cursos concluídos" contam tudo, sem filtro de ano (decisão do PM no M2), e deixam de mostrar "—"; com zero, mostram "0".

### Contador "Progresso do PDI" (ajustado a pedido do usuário em 2026-12-09)
- Mostra o % do prazo escolhido e, ao lado, "N de M ações" em 14px `--muted`.
- Legenda: "Progresso do PDI · curto prazo" (ou médio, ou longo).
- **Barra horizontal**: 10px de altura, trilho `#efe6d8`, preenchimento `--ok`, cantos de pílula, `role="progressbar"` com `aria-valuenow`.
- **Seletor de prazo**: 3 botões "Curto | Médio | Longo", com `aria-label` "Curto prazo", "Médio prazo" e "Longo prazo" e `aria-pressed`. Abre sempre em **Curto prazo** (decisão do PM).
- O % conta só as Ações daquele prazo: feitas ÷ total do bloco. Marcar uma Ação no checklist atualiza a barra na hora.
- **Prazo sem Ações:** o número vira "—", a barra some e no lugar dela aparece o link "Nenhuma Ação neste prazo · Abrir o PDI →". O seletor continua visível.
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
- Mês sem registro: "0 registros" e **borda tracejada `--line-hover`**, com o texto na cor normal. Sem opacidade (S1 resolvida no M1).
- Ticket 403 (decisões do Fullstack):
  - Detalhe do mês: só leitura; cada linha tem etiqueta (Entrega, Resultado, Feedback, Curso), texto cortado em ~120 caracteres e data dd/mm/aaaa, mais novo primeiro. Mês vazio aberto: "Nada registrado neste mês.".
  - Seletor de ano ‹ › sem limite na tela (o servidor aceita 1900 a 9999). Trocar de ano fecha o mês aberto. No celular os botões ‹ › sobem para 44px (`--hit-md`).
  - Falha ao recarregar: os blocos ficam e aparece, acima deles, o texto "Não foi possível atualizar os meses. O que está na tela pode estar desatualizado." (texto simples, sem `role=alert`: o alerta do checklist já avisa); o ano mostrado não muda.
  - "Feedbacks recentes": etiqueta Elogio / Ponto de melhoria · data · quem deu (some se vazio), trecho em ~140 caracteres.

### Feedback na lista
- Etiqueta de tipo, com texto sempre escrito: "Elogio" (`--ok` / `--ok-w`) ou "Ponto de melhoria" (`--warn` / `--warn-w`).
- Depois vem a meta "data · de quem, contexto", a citação em itálico serifado e a Competência em `--muted`.

### Checklist "O que fazer" (lateral do Painel)
- Título "O que fazer". Mostra só Ações **não feitas**, do prazo mais próximo ao mais distante, até 6. Acima de 6: "Mostrando 6 de N Ações pendentes." Abaixo, o link "Abrir o PDI →".
- Checkbox de 22px na cor `--ok`, título da Ação e a meta "Curto prazo · até dd/mm/aaaa".
- **Ação atrasada** (prazo vencido e não Feita): etiqueta "Atrasada" antes da meta e a meta em `--err`. Ela aparece primeiro por ter o prazo mais antigo.
- Marcar: a Ação vira Feita, sai da lista, a barra sobe na hora, aparece o aviso "Ação “X” marcada como Feita." e o foco vai para a próxima caixa da lista.
- Vazio sem nenhuma Ação: "Seu PDI ainda não tem Ações. Abra o PDI e escreva a primeira." Tudo feito: "Nenhuma Ação pendente. Tudo em dia."

### Bloco do PDI (tela PDI, revisto no M1)
- Rótulo do prazo em maiúsculas `--acc-d` ("CURTO PRAZO · ATÉ 6 MESES"), objetivo em serifa 19px com o botão "Editar" ao lado, e "N de M ações feitas (x%)" com a barra de 6px.
- Subtítulo da tela: "x% concluído · da esquerda para a direita…". **Sem período do plano** e **sem Competência** na Ação (decisões do M1).
- **Objetivo editável no próprio bloco:** "Editar" troca o título por um campo de texto com "Cancelar" e "Salvar objetivo". Sem objetivo: a pergunta "Onde você quer chegar em até 6 meses?" e o botão tracejado "+ Escrever o objetivo".
- **Cartão de Ação (401):** começa recolhido, só com o título e a seta no canto superior direito (título e seta são um botão com `aria-expanded`, 44px). Aberto mostra "Prazo: dd/mm/aaaa", o seletor de situação e o menu de 3 pontinhos à esquerda da seta. Desde o 501, a seta fica fixa e só gira, e o miolo anima (ver seção 11 e `M5-card.md`). Continua aberto depois de mudar a situação ou salvar; Ação nova nasce recolhida, com o foco no título. Ordenado por prazo.
- **Menu de 3 pontinhos (401, Objetivo e Ação; 502, também nas listas de Entregas, Feedbacks, Resultados e Cursos):** botão "⋯" de 44px no canto superior direito, nome "Opções do Objetivo X" / "Opções da Ação X" / "Opções da Entrega X" / "Opções do Feedback X" / "Opções do Resultado X" / "Opções do Curso X". Itens "Editar" e "Excluir" (`role=menuitem`, 44px, Excluir em `--err`). Abre com clique, Enter ou Espaço (foco no 1º item, setas navegam); fecha com Esc (foco volta aos pontinhos), clique ou foco fora e ao escolher; um aberto por vez. Excluir abre a Confirmação de apagar; ao fechá-la, o foco volta aos pontinhos.
- **Ação atrasada:** borda esquerda de 4px `--err` e etiqueta "Atrasada" ao lado do prazo (nunca só a cor). Recolhida: mantém a borda, e "Atrasada" fica só para leitor de tela.
- **Criar e editar Ação:** formulário no lugar do cartão, com "Ação" e "Prazo" (os dois obrigatórios), "Cancelar" e "Adicionar Ação" / "Salvar Ação". Erros: "Escreva um título para a Ação." e "Escolha o prazo.". Nova Ação nasce como A fazer.
- Salvar Ação editada: aviso "Ação atualizada.", sem o título.
- Apagar Ação usa a Confirmação de apagar. Depois o foco vai para "+ Ação neste Objetivo" do mesmo Objetivo (402).
- Bloco sem Ações: "Nenhuma Ação ainda. O que você vai fazer para chegar lá?" e, sem barra, o botão "+ Ação neste Objetivo". PDI todo vazio: o subtítulo vira "Comece escrevendo onde você quer chegar em cada prazo. Depois, as Ações para chegar lá."

### Botão secundário (pílula com contorno)
- "Editar", "Apagar", "Restaurar" e "Cancelar". Fundo branco, borda `--field-line`, texto 14px, altura mínima 36px (32px dentro do cartão de Ação). Hover: fundo `--acc-w`.
- "Apagar" usa texto `--err`. O nome acessível repete o item: "Restaurar X" (começa pela palavra visível). Nas listas de registros e no PDI, Editar e Excluir ficam no Menu de 3 pontinhos (502).

### Lista de Entregas (tela Entregas)
- Título "Entregas" e "N Entregas · da mais recente para a mais antiga". Agrupada por mês ("dezembro de 2026", h2), cada grupo num cartão `--paper`.
- Linha: dia "07/12" em serifa `--muted`, título 17px 600, ferramentas em meta, e no canto superior direito o Menu de 3 pontinhos com "Editar" e "Excluir" (502).
- **Editar** abre a mesma gaveta já preenchida, com o título "Editar Entrega", sem o seletor de tipo, sem o relógio e com o botão "Salvar alterações". Aviso: "Entrega atualizada." (sem o título; o item já aparece na lista) e o foco volta aos 3 pontinhos dela.
- Vazio: "Nenhuma Entrega ainda. Use Novo registro para guardar a primeira." em caixa tracejada.

### Confirmação de apagar
- Caixa `--paper` de 440px no centro, fundo escurecido, `role="alertdialog"`, `aria-modal`, rótulo e descrição ligados.
- Título "Apagar a Entrega?" ou "Apagar a Ação do PDI?". Texto: "“X” vai para a Lixeira por 30 dias. Lá você pode restaurar."
- Botões "Cancelar" (contorno, **recebe o foco**) e "Apagar" (fundo `--err`, texto branco, 48px). Esc, "Cancelar" ou clique fora fecham sem mudar nada.
- Depois de apagar: aviso "Entrega apagada." ou "Ação apagada.", sem o título (a confirmação já disse que vai para a Lixeira por 30 dias), e o foco vai para o item seguinte da lista (nas listas de registros, os 3 pontinhos dele). Cancelar devolve o foco aos 3 pontinhos de origem.

### Lixeira (tela nova do M1)
- Título "Lixeira" e "O que você apaga fica aqui por 30 dias. Depois disso sai de vez, sozinho."
- Um cartão `--paper` com os itens, do apagado mais recente ao mais antigo. Cada item: etiqueta de tipo neutra ("Entrega" ou "Ação do PDI · Curto prazo", `--ink` sobre `--track`), título, "Apagada em dd/mm/aaaa · sai de vez em N dias" e o botão "Restaurar".
- Com 3 dias ou menos, "sai de vez em N dias" (ou "sai de vez amanhã") fica em `--err` e negrito.
- Restaurar: o item volta ao lugar de origem (Ação volta ao seu bloco), aviso com o tipo certo e sem o título: "Entrega restaurada." ou "Ação restaurada." e foco no próximo "Restaurar".
- Vazio: "A Lixeira está vazia. Quando você apagar uma Entrega ou uma Ação do PDI, ela fica aqui por 30 dias e pode ser restaurada."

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

1. Todo registro começa no **"Novo registro"**, de qualquer tela, e abre a gaveta com o foco no primeiro campo.
2. **Primeiro os obrigatórios**, em forma de pergunta ("O que você entregou?", "Quando?"). A data já vem com hoje.
3. **Opcionais recolhidos**, cada um num `<details>` com o nome do campo do Brief. O usuário abre só o que quiser.
4. **Salvar sempre visível** no rodapé da gaveta. Ctrl+Enter também salva.
5. **Erro**: mensagem em texto logo abaixo dos obrigatórios ("Escreva um título para a Entrega."), com o foco levado ao campo. Nada é apagado.
6. **Sucesso**: a gaveta fecha, o Painel se atualiza e aparece o aviso com o tempo gasto.
7. **Etiquetas** de Ferramentas e linguagens criam Competência técnica nova quando não existem (decisão do Brief).
8. **Editar** usa a mesma gaveta preenchida (ver Lista de Entregas). **Apagar** sempre passa pela Confirmação de apagar e manda para a Lixeira.

## 7. Estados

| Estado | Como aparece |
|---|---|
| Vazio | Texto em `--muted` que convida a registrar (ex.: "Nenhuma Entrega em março. Use Novo registro."). Mês vazio mostra "0 registros". |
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
- **Gaveta de registro:** fechada, fica `inert` (fora do Tab e do leitor de tela). Aberta, o resto da página fica `inert`, o foco vai para o título e volta para "Novo registro" ao fechar (Esc, × ou clique fora). A rolagem da gaveta não vaza para a página (`overscroll-behavior: contain`).
- **Foco em grupos arredondados** (seletor Curto | Médio | Longo, situação da Ação): o anel fica por dentro do botão (`outline-offset: -3px`), porque o grupo corta o que passa da borda.
- **HTML válido:** nada de `<div>` dentro de `<button>` (o cartão do mês usa `<span>` em bloco).
- Todo campo tem `name` e `label`; botões com `touch-action: manipulation`; `<meta name="theme-color" content="#f7f3ec">`.
- **Mês sem registros:** sem opacidade; borda tracejada e "0 registros" (S1 resolvida no M1).
- **Foco depois de uma ação:** ao apagar, restaurar, marcar ou salvar, o foco vai para o item seguinte (ou para o título da tela, se a lista ficou vazia). Nunca deixar o foco no `<body>`.
- **Confirmação de apagar:** abre com o foco em "Cancelar"; o resto da página fica `inert`, como na gaveta.
- **Números grandes** (contadores, total do mês) com algarismos proporcionais; `tabular-nums` só em colunas que precisam alinhar (tabelas).
- **No app real:** datas e números com `Intl.DateTimeFormat('pt-BR')` / `Intl.NumberFormat('pt-BR')`; avisar antes de sair com a gaveta preenchida e não salva; `translate="no"` em nomes de ferramentas (Python, AWS…).

## 9. Marco 2 · Feedbacks, Cursos e Resultados
Protótipo: `docs/design/prototypes/M2/index.html` (usa `tokens.css`; trocar de tela, abrir a gaveta, apagar e restaurar funcionam; botões no topo mostram Vazio e Falha ao recarregar). As três telas seguem a **Lista de Entregas**, a **Gaveta de registro**, a **Confirmação de apagar** e a **Lixeira**. Só o que é novo está abaixo.

### Navegação
Grupo REGISTROS: Entregas · Feedbacks · Resultados · Cursos. Título e subtítulo como Entregas: "N Feedbacks · da mais recente para a mais antiga". Vazio em caixa tracejada: "Nenhum Feedback ainda. Use Novo registro para guardar o primeiro." (igual para Curso e Resultado).

### Linha de lista de cada tipo (mesma grade das Entregas: dia, conteúdo e o Menu de 3 pontinhos)
- **Feedback:** dia · etiqueta "Elogio" ou "Ponto de melhoria" (já existentes) + meta "de Ana (gestora) · 1:1" (partes vazias somem) · citação serifada em itálico. Agrupado por mês.
- **Curso:** dia da conclusão ("—" se Em andamento) · nome 17px 600 · etiqueta de situação + meta "Instituição · 40 h" · "Aprendi: …" em meta, se houver. Etiqueta "Concluído" usa `--ok`/`--ok-w` (texto sempre escrito); "Em andamento" usa a etiqueta neutra (`--ink` sobre `--track`). Ordem: cartão "Em andamento" primeiro, depois "Concluídos · mês" do mais recente ao mais antigo (Em andamento não tem data).
- **Resultado:** dia · descrição 17px 600 + métrica em pílula `--acc-w`/`--acc-d` serifa 16px ("40%") · abaixo, as Entregas ligadas como etiquetas brancas com borda `--line` (só as não apagadas), ou "Sem Entrega ligada" em meta. Agrupado por mês.
- Nome acessível dos 3 pontinhos: "Opções do Feedback …", "Opções do Curso …", "Opções do Resultado …" (repetem o item; 502).

### Seletor de tipo e de situação (novo uso do Seletor segmentado)
- **Tipo do Feedback:** "Elogio | Ponto de melhoria", `aria-pressed`, abre em Elogio, sempre uma opção ativa. Pergunta: "Foi um Elogio ou um Ponto de melhoria?".
- **Situação do Curso:** "Em andamento | Concluído", abre em Em andamento. Só com "Concluído" aparece "Quando concluiu?"; ao voltar para Em andamento o campo some e a data é descartada ao salvar.
- **Contexto do Feedback:** "1:1 | Avaliação | Informal", dentro de "Quer contar mais?", **opcional**: tocar de novo na opção ativa limpa a escolha (texto de ajuda visível).

### Escolha múltipla de Entregas (Resultado)
Rótulo "Entregas ligadas · N ligadas" (contagem ao vivo, `role="group"`), campo "Buscar Entrega" e lista rolável (até 220px) com uma caixa de 22px `--ok` por Entrega, da mais recente à mais antiga, com a data à direita; linha com 44px de altura. Sem filtro de nome: "Nenhuma Entrega com esse nome." Sem nenhuma Entrega: "Você ainda não tem Entregas. Registre uma Entrega para ligar aqui." Ligar é opcional. Edição já vem marcada; desmarcar tudo é permitido.

### Gaveta: perguntas, obrigatórios e erros
| Tipo | Obrigatórios | Opcionais (em "Quer contar mais?") | Erros (texto abaixo do campo, foco nele, nada apagado) |
|---|---|---|---|
| Feedback | "Quando?" · "O que disseram?" | De quem? · Contexto | "Escolha a data do Feedback." · "Escreva o que foi dito." |
| Curso | "Qual é o nome do Curso?" · Situação | Instituição · Carga horária (horas, só número) · O que aprendi | "Escreva o nome do Curso." · "Use só números, ex.: 40." |
| Resultado | "Quando?" · "Qual foi o impacto?" | Número ou métrica · Entregas ligadas | "Escolha a data do Resultado." · "Descreva o impacto." |
Salvar: "Salvar Feedback" / "Salvar Curso" / "Salvar Resultado"; editar: "Editar …" e "Salvar alterações", sem seletor de tipo de registro.

### Avisos, apagar e Lixeira
- Salvar: "Feedback salvo em 48s". Editar: "Feedback atualizado." (Curso e Resultado, igual). Apagar: "Feedback apagado.", "Curso apagado.", "Resultado apagado." Confirmação: "Apagar o Feedback?" / "o Curso?" / "o Resultado?", mesmo texto de 30 dias e foco em "Cancelar".
- Lixeira: etiquetas neutras "Feedback", "Curso", "Resultado" (título = início do texto, nome do Curso ou descrição). Restaurar: "Feedback restaurado.", "Curso restaurado.", "Resultado restaurado." (Entrega e Ação seguem no feminino). Vazio: "…Quando você apagar uma Entrega, um Feedback, um Resultado, um Curso ou uma Ação do PDI, ele fica aqui por 30 dias e pode ser restaurado."
- **Entrega ligada a Resultado** (sugestão, o PM decide): a confirmação de apagar a Entrega acrescenta "Ela está ligada a N Resultados; eles continuam, sem mostrar esta Entrega." (N vem do core).

### Falha ao recarregar (todas as listas e o Checklist)
Faixa `--err-w` com texto `--err` e `role="alert"`: "Não foi possível atualizar a lista. O que está na tela continua valendo." + botão "Tentar de novo". A lista e o foco ficam onde estavam; ao dar certo: aviso "Lista atualizada."

### Celular e foco (M2)
Linha em 2 colunas, botões abaixo do texto, gaveta e confirmação em tela cheia/largura toda (ver protótipo M2). Foco: gaveta abre no 1º campo e devolve ao botão de origem; erro vai ao 1º campo ruim; apagar vai aos 3 pontinhos do próximo item; restaurar, ao próximo "Restaurar"; fundo `inert` com gaveta ou confirmação abertas.

## 10. Marco 3 · PDI com vários Objetivos
Protótipo: `docs/design/prototypes/M3/index.html` (botões no topo: PDI vazio, muitos Objetivos, celular 390 px). Os 3 prazos continuam lado a lado; só o miolo muda.
- **Cabeçalho do prazo:** rótulo, "N Objetivos · x de y ações feitas (z%)" e barra de 6px que **soma todos** os Objetivos. Com mais de 3 Objetivos aparecem "Abrir todos" e "Recolher todos".
- **Cartão de Objetivo** (`--bg` com borda `--line`, raio 14px): título serifa 18px que é um botão de recolher/abrir (`aria-expanded`, "+"/"−", 44px, anel por dentro), "x de y ações feitas (z%)", barra própria e o menu de 3 pontinhos com "Editar" e "Excluir" (401; nome acessível repete o Objetivo). Recolhido mostra só título e barra. Objetivo com Ações abre aberto; com mais de 3 no prazo, o usuário recolhe o que não precisa.
- **Identificador na Ação:** na tela PDI não aparece (401: a Ação já fica dentro do cartão do Objetivo). No Painel (checklist "O que fazer") a mesma etiqueta aparece abaixo da meta.
- **Criar:** "+ Novo Objetivo" (tracejado) abre formulário no lugar: campo "Objetivo" obrigatório, até 500 caracteres; erro "Escreva o Objetivo." Ação: só pelo "+ Ação neste Objetivo"; o formulário tem só Ação e Prazo, e a Ação fica naquele Objetivo (402). Prazo sem Objetivo não tem botão de Ação.
- **Apagar Objetivo:** "Apagar o Objetivo?" + "“X” vai para a Lixeira por 30 dias, junto com N Ações. Lá você pode restaurar." (sem "junto com" se N = 0). Aviso "Objetivo apagado."; Lixeira: etiqueta "Objetivo do PDI · Curto prazo". Foco como no padrão (próximo "Apagar" ou título).
- **Vazio:** prazo sem Objetivo: "Nenhum Objetivo ainda. Onde você quer chegar em até 6 meses?" (médio: "6 a 18 meses"; longo: "mais de 18 meses"). Objetivo sem Ação: "Nenhuma Ação neste Objetivo. O que você vai fazer para chegar lá?" Objetivo vindo da migração sem texto aparece como "Sem objetivo definido" e é editável.
- **Mover Ação entre Objetivos:** saiu da tela no 402 (o formulário não tem mais o campo "Objetivo"). Volta só se o usuário pedir.
- **Celular (390 px):** prazos, Objetivos e Ações em 1 coluna, sem rolagem lateral; botões de 44px; títulos longos quebram linha.

## 11. Marco 5 · Seta do cartão e animação (ticket 501)
Detalhe e passos: [`M5-card.md`](M5-card.md). Protótipo: `prototypes/M5/index.html`. **Substitui** a parte da seta do "Cartão de Ação (401)" na seção 5.
- **Seta:** SVG de traço 2px, 20px (`--chev-icon`), num alvo de 44px, `--muted` (hover `--acc-d` com círculo `--acc-w`; aberta `--ink`). Uma seta só que gira 180°; nada de ▾/▴.
- **Lugar fixo:** cabeçalho em 3 colunas `1fr · 44px · 44px` (título · 3 pontinhos · seta). A seta fica sempre na última; o espaço dos pontinhos é reservado também com o cartão recolhido, então o título nunca muda de largura.
- **Animação:** altura por `grid-template-rows` 0fr→1fr, opacidade e giro da seta. Abrir 260ms (`--dur-card`), fechar 200ms (`--dur-card-out`), curva `--ease-card`. O miolo fica montado e só sai do Tab depois de fechar (`visibility` com atraso, como a gaveta).
- **Reduzir movimento:** abre e fecha na hora, seta já virada.

## 12. Marco 5 · Tema escuro e seletor de Tema (ticket 503)
Detalhe: [`M5-theme.md`](M5-theme.md). Valores e contrastes: `tokens.css`, bloco `:root[data-theme="dark"]` ("papel à noite": marrom-carvão quente, terracota clara).
- **Seletor:** botão redondo de 44px no cabeçalho, à esquerda do "Novo registro" (no celular, na linha da marca). Ícone ☀/☾/◐ da escolha atual; nome "Tema: Automático". Abre o menu dos 3 pontinhos com "Automático (igual ao computador)", "Claro" e "Escuro" (`menuitemradio`).
- **Padrão:** Automático (segue o Windows). A escolha fica no navegador (chave `theme`; sem chave = Automático). Atributo `data-theme` no `<html>` posto por um script próprio no `<head>` antes do CSS, para não piscar.
- **Tokens novos (valem nos dois temas):** `--on-acc` (texto sobre `--acc`/`--err`), `--on-ink` (texto sobre `--ink`), `--rec-plus`, `--shadow-menu`, `color-scheme`. `--white` passa a significar "superfície de cima" (no escuro é `#2d2823`); **não use `--white` como cor de texto**.
- `<meta name="theme-color">`: `#f7f3ec` no claro, `#1c1916` no escuro (substitui o item da seção 8).

| Contraste no escuro | Razão |
|---|---|
| `--ink` sobre `--bg` / `--paper` / `--white` | 13,88 / 12,68 / 11,57 |
| `--muted` sobre `--bg` / `--paper` / `--white` | 7,41 / 6,77 / 6,18 |
| `--on-acc` sobre `--acc` (botão principal) / `--acc-d` (hover) | 6,39 / 8,92 |
| `--acc-d` sobre `--paper` / `--acc-w` (links, métrica) | 8,14 / 6,90 |
| `--acc` sobre `--paper` (foco, "· mês atual") | 5,84 |
| Elogio `--ok`/`--ok-w` · Ponto de melhoria `--warn`/`--warn-w` | 6,53 · 6,94 |
| Erro `--err` sobre `--paper` / `--err-w` (Atrasada, falha) | 6,61 / 5,95 |
| `--on-acc` sobre `--err` (botão "Excluir"/"Apagar") | 7,24 |
| barra `--ok` sobre `--track` · etiqueta neutra `--ink`/`--track` | 6,03 · 9,86 |
| `--on-ink` sobre `--ink` (aviso, segmento ativo) · `--paper` sobre `--ink` (item ativo da navegação) | 13,88 · 12,68 |
| borda de campo `--field-line` sobre `--white` · tracejado `--line-hover` sobre `--paper` | 3,03 · 3,14 |

## 13. Marco 6 · Competências, Avaliações e anexos (601 a 603)
Detalhe: [`M6.md`](M6.md). Protótipo: `prototypes/M6/index.html`. Sem token novo.
- **Navegação:** grupo CRESCIMENTO (Competências, Avaliações) entre REGISTROS e Lixeira.
- **Seletor de tipo (6 tipos):** grade de 3 colunas, botões em pílula de 44px, `aria-pressed`. Substitui a pílula única na gaveta.
- **Etiquetas "Competências":** o componente "Etiquetas" da seção 5, com `datalist`; texto não confirmado entra ao sair do campo e ao salvar.
- **Anexo:** nome · tamanho + botões secundários "Abrir", "Trocar", "Remover"; muda só ao salvar; erro em texto abaixo, `role="alert"`.
- **Nível da Competência:** sempre texto ("3 de 5" ou "sem nível").
