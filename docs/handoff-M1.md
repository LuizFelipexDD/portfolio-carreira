# Passagem de bastão · fim do Marco 1 (2026-12-09)

Para quem abrir uma conversa nova: leia `docs/TEAM.md` e `docs/STATUS.md`, depois este arquivo.

## Onde estamos
- **Marco 1 fechado** em 2026-12-09: Entregas editáveis e Lixeira de 30 dias (101), tela PDI com 3 blocos e Ações (102), barra do PDI e checklist "O que fazer" no Painel (103), e atualização real no Docker confirmada pelo usuário (104).
- `main` atualizada com os 4 tickets (sem push remoto).

## Decisões tomadas no Marco 1 (usuário pode vetar)
- Prazo obrigatório em cada Ação do PDI (para ordenar o checklist e marcar atrasadas).
- Checklist do Painel mostra até 6 Ações não feitas, da mais próxima do prazo para a mais distante.
- Um só PDI ativo por vez (sem histórico nem período próprio neste marco) e Ação sem vínculo a Competência até o próximo marco.
- Avisos curtos ao editar ou apagar sem repetir o título do item ("Entrega atualizada.", "Ação apagada."); restaurar diz o tipo.
- Lixeira retém itens apagados por 30 dias; limpeza definitiva roda na partida só depois da cópia de segurança.

## Próximo marco sugerido (Marco 2)
- **Feedbacks, Resultados e Cursos** (registrar, editar, apagar com Lixeira), mais os 2 contadores que faltam no Painel (Feedbacks e Cursos concluídos), seguindo o formato v3 de fatias verticais.
- Aproveitar para: mover formatação de data/prazo para `format.ts` (sugestão 5 do 103) e tratar erro/foco no checklist do Painel (sugestão 4 / D-01 do 103).

## Pendências e riscos abertos
- **Usuário (sem pressa):** confirmar as decisões do M1 acima; cópia extra em HD externo/pen drive; decidir se a IA lerá PDFs (só nome/data ou conteúdo); aplicar perfis sugeridos em `docs/retro/M0.md` se quiser.
- **Para o M2 (antes da IA gravar):** testar escrita simultânea pela tela e pela IA no mesmo banco SQLite.
- **Não verificado:** leitor de tela real e celular real.
