-- Entrega (GLOSSARY). Datas do usuário em AAAA-MM-DD; momentos do sistema em ISO 8601 UTC (ADR 0002).
-- Os campos opcionais já ficam no banco para o M1.
CREATE TABLE delivery (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  what_was_done TEXT,
  value_delivered TEXT,
  challenges TEXT,
  how_solved TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX delivery_date_idx ON delivery (date DESC, id DESC) WHERE deleted_at IS NULL;
