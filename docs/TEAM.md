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

## Portas sem volta
Sempre pedir o "ok" do usuário, por meio do PM, antes de: apagar ou migrar dados sem backup; mudar login e permissões; publicar algo na internet; gastar dinheiro; usar credenciais reais; instalar software fora do projeto; mexer fora da pasta do projeto.

## Evidência
"Funciona" só com saída de teste, log ou captura. O que não foi verificado é marcado como NÃO VERIFICADO. Dúvida que você não consegue resolver: pergunte, não suponha.

## Segredos
Nunca no código, em logs ou em documentos. Use variáveis de ambiente e `.env` fora do git.
