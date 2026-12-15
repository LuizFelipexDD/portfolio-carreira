# 803 · Preparar 1:1: copiar como texto
Marco: 8 · Trilha: leve · Rótulo: AFK · Bloqueado por: 802

## Resultado para o usuário
Um botão "Copiar como texto" copia tudo o que a tela mostra, pronto para colar na pauta do 1:1, num e-mail ou na autoavaliação.

## Critérios de aceite (Dado/Quando/Então)
1. Quando aperto "Copiar como texto", então o texto vai para a área de transferência e a tela confirma em palavras ("Copiado"), também para o leitor de tela.
2. O texto começa com o período e segue os grupos na ordem da tela: Entregas, Elogios, Pontos de melhoria, Cursos concluídos, Ações feitas. Grupo vazio fica de fora do texto.
3. Texto simples, legível em qualquer lugar: títulos de grupo e um item por linha com hífen, sem marcação estranha.
4. Se o navegador recusar copiar, a tela avisa em português e mostra o texto selecionado para copiar à mão.

## Cuidados de tela
Os de docs/TEAM.md; o foco continua no botão depois de copiar.

## O que ler
- docs/design/M8.md, os tickets 801 e 802

## Onde testar
Tela "Preparar 1:1": copiar com todos os grupos, com grupos vazios e com a cópia recusada.

## Fora de escopo
Exportar PDF, mandar para a IA.
