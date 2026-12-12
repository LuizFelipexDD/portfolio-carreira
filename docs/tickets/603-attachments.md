# 603 · Anexos: Certificado do Curso e documento da Avaliação
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: 602 · Risco: sim (arquivos do usuário, cópias)

## Resultado para o usuário
No Curso ele anexa o Certificado; na Avaliação, o documento oficial. Abre o arquivo pela tela, troca ou remove. O arquivo vai nas cópias de segurança.

## Critérios de aceite (Dado/Quando/Então)
1. Dado um Curso (ou Avaliação), quando anexa um PDF, PNG, JPEG ou WebP de até 20 MB, então o nome e o tamanho aparecem e o arquivo abre numa nova aba.
2. Dado outro tipo de arquivo ou mais de 20 MB, então recusa com mensagem clara em português e nada é gravado.
3. Dado trocar ou remover o anexo, então o item continua e o novo estado persiste ao recarregar.
4. Dado apagar o Curso ou a Avaliação, então o anexo fica guardado até a limpeza da Lixeira e volta ao restaurar.
5. Dado uma cópia de segurança, então ela leva os anexos, e restaurar a cópia os traz de volta.
6. Dado a IA lendo Cursos e Avaliações, então vê só nome e tipo do anexo, nunca o conteúdo.
7. Segurança: o arquivo nunca é executado nem aberto como página (abrir só PDF e imagens), com nome gerado, sem usar o nome enviado como caminho.

## Riscos e cuidados
(Arquiteto: regra técnica — ADR 0003, tipos e limite, nome gerado, cabeçalhos de download, anexos nas cópias e na Lixeira, limpeza de órfãos.)

## Cuidados de tela
Os de `docs/TEAM.md` + `docs/design/M6-*.md`. Foco, teclado, erro de arquivo recusado visível e lido.

## O que ler
docs/TEAM.md, este ticket, docs/adr/0003-dados-anexos-e-backup.md, docs/adr/0005-seguranca-local.md, docs/design/M6-*.md, docs/ARCHITECTURE.md.

## Onde testar (costuras)
Core (guardar, trocar, remover, backup), API HTTP (envio, download, recusas), tela.

## Fora de escopo
Ler o conteúdo do PDF pela IA; vários anexos por item; anexo em Entrega.
