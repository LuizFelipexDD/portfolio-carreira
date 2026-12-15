-- 802 (ADR 0007): data em que a Ação do PDI foi feita (AAAA-MM-DD), gravada só pelo core. Só aditiva.
-- As Ações já feitas ficam sem data (NULL): nenhuma data é inventada.
ALTER TABLE pdi_action ADD COLUMN done_on TEXT;
