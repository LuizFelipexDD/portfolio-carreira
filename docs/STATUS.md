# Status

> Mantido pelo PM. Ao abrir uma conversa nova, leia este arquivo primeiro.

- **Marco atual:** Marco 0 · Primeira Entrega de ponta a ponta (`docs/specs/M0-tracer.md`)
- **Onde estamos:** design escolhido (C, com barra do PDI Curto/Médio/Longo); revisão de acessibilidade feita (`docs/design/REVIEW-C.md`, `tokens.css`). Arquitetura pronta (ADRs 0001–0006, `docs/ARCHITECTURE.md`). Tickets 001–004 criados. Ticket 001 em construção: etapa Tester (testes de aceitação).
- **Próximo passo:** 001 → FullStack → Reviewer → Tester. Depois 002 e 003 (novos pedidos). 004 precisa do Docker instalado.
- **Esperando o usuário:** aviso "Docker instalado". Em 2026-12-09 ele confirmou: "estou no computador pessoal, vou instalar o docker aqui" (licença grátis para uso pessoal; ok de instalação dado por ele).
- **Riscos:**
  - Docker não instalado; Windows 11 Home deve funcionar com containers Linux (não verificado até instalar).
  - Desinstalar o Docker ou "limpar dados" nele apaga o volume; as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.
  - Skill ui-design-system do Designer tem script quebrado (fora do projeto).

## Fluxo combinado com o usuário (2026-12-09)
1. Entrevista (feita). 2. Design (feito: C). 3. Protótipo funcionando sem pedir aprovação; ao terminar, responder só: como abrir, o que já dá para fazer, o que ficou de fora. 4. Melhorias: pedido solto vira ticket, executa sem aprovação, responde o que mudou e como ver; perguntar só se ambíguo. Sempre parar nas portas sem volta.

## Ciclos por ticket
| Ticket | Ciclos de retrabalho | Estado |
|---|---|---|
| 001 | 0 | em andamento: testes de aceitação prontos (branch feat/001-delivery-tracer, 32 Vitest + 5 tela, vermelhos como esperado); FullStack implementando |
