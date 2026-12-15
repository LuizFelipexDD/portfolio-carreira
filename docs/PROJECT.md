# Projeto · Portfólio de Carreira

> Brief escrito pelo PM a partir da entrevista de produto de 2026-12-09. O usuário pediu para seguir sem aprovação formal e avisar se algo estiver errado.

## Descrição do usuário (palavras dele)
"Fazer um sistema de portifólio de carreira no estilo de dashboard com espaços para subir entregas, resultados, feedbacks, cursos, competências, resumo de avaliações e planos de desenvolvimento de carreiras individual. O problema que resolve é que eu sou muito desorganizado e gostaria desse sistema para organizar minhas entregas de maneira mais fácil e eu consiga visualizar as entregas de maneira macro através do dash e uma integração via MCP para que uma LLM consiga visualizar todas as minhas entregas e gerar insights valiosos."

## Brief (1 página)
- **Problema:** o usuário se considera desorganizado e perde o registro do que entrega, aprende e ouve de feedback. Na hora de um 1:1 ou de uma avaliação, as informações estão espalhadas ou esquecidas.
- **Resultado esperado:** um portfólio de carreira pessoal, com um painel (dashboard) que mostra a visão macro, e seções para registrar Entregas (com o resultado), Feedbacks, Cursos, Competências, Avaliações e o PDI. Uma IA (Claude Code e Claude Desktop) conversa com o portfólio via MCP: consulta tudo, gera insights e também registra, edita e apaga itens a pedido.
- **Quem usa e quando:** só o usuário, no próprio computador. Abre logo depois de algo acontecer (entrega, 1:1, curso) para registrar rápido, e antes de avaliações ou 1:1 para olhar o painel e pedir insights à IA.
- **Como saberemos que deu certo:**
  1. Registrar uma entrega leva menos de 2 minutos.
  2. Antes de um 1:1 ou avaliação, o usuário abre o painel e encontra tudo do período sem procurar em outro lugar.
  3. A IA responde perguntas como "quais foram minhas principais entregas no trimestre e o que melhorar?" usando só os dados do usuário.
- **O que fica de fora (primeira versão):** login e outros usuários; acesso pelo celular ou pela internet; importação automática de Jira, GitHub ou e-mail; exportar currículo ou PDF; lembretes e notificações. Podem entrar depois como melhorias.

## O que cada seção guarda
| Seção | Campos | Obrigatórios |
|---|---|---|
| Entrega | data, título, o que foi feito, valor entregue, ferramentas e linguagens (etiquetas = competências técnicas), desafios e como resolveu, resultado, número ou métrica | data, título |
| Feedback | título (opcional), data, de quem veio (gestor, par, cliente...), contexto (1:1, avaliação, informal), o que foi dito, tipo (elogio ou ponto de melhoria), competências citadas | data, o que foi dito |
| Curso | nome, plataforma ou instituição, situação (em andamento ou concluído), data de conclusão, carga horária, o que aprendeu, ferramentas e frameworks (etiquetas), certificado anexo (PDF ou imagem) | nome, situação |
| Competência | nome, tipo (técnica ou comportamental), nível atual (1 a 5), nível desejado (1 a 5); mostra as evidências (entregas, feedbacks, cursos que a citam) | nome, tipo |
| Avaliação | ciclo (ex.: "Avaliação 2026-S1"), período, nota ou conceito final, pontos fortes, pontos a melhorar, resumo, documento oficial anexo (opcional) | ciclo |
| PDI | um plano ativo por vez (antigos no histórico), período, 3 blocos: curto prazo (até 6 meses), médio prazo (6 a 18 meses), longo prazo (mais de 18 meses). Cada bloco tem objetivo e ações; cada ação tem prazo, situação (a fazer, em andamento, feita) e competência ligada | objetivo de ao menos um bloco |

## Painel (palavras do usuário)
"Numero de entregas registradas, % do progresso do PDI, numero de feedbacks e numero de cursos concluidos na parte superior. No meio da tela deve ter um resumo total de cada mes do ano, e na parte lateral feedbacks recentes e um checklist de tarefas que fazem parte do PDI."

