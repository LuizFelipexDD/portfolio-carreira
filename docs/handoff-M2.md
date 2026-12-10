# Handoff · Marco 2 fechado (2026-12-10)

- **Entregue:** Feedbacks (201), Cursos (202), Resultados ligados a Entregas (203), sistema real atualizado pelo usuário (204). Painel com os contadores Feedbacks e Cursos concluídos. Lixeira genérica para os 3 tipos novos.
- **Main:** completa até o 204, sem push. Banco real na versão 5. Cópias novas em `backups/` com versão 2 (antes da migração).
- **Sobras (não bloqueiam, `docs/BACKLOG.md`):** limite de tempo na contagem de Resultados ao apagar Entrega (`src/web/api.ts:23`); D-02 (trocar de tela durante a espera mostra a confirmação na outra tela; teste `test.fail` em `tests/e2e/203-r2-tester.e2e.ts`).
- **Não verificado:** celular físico (390 px), leitor de tela real, contraste.
- **Regras duradouras:** nada de cópias fora da pasta do projeto; temporários e worktrees em `.tmp/`; `backups/` é só das cópias reais; ninguém do time mexe no container, volume ou cópias reais sem roteiro e ok do usuário.
- **Para o próximo marco:** abra uma conversa nova com o PM. Ideias em `docs/BACKLOG.md` (IA lê o PDI, Competências, Avaliações e anexos, resumo mensal, backup a cada 24 h).
