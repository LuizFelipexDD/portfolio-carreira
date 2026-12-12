-- 603a (ADR 0009): um anexo ativo por Curso ou Avaliação. Só aditiva.
-- Trocar ou remover marca o antigo com deleted_at; a limpeza da Lixeira apaga de vez depois de 30 dias.
CREATE TABLE attachment (
  id INTEGER PRIMARY KEY,
  course_id INTEGER REFERENCES course (id) ON DELETE CASCADE,
  appraisal_id INTEGER REFERENCES appraisal (id) ON DELETE CASCADE,
  stored_name TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK ((course_id IS NULL) <> (appraisal_id IS NULL))
);

CREATE UNIQUE INDEX attachment_one_active_per_owner
  ON attachment (coalesce(course_id, 0), coalesce(appraisal_id, 0))
  WHERE deleted_at IS NULL;
