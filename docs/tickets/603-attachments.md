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
Regra técnica (Arquiteto, ADR 0009, que completa o 0003 e muda o 0005 no "abrir"). Estimativa: ~4 h, **passa de 3 h**. Sugestão: 603a (migração 0009, core, rotas, cópias e limpeza) e 603b (tela do anexo no Curso e na Avaliação).
- **Começa depois de 601 e 602 integrados** (usa `appraisal` e mexe na gaveta do Curso que o 601 muda).
- **Migração `0009-attachment.sql`, só aditiva:** tabela `attachment` com `course_id`/`appraisal_id` (`ON DELETE CASCADE`, exatamente um preenchido) e índice único parcial por dono entre os ativos.
- **Envio cru, sem dependência nova:** `PUT /api/courses/:id/attachment` e `/api/appraisals/:id/attachment`, limite de 20 MB só nessas rotas (o resto continua com 64 KB), nome original em `X-File-Name`. O gancho do ADR 0005 abre exceção de tipo só nessas rotas; a checagem de Origin continua.
- **Tipo pela assinatura** (PDF, PNG, JPEG, WebP); o tipo enviado é ignorado. Recusa sem gravar nada, com as frases do Designer.
- **Nome `<randomUUID>.<ext>`** em `/data/attachments`. O nome original é limpo (sem `/`, `\`, `..` nem caracteres de controle, até 200) e nunca vira caminho.
- **Ordem ao gravar:** `attachments/.tmp/` → renomear → linha na transação; se a linha falhar, apagar o arquivo. Trocar ou remover marca o antigo com `deleted_at`, que sai no purge de 30 dias.
- **Limpeza de órfãos** na partida, depois da cópia e da Lixeira: arquivo sem linha e com mais de 1 hora sai, e `.tmp/` é esvaziada. Uma falha só avisa no log.
- **Abrir:** `inline` com os cabeçalhos do ADR 0009 (`nosniff`, `no-store`, CSP sem `sandbox`). Item na Lixeira → 404.
- **Cópias:** `backupDatabase` passa a copiar `attachments/` (menos `.tmp/`), e o manifest ganha `counts.attachments` e `attachmentsBytes`. Não mexa na limpeza das 30 (o 604 mexe só no parâmetro `keep`; se os dois mudarem `backup.ts` juntos, quem integra por último faz o rebase).
- **IA:** Curso e Avaliação no core ganham `attachment: { name, mime, size } | null`, e o `list_items` mostra só isso.
- Dados e arquivos de teste só em `.tmp/`; nunca `backups/` real.

## Como o Tester prova
1. Um PDF, um PNG, um JPEG e um WebP de verdade gravam. Um `.exe` renomeado para `.pdf`, um HTML com `Content-Type: application/pdf` e um SVG são recusados (400) e não deixam linha nem arquivo novo.
2. 20 MB passa; 20 MB + 1 byte dá 413/400 com a frase do Designer, e a pasta continua igual.
3. `X-File-Name: ../../etc/passwd` grava com nome UUID; o `GET` devolve `filename*` limpo.
4. **Cabeçalhos do `GET`:** `Content-Type` igual ao da assinatura, `inline`, `nosniff`, `no-store` e a CSP. Sem Origin no `PUT` → 403.
5. Trocar → o antigo fica com `deleted_at`; purge +31 dias → linha e arquivo somem. Arquivo solto com mais de 1 hora some na partida; arquivo recém-criado fica.
6. Apagar o Curso → anexo guardado; restaurar → abre igual (sha256). Purge do Curso → linha (CASCADE) e arquivo (órfão) somem.
7. **Cópia:** a pasta da cópia tem `attachments/` com os mesmos sha256 da tabela, e o manifest conta certo. (Restaurar a cópia não dá para provar: `restore.ts` não existe.)
8. Abrir um PDF e uma imagem no Edge, pela tela, funciona com a CSP (captura).

## Cuidados de tela
Os de `docs/TEAM.md` + `docs/design/M6-*.md`. Foco, teclado, erro de arquivo recusado visível e lido.

## O que ler
docs/TEAM.md, este ticket, docs/adr/0003-dados-anexos-e-backup.md, docs/adr/0005-seguranca-local.md, docs/adr/0009-anexos.md, docs/design/M6.md, docs/ARCHITECTURE.md. Técnicos: `src/core/backup.ts`, `trash.ts`, `index.ts`, `course.ts`, `src/server/app.ts` (gancho, `bodyLimit`, partida), `src/server/records.ts`, `src/mcp/server.ts` e `src/core/backup.acceptance.test.ts`.

## Onde testar (costuras)
Core (guardar, trocar, remover, backup), API HTTP (envio, download, recusas), tela.

## Fora de escopo
Ler o conteúdo do PDF pela IA; vários anexos por item; anexo em Entrega.

## Divisão (PM, 2026-12-12; estimativa do Arquiteto passa de 3 h)
- **603a** (migração 0009, core, rotas, cópias, limpeza): critérios 1 e 3 pela API, 2, 4, 5 e 7. Bloqueado por 602.
- **603b** (tela do anexo no Curso e na Avaliação): critérios 1 e 3 na tela e o erro de arquivo recusado visível e lido. Bloqueado por 603a.
- O critério 6 (a IA vê nome e tipo) fica no 604b.
- O critério 5 de "restaurar a cópia" depende do 606 (comando de restaurar): prova-se lá.
- Decisão do PM (impacto do Arquiteto): trocar ou remover o anexo só vale ao salvar e o arquivo antigo não vai para a Lixeira; recupera-se pela cópia. Cada cópia leva os anexos (100 MB de anexos ocupam ~3 GB nas 30 cópias); aceito, o usuário pode vetar.
