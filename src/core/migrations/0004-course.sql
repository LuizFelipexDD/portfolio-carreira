-- Curso (GLOSSARY), ticket 202. Só aditiva (ADR 0007): uma tabela nova e um índice, nada nas tabelas antigas.
-- status fica em inglês no banco; a tela traduz. Em andamento nunca guarda data de conclusão. Apagar só preenche deleted_at.
CREATE TABLE course (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  institution TEXT,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed')),
  completed_on TEXT,
  hours INTEGER CHECK (hours IS NULL OR hours > 0),
  learned TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK (status = 'completed' OR completed_on IS NULL)
);

CREATE INDEX course_status_idx ON course (status) WHERE deleted_at IS NULL;
