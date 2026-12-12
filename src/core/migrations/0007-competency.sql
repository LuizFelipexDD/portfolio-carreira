-- Competência (GLOSSARY), ticket 601a, ADR 0008. Só aditiva (ADR 0007): 5 tabelas novas e índices, nada nas antigas.
-- name_key é calculado só no core (aparado, NFC, minúsculas pt-BR); único entre as ativas.
-- As ligações nunca somem ao apagar ou restaurar (ADR 0002): só o purge apaga de vez, pelo CASCADE dos dois lados.
CREATE TABLE competency (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('technical', 'behavioral')),
  current_level INTEGER CHECK (current_level IS NULL OR current_level BETWEEN 1 AND 5),
  target_level INTEGER CHECK (target_level IS NULL OR target_level BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE UNIQUE INDEX competency_name_key_idx ON competency (name_key) WHERE deleted_at IS NULL;

CREATE TABLE delivery_competency (
  delivery_id INTEGER NOT NULL REFERENCES delivery (id) ON DELETE CASCADE,
  competency_id INTEGER NOT NULL REFERENCES competency (id) ON DELETE CASCADE,
  PRIMARY KEY (delivery_id, competency_id)
);
CREATE INDEX delivery_competency_competency_idx ON delivery_competency (competency_id);

CREATE TABLE course_competency (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  competency_id INTEGER NOT NULL REFERENCES competency (id) ON DELETE CASCADE,
  PRIMARY KEY (course_id, competency_id)
);
CREATE INDEX course_competency_competency_idx ON course_competency (competency_id);

CREATE TABLE feedback_competency (
  feedback_id INTEGER NOT NULL REFERENCES feedback (id) ON DELETE CASCADE,
  competency_id INTEGER NOT NULL REFERENCES competency (id) ON DELETE CASCADE,
  PRIMARY KEY (feedback_id, competency_id)
);
CREATE INDEX feedback_competency_competency_idx ON feedback_competency (competency_id);

-- No máximo 1 Competência por Ação: a chave é a própria Ação.
CREATE TABLE pdi_action_competency (
  pdi_action_id INTEGER PRIMARY KEY REFERENCES pdi_action (id) ON DELETE CASCADE,
  competency_id INTEGER NOT NULL REFERENCES competency (id) ON DELETE CASCADE
);
CREATE INDEX pdi_action_competency_competency_idx ON pdi_action_competency (competency_id);
