# 202 · Cursos completos, contador "Cursos concluídos" e 2 acertos do M1
Marco: 2 · Rótulo: AFK · Bloqueado por: nada · Risco: sim

## Resultado para o usuário
Menu novo "Cursos". O usuário registra um Curso (nome, instituição, situação Em andamento ou Concluído, data de conclusão, carga horária, o que aprendeu), vê a lista, edita e apaga. O Painel mostra "Cursos concluídos" no lugar do "—". Apagados vão para a Lixeira.
Acertos pequenos do M1 no mesmo ticket: formatação de data e prazo num lugar só (`format.ts`) e, se o checklist do Painel falhar ao recarregar, a lista e o foco ficam e aparece aviso.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o formulário de Curso, quando o usuário preenche nome e situação e salva, então o Curso aparece na lista.
2. Quando ele salva sem nome, então vê aviso em português e nada é salvo.
3. Quando a situação é Concluído, então a data de conclusão pode ser informada; quando é Em andamento, a data de conclusão fica vazia.
4. Quando há 2 Cursos Concluídos e 1 Em andamento, então o contador do Painel mostra 2.
5. Quando ele edita e salva, então a lista e o contador mostram o valor novo (ex.: Em andamento → Concluído sobe o contador).
6. Quando ele apaga e confirma, então o Curso some da lista e do contador e aparece na Lixeira como "Curso". Restaurar devolve igual.
7. Dado um banco da versão do M1 com dados, quando o sistema liga com a versão nova, então nada se perde.
8. Quando o checklist do Painel falha ao recarregar depois de marcar uma Ação, então a lista e o foco continuam, com aviso em português.
9. Datas e prazos aparecem iguais em todas as telas (mesmo formato), vindos de um só lugar.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**: tabela nova de Cursos (migração) e tipo novo na Lixeira.
Em cópias de segurança? **Sim**: migração só depois da cópia (ADR 0007).
No Docker do usuário? Não (só testes fora do Docker). A IA grava algo? Não. Migração? Sim, só aditiva.
Toca em ticket aberto ao mesmo tempo? Sim, com 201 e 203: arquivos comuns, Painel (dois contadores) e número da migração. Regras técnicas abaixo (Arquiteto).
Cuidados de tela (fixo, `docs/TEAM.md`): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta (fundo inerte); foco e lista mantidos quando a API falha, com aviso em português; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`; contas e constantes vêm do core.

Regras técnicas (Arquiteto; ADR 0002, 0007). **Começa depois que o 201 entrou na main; pode rodar junto com o 203** (worktree `.tmp/wt/202`). **Integra antes do 203.**
1. **Migração `0004-course.sql`, só aditiva** (número reservado). Tabela `course (id INTEGER PRIMARY KEY, name TEXT NOT NULL, institution TEXT, status TEXT NOT NULL CHECK (status IN ('in_progress','completed')), completed_on TEXT, hours INTEGER CHECK (hours IS NULL OR hours > 0), learned TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, CHECK (status = 'completed' OR completed_on IS NULL))`.
2. **Usa a base do 201** (`defineRecordKind`, rotas, lista e gaveta genéricas). Nada de cópia própria de gaveta ou de rota.
3. **Data de conclusão no core:** com Em andamento, `completed_on` é gravado NULL mesmo que venha preenchido, na criação e na edição (Concluído → Em andamento limpa a data). Data em `AAAA-MM-DD`; carga horária inteira e positiva, opcional; mensagens em português.
4. **Ordem da lista** (recomendação; o PM confirma): Em andamento primeiro, depois Concluídos pela data de conclusão, da mais recente; empate por `id DESC`.
5. **Lixeira:** linha `{ kind: "course", table: "course", title: "name" }` em `TRASHABLE`; rótulo "Curso". Regras 3 a 6 do 101 valem iguais.
6. **Painel:** `counters.coursesCompleted` contado no core: `status = 'completed'` e sem `deleted_at`, sem filtro de ano (decisão do PM).
7. **`format.ts` sem quebrar ninguém:** só acrescenta funções e troca as chamadas das telas; não renomeia nem remove o que já é exportado (o 203 usa em paralelo). O texto mostrado nas telas antigas não muda.
8. **Checklist do Painel:** se recarregar falhar depois de marcar uma Ação, a lista e o foco ficam e aparece o aviso em português (mesmo padrão dos cuidados de tela).
9. **Script de ensaio:** acrescenta `course` à lista `NEW_KINDS` de `scripts/docker-rehearsal.ts`.
10. **Integração:** antes de pedir o merge, traz a main atual para a branch, roda `npm ci`, `npm run check` e `npm run test:e2e`, tudo verde.

**Como o Tester prova:**
- Migração: banco da versão 3 (helper `v2-database.ts` do 201 mais `0003`, com dados de Entrega, PDI e Feedback). O servidor parte: cópia antes com `schemaVersion: 3`, `user_version` vira 4, linhas antigas idênticas. O teste de sequência das migrações passa.
- Core: 2 Concluídos, 1 Em andamento e 1 Concluído na Lixeira dão contador 2; Em andamento com data enviada grava sem data; Concluído → Em andamento limpa a data; restaurar devolve a linha idêntica, exceto `updated_at`; purge com relógio falso igual ao 101.
- Tela: critérios 1 a 9; os testes de tela do M1 passam sem mudar nenhum texto esperado (prova do `format.ts`); falha no recarregar do checklist simulada com `page.route`.
- Dados de teste só em `.tmp/`; os testes conferem que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M2.md` (Decisões); `docs/PROJECT.md`; `docs/design/SYSTEM.md`.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M2.md, docs/design/SYSTEM.md e o protótipo do Designer do M2 (quando existir). Técnicos: ADR 0002, 0007; `src/core/index.ts`, `src/core/trash.ts`, `src/server/app.ts`, `src/web/Dashboard.tsx`, `src/web/api.ts`, `src/web/App.tsx`, `docs/retro/M1-dados.md` (sugestões 4 e 5 do 103).

## Onde testar (costuras)
Core (migração, contagem de concluídos, Lixeira), HTTP e tela (E2E_PORT da delegação).

## Fora de escopo
Certificado anexo; ferramentas e frameworks do Curso; a IA ver Cursos; resumo mensal.
