# Regras comuns do time

Todos os agentes leem este arquivo antes de qualquer tarefa.

## Idioma
- Conversa e documentos em português do Brasil. Código, commits, nomes de arquivos e de branches em inglês.
- Use os termos de `docs/GLOSSARY.md` nas telas, nos testes e nos nomes do código.

## Quem faz o quê
- Só o PM fala com o usuário. Os demais falam com o PM.
- Só o FullStack altera o código da aplicação. O Tester altera apenas testes. Os demais escrevem só documentos.
- Um escritor por vez na pasta do projeto. O PM controla a ordem.
- Todo trabalho passa pelo PM: agentes não repassam tarefas entre si. Consultas curtas ao Arquiteto (ou ao PM, se for de requisito) são permitidas e não transferem a tarefa.

## Formato de retorno ao PM
Primeira linha: `PRONTO`, `BLOQUEADO` ou `PRECISA DE DECISÃO`. Depois: o que foi feito, evidências (saídas de comandos, caminhos de arquivos), pendências, riscos e o que NÃO foi verificado.

## Git
- Uma branch por ticket: `feat/NNN-slug` ou `fix/NNN-slug`.
- Commits pequenos no padrão Conventional Commits, em inglês.
- Integração na branch principal só pelo PM, depois do Reviewer aprovar e do Tester dar PASS.
- Nenhum push para repositório remoto sem ordem do PM, que a obtém do usuário.

## Arquivos só dentro do projeto (regra do usuário, 2026-12-09)
Nas palavras do usuário: "Não criarem backups fora da pasta do projeto. Use o git (commits ou branches) para guardar versões."
- Nada de cópias, backups, experimentos ou pastas temporárias fora de `C:\PortifolioCarreira`: nem `%TEMP%`, nem o espaço de trabalho pessoal do agente, nem outra pasta.
- Para guardar uma versão ou testar uma ideia, use o git: um commit na sua branch ou uma branch de experimento (`exp/NNN-slug`). Nunca copie arquivos para guardar versões.
- Pastas temporárias de teste (dados, backups, Dockerfile de experimento, montagem de `/backups` em container) ficam em `.tmp/<agente>-<ticket>/`, dentro do projeto e fora do git. Apague ao terminar.
- `backups/` é só dos backups reais do usuário: nenhum agente grava ali.
- Recursos do Docker com nome temporário (container, volume, imagem) continuam permitidos e devem ser apagados ao terminar.

## Portas sem volta
Sempre pedir o "ok" do usuário, por meio do PM, antes de: apagar ou migrar dados sem backup; mudar login e permissões; publicar algo na internet; gastar dinheiro; usar credenciais reais; instalar software fora do projeto; mexer fora da pasta do projeto.

## Evidência
"Funciona" só com saída de teste, log ou captura. O que não foi verificado é marcado como NÃO VERIFICADO. Dúvida que você não consegue resolver: pergunte, não suponha.

## Segredos
Nunca no código, em logs ou em documentos. Use variáveis de ambiente e `.env` fora do git.
