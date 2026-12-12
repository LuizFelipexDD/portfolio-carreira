-- Avaliação (GLOSSARY), ticket 602. Só aditiva (ADR 0007 e 0008): uma tabela nova e um índice, nada nas tabelas antigas.
-- Só o ciclo é obrigatório; ciclo repetido é permitido. "Até" antes de "De" é barrado no core. Apagar só preenche deleted_at.
CREATE TABLE appraisal (
  id INTEGER PRIMARY KEY,
  cycle TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT,
  grade TEXT,
  strengths TEXT,
  improvements TEXT,
  summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX appraisal_order_idx ON appraisal (COALESCE(period_end, period_start, substr(created_at, 1, 10)) DESC, id DESC)
  WHERE deleted_at IS NULL;
