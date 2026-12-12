import { APPRAISAL_UI } from "./appraisalUi.tsx";
import { COMPETENCY_UI } from "./competencyUi.tsx";
import { COURSE_UI } from "./courseUi.tsx";
import { FEEDBACK_UI } from "./feedbackUi.tsx";
import { OUTCOME_UI } from "./outcomeUi.tsx";
import type { RecordKindUi } from "./records.ts";

/** Tipos simples de registro (R3): cada tipo novo entra com uma linha aqui e o seu arquivo de interface. */
export const RECORD_KINDS: readonly RecordKindUi[] = [FEEDBACK_UI, OUTCOME_UI, COURSE_UI, COMPETENCY_UI, APPRAISAL_UI];