## Funções essenciais do protótipo funcionando
1. Painel como descrito acima.
2. Registrar, ver, editar e apagar Entregas (com o resultado), Feedbacks, Cursos (com anexo), Competências, Avaliações (com anexo) e o PDI.
3. Marcar ações do PDI como feitas direto no checklist do painel.
4. Conexão MCP para Claude Code e Claude Desktop: ler tudo, criar, editar e apagar.

## Restrições do usuário (fixas)
| Restrição | Quando foi dita | Observações |
|---|---|---|
| "Gostaria de rodar em docker." | 2026-12-09, entrevista | Docker não está instalado neste computador (verificado em 2026-12-09). Instalar é porta sem volta e passo do usuário: o PM entrega um roteiro antes do protótipo funcionando. |
| A IA usada será "Claude code e claude desktop". | 2026-12-09, entrevista | A conexão MCP precisa funcionar com os dois. |
| A IA pode fazer "tudo, inclusive apagar". | 2026-12-09, entrevista | Ver decisão sobre a Lixeira. |

## Decisões delegadas e decisões do PM
| Data | Decisão | Motivo |
|---|---|---|
| 2026-12-12 | Marco 7 (usuário iniciou o plano): Resultado vira campo da Entrega (tela Resultados sai; nada é apagado, resultado sem Entrega vira Entrega); Feedback ganha Título opcional e a ordem tipo, título, conversa, de quem, data; Certificado à vista no Curso. | Pedido do usuário em 2026-12-12. Substitui o Resultado ligado a Entregas do Marco 2 e a seção Resultados do Brief. |
| 2026-12-15 | 803: no texto copiado, a Ação feita vem com a data na frente, como os outros itens. O defeito raro de recusar a cópia duas vezes fica para depois (Sobras), sem segurar o marco. | Decisão do FullStack aceita pelo Designer; o defeito é de severidade baixa (Tester). O usuário pode vetar. |
| 2026-12-15 | 802: Ação feita sem data (marcada antes do M8) mostra "N Ação(ões) feita(s) sem data ficou(aram) de fora.", sem link, porque o PDI não deixa escolher essa data. Período só com De/Até vale como "Datas". | Decisões do FullStack aceitas pelo Designer, Reviewer e PM. O usuário pode vetar. |
| 2026-12-14 | 801 (Preparar 1:1): Entrega sem Resultado mostra "Sem Resultado escrito."; "Uma Avaliação" fica desativada só quando nenhuma Avaliação tem "De" e "Até", e diz "Nenhuma Avaliação tem as datas “De” e “Até”."; "Desde a última Avaliação" desativada diz "Nenhuma Avaliação terminou antes de hoje." quando a única com "Até" termina hoje. Os testes do 802 entraram com o gancho de commit pulado (3deebf9): mantidos, porque o gancho roda de novo no commit do código. | Decisões do FullStack aceitas pelo Designer e pelo PM. O usuário pode vetar. |
| 2026-12-13 | Formulário de Feedback: Título, o que disseram, tipo e data primeiro; conversa, de quem e Competências continuam depois, em "Quer contar mais?". Na lista, "<conversa> com <pessoa>" vale para todas as conversas, inclusive "Informal com Bruno". | Pedidos do usuário em 2026-12-13; o resto da ordem é decisão do PM. O usuário pode vetar. |
| 2026-12-14 | Card de Feedback na lista e no Painel, na ordem exata do usuário: tipo (Ponto de melhoria ou Elogio), Título, conversa ("1:1 com Tschumi"), data; depois o que foi dito e as Competências (ticket 706). | Pedido do usuário em 2026-12-14; o lugar do que foi dito, das Competências e o Painel igual são decisão do PM. O usuário pode vetar. |
| 2026-12-14 | Marco 8 = "Preparar 1:1 ou Avaliação" (ideia 6 do Produto, aprovada pelo usuário): escolher um período e ver numa tela as Entregas com Resultado, Feedbacks, Cursos concluídos e Ações feitas, e copiar como texto. Período padrão: desde a última Avaliação; sem Avaliação, últimos 3 meses. Só leitura. | Atende ao critério 2 do Brief. Adia o Histórico de PDIs (Brief pendente) e as ideias 1 a 3 do Produto. Spec `docs/specs/M8.md`. |
| 2026-12-14 | Marco 8: a Ação do PDI passa a guardar o dia em que foi marcada como feita. Ações feitas antes da atualização ficam sem data, continuam feitas no PDI e ficam fora do "Preparar 1:1" (a tela diz quantas). Nada de inventar datas. Os itens da tela "Preparar 1:1" não viram link (tela só de leitura). | Arquiteto: o sistema não guardava essa data. Links: sugestão do Designer, aceita pelo PM. O usuário pode vetar. |
| 2026-12-12 | Quem voltar à versão antiga e editar lá um Resultado já passado para a Entrega não vê essa edição no Marco 7 (o texto fica guardado no banco). | Caso raro, só ao voltar atrás; rodar a junção de novo arriscaria duplicar. O roteiro avisa. |
| 2026-12-12 | Restaurar uma cópia nunca pede que o usuário mexa dentro do Docker nem apague nada à mão. | Uma restauração interrompida precisa ter saída para um usuário leigo. |
| 2026-12-12 | Remover ou trocar um anexo só vale ao salvar e não vai para a Lixeira; o arquivo antigo fica mais 30 dias guardado. Cada cópia leva todos os anexos. As cópias feitas antes de a IA gravar ficam em `backups\ia\` (10 últimas). | Recomendação do Arquiteto; dá para voltar pela cópia (606). O usuário pode vetar. |
| 2026-12-12 | Os campos "O que foi feito", "Valor entregue", "Desafios" e "Como resolvi" da Entrega aceitam até 5000 letras cada. | Sobra para um relato longo. |
| 2026-12-12 | O nome de uma Competência aceita o mesmo tamanho (120 letras) na tela Competências e na etiqueta (601b). | Evita um nome que existe na tela e não pode ser marcado. |
| 2026-12-09 | Itens apagados (pela tela ou pela IA) vão para uma Lixeira e podem ser restaurados por 30 dias. | O usuário liberou a IA para apagar; a Lixeira evita perda de dados por engano sem tirar esse poder. O usuário pode vetar. |
| 2026-12-09 | Todos os dados ficam só no computador do usuário; saem apenas quando ele pede algo à IA. | Entregas da empresa podem ser sigilosas. Recomendação aceita sem objeção junto com a exigência de Docker. |
| 2026-12-09 | Ferramentas e linguagens são a mesma lista das competências técnicas; uma etiqueta nova cria a competência sem nível. | Escolha do usuário (lista única). |
| 2026-12-09 | O resumo mensal do painel mostra o ano escolhido (com seletor de ano), padrão o ano atual. | O usuário pediu "cada mês do ano"; o seletor cobre anos anteriores. |
| 2026-12-09 | Design escolhido pelo usuário: variante C (Diário guiado), "gostei das cores". Ajuste pedido: no Painel, o progresso do PDI troca o gráfico de pizza por "uma barra deitada e um botão para escolher entre o PDI de curto, médio ou longo prazo". | Escolha do usuário. |
| 2026-12-09 | O seletor do progresso do PDI abre em Curto prazo. | É o prazo mais próximo e o que muda mais rápido no dia a dia. O usuário pode mudar. |
| 2026-12-09 | Tecnologia definida pelo Arquiteto (ADRs 0001 a 0006): um programa em Docker, dados num arquivo de banco dentro do Docker e cópias diárias em `C:\PortifolioCarreira\backups\` (30 últimas). | O usuário delegou a tecnologia ao Arquiteto. |
| 2026-12-09 | Backup fica só no computador; sem nuvem. Uma cópia extra num HD externo fica como sugestão ao usuário, não como função. | Dados sigilosos não saem do computador. |
| 2026-12-09 | Na primeira versão da IA (M2), ela vê nome e dados dos anexos, sem ler o conteúdo dos PDFs. | Ler PDFs aumenta o prazo do M2; pode virar melhoria. |
| 2026-12-09 | Recomendar ligar "iniciar o Docker com o Windows" no roteiro de instalação. | A IA só funciona com o Docker aberto. |
| 2026-12-09 | Da revisão do design (`docs/design/REVIEW-C.md`), entram na construção: S1 (contraste do mês vazio), S3 (hover), S4 (ano desabilitado), S5 (× maior nas etiquetas), S7 e S8. Ficam de fora S2 (cor da barra vazia) e S6 (mini barra por mês), porque mudam o visual aprovado. | Melhoram acessibilidade sem mudar a aparência escolhida. |
| 2026-12-09 | Telas e textos em português do Brasil. Nome do sistema: "Portfólio de Carreira". | Idioma do usuário; nome da pasta do projeto. |
| 2026-12-09 | Marco 1 = PDI com atividades + editar e apagar Entregas, nas palavras do usuário: "pode ser A + c (com opção para editar ou remover entregas)". Feedbacks, Resultados e Cursos ficam para o Marco 2. | Escolha do usuário; ele quer "visualizar quais atividades eu preciso fazer para alcançar meus objetivos". |
| 2026-12-09 | No M1: um só PDI ativo, sem histórico e sem período; Ação sem Competência ligada; checklist do Painel com até 6 Ações não feitas, pelo prazo mais próximo; atrasada = prazo vencido e não Feita; apagar pede confirmação e manda para a Lixeira. | Menor versão que já mostra "o que preciso fazer". O usuário pode vetar. |
| 2026-12-09 | Avisos depois de editar ou apagar não repetem o título do item ("Entrega atualizada.", "Ação apagada."). O aviso de restaurar diz o tipo certo do item (Entrega ou Ação). | Texto curto e igual em todo o sistema; o título já aparece na lista. O usuário pode vetar. |
| 2026-12-09 | Marco 2 = Feedbacks, Resultados e Cursos + contadores "Feedbacks" e "Cursos concluídos" do Painel. Sem Competências, anexos e Certificado: os campos que dependem deles ficam para depois. Resultado liga a Entregas por escolha (opcional); apagar a Entrega só tira a ligação da tela, e restaurar a traz de volta. Contadores sem filtro de ano. | Brief e handoff do M1; menor versão útil antes de 1:1 e avaliação. O usuário pode vetar. |
| 2026-12-09 | M2: contadores "Feedbacks" e "Cursos concluídos" sem filtro de ano (rótulo sem "em {ano}"); Cursos listados com Em andamento primeiro; confirmação de apagar Entrega ligada a Resultados avisa a quantidade. | Respostas do PM ao Arquiteto e ao Designer. O usuário pode vetar. |
| 2026-12-09 | Autorização do usuário (ao ir dormir): o time segue o desenvolvimento sozinho até o protótipo ter todas as funcionalidades desenhadas pelo Designer (Marco 2). Se a cota de 5 horas estourar, ela volta à 1h20 de 10/12 e o PM chama os agentes de volta. A autorização cobre construir e testar fora do sistema real. NÃO cobre o 204: mexer no Docker real, no volume `portfolio-data` ou em `backups/` continua esperando o "ok" do usuário. | Palavras do usuário no canal. |
| 2026-12-12 | Marco 6 = Competências, Avaliações, anexos (Certificado e documento da Avaliação) e IA gravando (registrar, editar, apagar pela Lixeira, restaurar). Pedido do usuário: "iniciar marco 6, terminar a entrega com o restante e permitir IA gravando e editando via MCP". Histórico de PDIs fica fora (Brief pendente). A IA nunca apaga de verdade nem sobe anexos; antes de gravar, cópia de segurança sem gastar as 30 cópias diárias. | Termina as funções essenciais 2 e 4 do Brief. O usuário pode vetar. |
