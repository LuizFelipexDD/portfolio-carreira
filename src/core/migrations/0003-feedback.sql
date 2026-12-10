-- Feedback (GLOSSARY), ticket 201. Só aditiva (ADR 0007): uma tabela nova e um índice, nada nas tabelas do M1.
-- Os textos de context e type ficam em inglês no banco; a tela traduz. Apagar só preenche deleted_at (Lixeira).
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  giver TEXT,
  context TEXT CHECK (context IN ('one_on_one', 'appraisal', 'informal')),
  said TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'praise' CHECK (type IN ('praise', 'improvement')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX feedback_date_idx ON feedback (date) WHERE deleted_at IS NULL;
