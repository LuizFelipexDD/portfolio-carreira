-- 701: título opcional do Feedback. Só aditiva (ADR 0007): Feedback antigo fica com title NULL.
ALTER TABLE feedback ADD COLUMN title TEXT;
