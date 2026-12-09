# Revisão da variante C · acessibilidade, consistência e gráficos

Data: 2026-12-09 · Arquivo revisado: `docs/design/prototypes/C/index.html`
Regra seguida: só foram corrigidos problemas **sem mudança de aparência**. O que mudaria a aparência está em "Sugestões" e **não foi aplicado**.

## Skills usadas

| Skill | Rodou? | O que fez |
|---|---|---|
| web-design-guidelines | Sim | Revisão do protótipo C contra as regras da skill (cópia local das Web Interface Guidelines da Vercel). |
| ui-design-system | Sim, com falha no script | O gerador de tokens da skill tem um erro de sintaxe e não roda (texto `'#FBB` quebrado em duas linhas). Rodei uma cópia corrigida fora do projeto: gerou paleta genérica (Helvetica, cinzas e cores de estado padrão) que não bate com o visual aprovado. Usei a estrutura dela e os valores reais da C em `tokens.css`. |
| dataviz | Sim | Revisão da barra do PDI e do resumo mensal; validador de paleta rodado em `#2f6b45` e `#b5532c`. |

## Corrigido (sem mudança visual)

Prova: fotos de tela antes e depois (Painel, PDI e gaveta; 1280px e 390px) comparadas pixel a pixel. Diferença zero, exceto o cursor de texto piscando no campo da gaveta.

1. Link "Pular para o conteúdo", que só aparece com o foco do teclado.
2. Gaveta fechada fora do Tab e do leitor de tela (`inert`). Com a gaveta aberta, o resto da página fica `inert`. Testado no navegador: Tab circula só dentro da gaveta, e Esc devolve o foco a "+ Registrar".
3. `overscroll-behavior: contain` na rolagem da gaveta.
4. Cartão do mês: `<div>` dentro de `<button>` (HTML inválido) trocado por `<span>` em bloco.
5. Anel de foco do seletor Curto | Médio | Longo e da situação da Ação: ficava cortado pelo grupo arredondado, agora fica por dentro do botão.
6. `name` em todos os campos do formulário.
7. `touch-action: manipulation` em botões, para o toque no celular não esperar o zoom.
8. `<meta name="theme-color">` com a cor do fundo.
9. Cores soltas viraram tokens com o mesmo valor (`--field-line`, `--line-hover`, `--track`, `--err`, `--note-bg`, `--note-ink`, `--scrim`, `--white`).
10. Textos escondidos para leitor de tela passaram a usar a classe `.sr`, sem estilo inline repetido.

## Testado e desfeito

- **Animar a barra com `transform` em vez de `width`:** mudava 1 coluna de pixels na ponta da barra. Voltei para `width`.
- **"…" no fim dos textos de exemplo dos campos** (regra da skill): é texto visível, então voltei. Está na sugestão S7.

## Sugestões (mudariam a aparência · NÃO aplicadas)

| # | O quê | Por quê | Fonte |
|---|---|---|---|
| S1 | Mês sem registros: trocar `opacity: .75` por texto "0 registros" na cor normal e borda tracejada `--line-hover` | Com a opacidade, o texto `--muted` cai para **3,44:1** (abaixo de 4,5:1) e a marca "mês atual" para 3,16:1. Hoje não aparece porque os dados de exemplo não têm mês vazio, mas vai aparecer no app real. **Prioridade alta.** **RESOLVIDA no M1:** aplicada no protótipo C e no SYSTEM.md (veja com "Ver tudo vazio"). | web-design-guidelines + cálculo |
| S2 | Trilho da barra do PDI em verde claro (`--ok-w` `#e5f1e8`) em vez de bege (`--track`) | A skill dataviz pede o trilho num tom mais claro da mesma cor do preenchimento, para a barra ser lida como uma peça só. Contraste do verde sobre o trilho atual: 5,13:1, então isto não é problema de acessibilidade. | dataviz |
| S3 | Estado de hover nos botões de segmento (prazo do PDI, situação da Ação), nos tipos de registro, em ‹ › do ano e em "+ Nova Ação do PDI" | Hoje só o cursor muda. Sugestão: fundo `--acc-w` no hover, igual ao da navegação. | web-design-guidelines |
| S4 | Botão de ano desabilitado (› em 2026) com aparência de desabilitado (texto `--muted`, cursor padrão) | Hoje parece clicável, mas não faz nada. | web-design-guidelines |
| S5 | × das etiquetas de ferramenta com área de toque de 24px ou mais | Hoje tem cerca de 20px de largura. | web-design-guidelines |
| S6 | Mini barra por mês no resumo mensal (uma barra fina em `--ok`, proporcional ao total) | Ajuda a ver o ritmo do ano sem ler 12 números. O texto atual fica, e já serve como tabela para leitor de tela. | dataviz |
| S7 | "…" no fim dos textos de exemplo dos campos | Convenção de que o campo espera o texto da pessoa. | web-design-guidelines |
| S8 | `text-wrap: balance` nos títulos | Evita uma palavra sozinha na última linha. Muda a quebra só em telas estreitas. | web-design-guidelines |

## Decisões conscientes (ficam como estão)

- **Números dos contadores em serifa (Georgia):** a dataviz pede a mesma fonte sem serifa do resto. Mantive a serifa, que é parte do visual aprovado ("gostei das cores" / estilo diário).
- **`tabular-nums` nos números grandes:** a web-design-guidelines sugere, mas a dataviz diz para não usar em número grande e solto, porque fica espaçado. Fica sem; usar só em tabelas.
- **Terracota e verde nunca como duas séries do mesmo gráfico:** o validador da dataviz reprovou o par para daltonismo (protanopia ΔE 3,2, mínimo 8). Hoje eles não aparecem como séries de um gráfico. Se algum gráfico futuro comparar duas séries, pedir paleta ao Designer.

## Para o FullStack (app real, não o protótipo)

- Datas e números com `Intl.DateTimeFormat('pt-BR')` / `Intl.NumberFormat('pt-BR')`, nada fixo no código.
- Avisar antes de sair ou fechar a aba com a gaveta preenchida e não salva.
- `translate="no"` em nomes de ferramentas e linguagens.
- Importar `docs/design/tokens.css` e não escrever cores ou medidas soltas.
