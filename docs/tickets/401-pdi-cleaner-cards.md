# 401 · PDI mais limpo: Ação recolhível e menu de 3 pontinhos
Marco: 3 (ajustes) · Rótulo: AFK · Bloqueado por: nada · Risco: não

## Resultado para o usuário
Na tela PDI, cada Ação aparece fechada (só título e setinha). Objetivo e Ação ganham um menu de 3 pontinhos com Editar e Excluir.

Pedido, nas palavras do usuário (2026-12-10): "cada box da ação deve ter um seta no canto superior direito para conseguir expandir ou retrair, na parte retraída vai ficar apenas o titulo e a setinha no lado direito [...] ele expande para ficar como esta agora mostrando opções de status e prazo." / "Dentro da box do objetivo eu quero que tire o botao de editar e apagar. No canto superior direito do objetivo vai ter 3 pontinhos [...] editar e excluir, quero que essa mesma logica seja utilizada na box das ações." / "Não precisa colocar em baixo do titulo de cada objetivo do PDI a qual objetivo a ação do PDI pertence."

## Critérios de aceite
1. Dado a tela PDI aberta, então cada cartão de Ação está recolhido: só o título e a seta no canto superior direito.
2. Quando clico na seta ou no título, então o cartão abre e mostra o prazo (com "Atrasada", se for o caso) e o seletor de situação, como hoje. Clicar de novo recolhe. A seta indica o estado (`aria-expanded`).
3. Dado um cartão de Objetivo, então não há botões "Editar" nem "Apagar" soltos: há um botão de 3 pontinhos no canto superior direito, e o menu dele tem "Editar" e "Excluir".
4. Dado um cartão de Ação **aberto**, então há o mesmo botão de 3 pontinhos no canto superior direito (ao lado da seta), com "Editar" e "Excluir", e sem os botões antigos. Recolhido, não aparece.
5. "Editar" e "Excluir" fazem o mesmo que os botões de hoje (formulário no lugar; confirmação e Lixeira). Os textos da confirmação, dos avisos e da Lixeira não mudam.
6. Na tela PDI não aparece mais a etiqueta "Objetivo: nome" nas Ações. No Painel ("O que fazer") ela **continua**.
7. Menu: abre com clique, Enter ou Espaço; fecha com Esc, clique fora ou ao escolher; só um aberto por vez; Esc ou "Cancelar" devolvem o foco aos 3 pontinhos. Não é cortado pela borda do cartão.
8. O cartão que está aberto continua aberto depois de mudar a situação ou salvar a edição. Ação nova nasce recolhida; o foco depois de criar vai para um controle visível.
9. Em 390 px não há rolagem lateral; seta, 3 pontinhos e itens do menu têm 44 px.

## Riscos e cuidados
Não toca em dados reais, cópias, Docker, IA nem migração. Só tela.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Testes de tela antigos que clicam em "Editar"/"Apagar" ou leem a etiqueta no PDI precisam ser ajustados (abrir cartão e menu), **sem afrouxar** o que eles conferem.

## Decisões já tomadas (PM)
- Sem Designer: ajuste pequeno, segue `docs/design/SYSTEM.md` (mesmas cores e tokens). Onde este ticket divergir das seções 5 e 10, vale o ticket; atualize essas linhas.
- Nomes acessíveis: "Opções do Objetivo X" e "Opções da Ação X".
- Ação atrasada recolhida mantém a borda vermelha à esquerda, com "Atrasada" só para leitor de tela.
- O estado aberto/recolhido não precisa ser lembrado ao recarregar a página.
- O recolher do cartão de Objetivo continua como está.

## O que ler
docs/TEAM.md, este ticket, docs/design/SYSTEM.md (seções 5, 8 e 10). Técnicos: `src/web/Pdi.tsx`, `src/web/ConfirmDelete.tsx`, `src/web/styles.css`, `tests/e2e/pdi-compat.ts` e os testes de tela `102-*`, `103-*`, `301-*`, `302-*`.

## Onde testar (costuras)
Tela (E2E_PORT da delegação): recolher/abrir; menu com mouse e teclado; editar e excluir pelo menu; foco; 390 px; Painel com a etiqueta.

## Fora de escopo
Mudar dados ou API; mudar o Painel; "Abrir/Recolher todos"; menu de 3 pontinhos em outras telas (Entregas, Feedbacks, Cursos, Resultados).
