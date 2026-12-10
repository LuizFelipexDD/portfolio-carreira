-- Vários Objetivos por prazo do PDI (GLOSSARY), ticket 302. Só aditiva (ADR 0007): uma tabela nova, uma coluna nova
-- em pdi_action e dois índices. As colunas antigas pdi.short_goal, medium_goal e long_goal ficam como estão (o código
-- antigo ainda lê, no caminho de volta) e o código novo não as usa mais.
CREATE TABLE pdi_goal (
  id INTEGER PRIMARY KEY,
  pdi_id INTEGER NOT NULL REFERENCES pdi (id),
  term TEXT NOT NULL CHECK (term IN ('short', 'medium', 'long')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

ALTER TABLE pdi_action ADD COLUMN goal_id INTEGER REFERENCES pdi_goal (id) ON DELETE CASCADE;

CREATE INDEX pdi_goal_pdi_term_idx ON pdi_goal (pdi_id, term);
CREATE INDEX pdi_action_goal_idx ON pdi_action (goal_id);

-- Regra 2: o texto antigo de cada prazo vira o 1º Objetivo. Sem texto, mas com Ações (Lixeira incluída), nasce
-- "Sem objetivo definido" para nenhuma Ação ficar sem Objetivo. Sem texto e sem Ações: nenhum Objetivo.
-- Ordem curto, médio, longo: os ids seguem a ordem dos blocos.
INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at)
SELECT p.id, 'short',
  CASE WHEN TRIM(COALESCE(p.short_goal, '')) <> '' THEN TRIM(p.short_goal) ELSE 'Sem objetivo definido' END,
  p.updated_at, p.updated_at
FROM pdi p
WHERE p.id = 1
  AND (TRIM(COALESCE(p.short_goal, '')) <> ''
    OR EXISTS (SELECT 1 FROM pdi_action a WHERE a.pdi_id = p.id AND a.term = 'short'));

INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at)
SELECT p.id, 'medium',
  CASE WHEN TRIM(COALESCE(p.medium_goal, '')) <> '' THEN TRIM(p.medium_goal) ELSE 'Sem objetivo definido' END,
  p.updated_at, p.updated_at
FROM pdi p
WHERE p.id = 1
  AND (TRIM(COALESCE(p.medium_goal, '')) <> ''
    OR EXISTS (SELECT 1 FROM pdi_action a WHERE a.pdi_id = p.id AND a.term = 'medium'));

INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at)
SELECT p.id, 'long',
  CASE WHEN TRIM(COALESCE(p.long_goal, '')) <> '' THEN TRIM(p.long_goal) ELSE 'Sem objetivo definido' END,
  p.updated_at, p.updated_at
FROM pdi p
WHERE p.id = 1
  AND (TRIM(COALESCE(p.long_goal, '')) <> ''
    OR EXISTS (SELECT 1 FROM pdi_action a WHERE a.pdi_id = p.id AND a.term = 'long'));

-- Toda Ação, inclusive a da Lixeira, fica debaixo do Objetivo do seu prazo. Só goal_id muda; o resto da linha fica igual.
UPDATE pdi_action
SET goal_id = (
  SELECT g.id FROM pdi_goal g WHERE g.pdi_id = pdi_action.pdi_id AND g.term = pdi_action.term ORDER BY g.id LIMIT 1
);
