# 0009 · Anexos: um arquivo por item, enviado cru, aberto na própria aba com cabeçalhos fechados
Estado: aceita · Reversível: sim (arquivos e tabela podem ser exportados) · Completa o ADR 0003 e muda um ponto do ADR 0005

Contexto: M6 (ticket 603). Certificado do Curso e documento da Avaliação. O ADR 0003 já fixa o lugar (`/data/attachments`), os tipos (PDF, PNG, JPEG, WebP) e o limite (20 MB). O servidor aceita só JSON até 64 KB. O Designer pede "Abrir" em nova aba, e o ADR 0005 mandava baixar (`attachment`).

Opções de envio: (1) `@fastify/multipart` (dependência nova); (2) corpo cru numa rota própria, sem dependência. Opção 2.

Decisão:
- **Tabela (migração 0009):** `attachment (id, course_id, appraisal_id, stored_name, original_name, mime, size, sha256, created_at, deleted_at)`. `course_id` e `appraisal_id` com `REFERENCES … ON DELETE CASCADE`, `CHECK` de exatamente um preenchido, e índice único parcial por dono `WHERE deleted_at IS NULL` (1 anexo ativo por item).
- **Rotas:** `PUT /api/courses/:id/attachment` e `/api/appraisals/:id/attachment` com o arquivo cru no corpo (limite de 20 MB só nessas rotas), o nome original no cabeçalho `X-File-Name` (percent-encoded). `DELETE` na mesma rota remove. `GET` abre. Item na Lixeira devolve 404 nas três. A checagem de Origin vale igual; a exigência de JSON abre exceção só para os 4 tipos nessas rotas.
- **Tipo pelo conteúdo:** `%PDF-`, PNG `89 50 4E 47 0D 0A 1A 0A`, JPEG `FF D8 FF`, WebP `RIFF????WEBP`. O tipo e a extensão vêm da assinatura; o `Content-Type` enviado é ignorado. Recusa em português, sem gravar nada.
- **Nome guardado:** `<randomUUID>.<ext>`. O nome original só aparece na tela e no `filename*`, sem barras, sem caracteres de controle e com até 200 caracteres; nunca vira caminho.
- **Gravar:** escreve em `attachments/.tmp/`, renomeia para o nome final e só então grava a linha numa transação. Se a linha falhar, apaga o arquivo novo.
- **Trocar e remover:** o anexo antigo ganha `deleted_at` (não aparece na Lixeira). A limpeza da Lixeira apaga de vez as linhas com mais de 30 dias. A limpeza de órfãos roda na partida, depois da cópia e da Lixeira: apaga arquivos sem linha com mais de 1 hora e a pasta `.tmp/`.
- **Abrir (muda o ADR 0005):** `Content-Disposition: inline; filename*=UTF-8''…`, `Content-Type` = tipo guardado, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Cross-Origin-Resource-Policy: same-origin` e CSP `default-src 'none'; img-src 'self'; style-src 'unsafe-inline'`, sem `sandbox`, que bloqueia o leitor de PDF do Edge. Se o leitor de PDF do Edge recusar a CSP, ela sai só do PDF, e o resto fica.
- **Cópias:** `backupDatabase` copia `attachments/` (menos `.tmp/`) para a pasta da cópia, e o manifest ganha `counts.attachments` e `attachmentsBytes`.

Consequências: cada cópia leva todos os anexos (100 MB de anexos ocupam 3 GB nas 30 cópias). Ainda não existe `restore.ts`: hoje só dá para provar que a cópia contém os arquivos.
