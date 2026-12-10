# M5 · Ticket 501 · Seta do cartão e animação de abrir/fechar

Vale para o **cartão de Ação** do PDI. O **cartão de Objetivo** hoje não recolhe no código (só tem os 3 pontinhos); se o PM decidir que ele volta a recolher, usa este mesmo padrão. Protótipo: `prototypes/M5/index.html`.

## Fluxo
1. Ação recolhida: título à esquerda, seta ⌄ no canto superior direito.
2. Clique no título ou na seta (ou Enter/Espaço com o foco nele): o miolo desce suave, a seta gira 180° e os 3 pontinhos aparecem **à esquerda da seta**. A seta não sai do lugar.
3. Clique de novo: o miolo sobe, a seta volta, os pontinhos somem. O título não muda de largura em nenhum momento.

## Wireframe (cabeçalho em 3 colunas fixas)
```
recolhida                                  aberta
┌────────────────────────────────┬──┬──┐   ┌────────────────────────────────┬──┬──┐
│ Estudar para a certificação    │  │ ⌄│   │ Estudar para a certificação    │⋯ │ ⌃│
└────────────────────────────────┴──┴──┘   ├────────────────────────────────┴──┴──┤
  coluna 1: título (1fr)  2: menu 44  3: seta 44  │ Prazo: 20/01/2027  [Atrasada]        │
                                           │ ( A fazer | Em andamento | Feita )   │
                                           └──────────────────────────────────────┘
```

## A seta (desenho)
- SVG em linha, 20×20 (`--chev-icon`), traço `--chev-stroke` (2px), pontas e cantos redondos, sem preenchimento: `M5 7.5 L10 12.5 L15 7.5`. `aria-hidden`, cor `currentColor`. Substitui os caracteres ▾/▴ (cada fonte desenha diferente).
- Fica num círculo de 44×44 (`--hit-md`). Cor `--muted`; ao passar o mouse no cabeçalho, círculo `--acc-w` e seta `--acc-d`; aberta, seta `--ink`.
- **Uma seta só**, sempre apontando para baixo no desenho; aberta = `rotate(180deg)`. Nada de trocar o ícone.

## Montagem (passos para o Fullstack, sem pulo)
1. O cabeçalho vira uma grade de 3 colunas: `minmax(0,1fr) 44px 44px`, alinhada no topo.
2. O botão de abrir (`aria-expanded`, `aria-controls`) **ocupa as 3 colunas** e tem a mesma grade por dentro: título na 1, nada na 2, a seta na 3. Assim título e seta são o mesmo botão e o foco envolve os dois.
3. Os 3 pontinhos ficam **por cima** da coluna 2 (mesma linha da grade, camada acima do botão). Com a Ação recolhida, o espaço continua reservado e o menu fica escondido (`visibility: hidden`, fora do Tab e do leitor de tela). Por isso o título nunca muda de largura.
4. O miolo (prazo, Atrasada, situação) **fica sempre montado** no DOM, dentro de um invólucro de altura animável: grade de 1 linha, `grid-template-rows: 0fr` recolhida e `1fr` aberta; o filho direto com `min-height: 0` e `overflow: hidden`. Espaçamento interno vai no filho (não no invólucro), senão sobra uma tira na altura 0.
5. Recolhida, o miolo fica `visibility: hidden` **com atraso igual à duração** (igual à gaveta, ticket 201): some do Tab e do leitor só quando termina de fechar. Aberta, `visible` na hora.
6. Mudar a situação ou salvar não reanima nada: o cartão segue aberto.

## Animação
| O quê | Abrir | Fechar |
|---|---|---|
| Altura do miolo (`grid-template-rows`) | `--dur-card` 260 ms | `--dur-card-out` 200 ms |
| Opacidade do miolo 0→1 e deslocamento −4px→0 | `--dur-fade` 180 ms, começa após 60 ms | 120 ms, sem atraso |
| Giro da seta 0→180° | 260 ms | 200 ms |
| Pontinhos: opacidade 0→1 | 180 ms | 120 ms |
Curva única `--ease-card` = `cubic-bezier(.2,.8,.2,1)`: começa rápido e pousa suave. Só se anima altura, opacidade e giro; nunca `height: auto` por script nem medir com JS.

**Reduzir movimento** (`prefers-reduced-motion: reduce`): sem transição de altura, deslocamento nem giro; o cartão abre e fecha na hora e a seta aparece já virada. Pode manter só a opacidade em 0 ms.

## Estados
- **Foco:** anel `--focus-ring` no botão inteiro (título + seta), deslocado `-3px` (por dentro do cartão). Pontinhos têm anel próprio.
- **Atrasada:** borda esquerda de 4px `--err` aberta ou fechada; recolhida, ", Atrasada" só para leitor de tela (já existe).
- **Título longo:** quebra em várias linhas na coluna 1; seta e pontinhos ficam alinhados à 1ª linha.
- Vazio, carregando e erro: não mudam (são do PDI, não do cartão).

## Celular
Igual. As 3 colunas cabem em 390 px (88 px para menu e seta); alvos de 44 px; o título quebra linha.
