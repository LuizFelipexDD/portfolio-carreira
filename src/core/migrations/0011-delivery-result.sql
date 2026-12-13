-- 702 (ADR 0011): Resultado dentro da Entrega. Só aditiva (ADR 0007): a tabela outcome fica, com merged_at.
ALTER TABLE delivery ADD COLUMN result TEXT;
ALTER TABLE delivery ADD COLUMN result_metric TEXT;
ALTER TABLE outcome ADD COLUMN merged_at TEXT;
