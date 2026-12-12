# 604 · A IA registra, edita, apaga e restaura
Marco: 6 · Trilha: completa (IA gravando dados reais) · Rótulo: AFK · Bloqueado por: 601, 602 · Risco: sim

## Resultado para o usuário
No Claude Code ou Claude Desktop, ele diz "registra que hoje entreguei X", "muda a data daquele Feedback", "apaga aquele Curso" ou "marca a Ação Y como feita", e o Claude faz. Apagar manda para a Lixeira e dá para restaurar (pela tela ou pela IA). Antes de gravar, o sistema guarda uma cópia de segurança. A IA também lê Competências e Avaliações.

## Critérios de aceite (Dado/Quando/Então)
1. Dado cada tipo da tela (Entrega, Feedback, Curso, Resultado, Competência, Avaliação, Objetivo e Ação do PDI), quando a IA registra, então o item existe na tela com os mesmos campos e regras (obrigatórios, tamanhos, datas) de quem registra pela tela.
2. Dado um item existente, quando a IA edita campos, então só esses campos mudam e as ligações (Resultado a Entregas, Competências) se mantêm.
3. Dado apagar pela IA, então o item vai para a Lixeira, nunca some de verdade, e a IA pode restaurá-lo. Não existe ferramenta de apagar de verdade.
4. Dado um erro de regra (ex.: data inválida, tipo errado, id que não existe), então a IA recebe mensagem clara em português e nada é gravado.
5. Dado gravações da IA, então existe uma cópia de segurança feita antes e as 30 cópias diárias do usuário continuam preservadas, mesmo se a IA gravar muitas vezes.
6. Dado listar, então a IA vê Competências e Avaliações (com nome e tipo do anexo), além do que já via; a Lixeira continua escondida.
7. Dado a descrição das ferramentas, então ela diz à IA para dizer ao usuário o que vai gravar e pedir confirmação antes de apagar; ferramentas que apagam são marcadas como destrutivas.
8. A IA não sobe anexos, não mexe em cópias de segurança e não altera nada fora do portfólio.
9. O guia de conexão (README) ganha 3 exemplos de pedido de gravação e o aviso de que apagar vai para a Lixeira.

## Riscos e cuidados
(Arquiteto: regra técnica — desenho das ferramentas de escrita, cópia antes sem gastar o limite de 30, validação igual à da tela, testes só em banco em memória ou `.tmp/`, nunca o container real.)

## O que ler
docs/TEAM.md, este ticket, docs/ARCHITECTURE.md (regra 10 e a nova do Arquiteto), docs/tickets/404-ai-reads-everything.md.

## Onde testar (costuras)
MCP (Vitest + InMemoryTransport): cada tipo cria, edita, apaga e restaura; erros; Lixeira escondida; cópia antes. Conexão real fica no 605.

## Fora de escopo
Anexos pela IA; apagar de verdade; restaurar cópias de segurança; ler PDFs.
