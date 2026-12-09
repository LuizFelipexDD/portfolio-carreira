-- PDI (GLOSSARY) com os 3 blocos e as Ações do PDI. Só aditiva (ADR 0007): nada de DROP nem RENAME.
-- Um único PDI ativo, a linha id 1. Prazo da Ação em AAAA-MM-DD; a obrigatoriedade fica na validação (spec M1).
-- Sem coluna de Competência: a ligação virá numa tabela de ligação (ADR 0002).
CREATE TABLE pdi (
  id INTEGER PRIMARY KEY,
  short_goal TEXT,
  medium_goal TEXT,
  long_goal TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO pdi (id, created_at, updated_at)
VALUES (1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE TABLE pdi_action (
  id INTEGER PRIMARY KEY,
  pdi_id INTEGER NOT NULL REFERENCES pdi (id),
  term TEXT NOT NULL CHECK (term IN ('short', 'medium', 'long')),
  title TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX pdi_action_block_idx ON pdi_action (pdi_id, term, due_date) WHERE deleted_at IS NULL;
