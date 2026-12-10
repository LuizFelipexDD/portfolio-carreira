-- Resultado (GLOSSARY), ticket 203. Só aditiva (ADR 0007): duas tabelas novas e um índice, nada nas tabelas antigas.
-- A ligação com a Entrega nunca some ao apagar ou restaurar (ADR 0002): só o purge apaga de vez, e o CASCADE leva
-- apenas as ligações do item purgado. A leitura esconde a Entrega que está na Lixeira.
CREATE TABLE outcome (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  metric TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE outcome_delivery (
  outcome_id INTEGER NOT NULL REFERENCES outcome (id) ON DELETE CASCADE,
  delivery_id INTEGER NOT NULL REFERENCES delivery (id) ON DELETE CASCADE,
  PRIMARY KEY (outcome_id, delivery_id)
);

CREATE INDEX outcome_delivery_delivery_idx ON outcome_delivery (delivery_id);
