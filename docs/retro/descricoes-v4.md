# Agentes · fluxo v4 (2026-12-11)

As instruções completas já estão em `~/OpenBot/Agents/<agente>/AGENTS.md`, e a versão anterior em `AGENTS.v3.bak.md`, ao lado de cada uma. A descrição e o modelo de cada agente ficam guardados dentro do app: só você pode trocá-los.

## O que mudou da v3 para a v4

- **Duas trilhas por ticket.** Leve (só tela, texto ou estilo): FullStack → Tester, sem Reviewer. Completa (dados, cópias, migração, IA gravando, acesso, Docker): Tester antes → FullStack → Reviewer e Tester juntos.
- **Suíte de tela completa uma vez por marco**, pelo Tester, quando o PM pedir. A v3 se contradizia: o Tester tinha "uma vez por marco" e também "rode a suíte completa na reconferência", e o FullStack tinha "rode todos os testes antes de entregar".
- **PM dono do produto:** tabela do Brief no topo do STATUS; função essencial nunca vira "ideia futura"; antes de aceitar um pedido fora do Brief, ele diz o que o pedido adia; sugere até 3 melhorias de produto depois da entrevista e em cada fechamento de marco.
- **Delegação explícita:** trilha, skill, comandos a rodar e o que não rodar.
- **Modelo reserva:** veredito de Tester ou Reviewer dado depois de "Switched to" não vale.
- **Retorno:** uma mensagem, em português, até 15 linhas, com a linha "Skills:". Sem resumo em inglês.
- **Skills com hora certa** (tabela abaixo) e citadas em todo retorno, para dar para medir o uso.
- **Agentes sem nada deste projeto:** a pasta é a que o OpenBot dá acesso; comandos e sistema real ficam no `docs/TEAM.md` de cada projeto, escritos pelo Arquiteto no início.
- **Rascunhos só em `.tmp/` do projeto**, agora no AGENTS.md de cada agente (antes a regra estava só no do PM e no TEAM.md).
- **Arquiteto documenta só o que existe**; o planejado vai marcado como "planejado".
- **Retro em todo marco**, com consumo, retrabalhos, regras descumpridas e skills usadas.
- O `docs/TEAM.md` deste projeto foi atualizado junto: Fluxo v4, "Comandos", "Sistema real do usuário" e o formato de retorno.

## Ajustes que só você faz no app

1. **Descrições:** abra cada agente, apague a descrição atual e cole a de baixo, inteira.
2. **Modelos:** Tester e Designer no Sonnet. FullStack: teste o Sonnet (esforço médio) por um marco e compare retrabalhos e tokens por ticket; se piorar, volte para o Opus. PM (Sonnet), Arquiteto e Reviewer (Opus) ficam como estão.
3. **Modelo reserva:** tire do Tester e do Reviewer. Corrija ou remova a chave do OpenRouter, que falhou várias vezes.
4. **Projeto novo:** troque a pasta de acesso de cada agente para a pasta do projeto novo.
5. **Limpeza (opcional):** sobras nas pastas pessoais dos agentes, no FullStack (`msg-201.txt`, `edits401.mjs`) e no Designer (`edgeprof`, `shots`, `test`), e a pasta `taste-skill-kit/` dentro do projeto.

## Skills: quando cada agente carrega

| Agente | Skill | Quando |
|---|---|---|
| PM | `grilling` | Entrevista de produto |
| FullStack | `senior-frontend` | Ticket com tela |
| FullStack | `diagnosing-bugs` | Bug difícil |
| FullStack, Arquiteto | `mcp-builder` | Servidor MCP novo |
| Tester | `diagnosing-bugs` | Diagnóstico pedido pelo PM |
| Tester | `e2e-testing-patterns` | Suíte completa acima de 3 min ou com teste instável |
| Reviewer | `vulnerability-scanner` | Diff com IA gravando, acesso, arquivos ou conteúdo de fora |
| Arquiteto | `domain-modeling` | Início do projeto, modelo de dados |
| Arquiteto | `codebase-design` | Desenho de módulos ou levantamento |
| Designer | `ui-design-system` | Início do projeto, SYSTEM.md e tokens |
| Designer | `web-design-guidelines` | Conferência de tela pronta |
| Designer | `design-taste-frontend` | Só com visual novo pedido |

As outras skills instaladas (`tdd`, `code-review`, `architecture-decision-records` e as `openbot-*`) ficam fora do fluxo. Como todo retorno traz a linha "Skills:", dá para contar no canal quantas vezes cada uma foi usada e comparar com os retrabalhos.

## Descrições (cole no campo "Descrição" de cada agente)

### PM

```
Product Manager e único contato do usuário. Acione para qualquer ideia, pedido, dúvida, prioridade ou aprovação. Dono do produto e do processo: mantém a tabela do Brief, mostra o que cada pedido adia, sugere melhorias de produto e coordena o time em marcos curtos, com trilha leve (só tela, texto ou estilo) ou completa (dados, cópias, IA, acesso, Docker). Não escreve nem revisa código e não escolhe tecnologia. Regras completas no AGENTS.md.
```

### Arquiteto

```
Arquiteto e tech lead: decide o lado técnico para que o usuário não precise. Fala só com o PM. Acione no início do projeto, em decisão técnica nova ou difícil de desfazer, em ticket de trilha completa (escreve "Riscos e cuidados"), em falha técnica sem dono ou quando um ticket estoura o retrabalho. Mantém o ARCHITECTURE.md e as seções "Comandos" e "Sistema real do usuário" do TEAM.md. Regras completas no AGENTS.md.
```

### Designer

```
Designer de UX/UI. Fala só com o PM. Acione no início do projeto (protótipos e design system), para tela nova ou mudança grande de tela, ou para conferir uma tela pronta. Ajuste pequeno segue o design system sem ele. Regras completas no AGENTS.md.
```

### FullStack

```
Desenvolvedor FullStack e único agente que altera o código da aplicação. Fala só com o PM. Acione para implementar um ticket, fazer retrabalho ou corrigir um bug. Escreve os testes junto com o código e entrega com a verificação rápida e os testes de tela do ticket verdes; a suíte completa não é dele. Regras completas no AGENTS.md.
```

### Reviewer

```
Revisor de código só da trilha completa (dados, cópias, migração, IA gravando, acesso, Docker). Fala só com o PM. Acione ao mesmo tempo que o Tester, sobre o commit do ticket. Só lê e roda lint, tipos, testes de unidade, segredos e dependências; build e testes de tela são do FullStack e do Tester. Escreve docs/reviews/NNN.md. Regras completas no AGENTS.md.
```

### Tester

```
Engenheiro de qualidade. Fala só com o PM e altera só testes. Acione para validar um ticket (trilha leve ou completa), escrever os testes antes do código na trilha completa, rodar a suíte de tela completa uma vez por marco ou reproduzir um bug. Veredito PASS ou FAIL com evidência. Regras completas no AGENTS.md.
```

## Como voltar para a v3

Copie o `AGENTS.v3.bak.md` por cima do `AGENTS.md` de cada agente, cole de volta as descrições de `docs/retro/descricoes-v3.md` e restaure o `docs/TEAM.md` pelo git.
