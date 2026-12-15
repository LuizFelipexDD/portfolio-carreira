// Ticket 803 · Critérios 2 e 3: o texto de "Copiar como texto" (docs/design/M8.md §4), função pura da tela.
import { describe, expect, it } from "vitest";
import type { Prepare } from "./api.ts";
import { prepareText } from "./prepareText.ts";

const empty: Prepare = {
  period: {
    kind: "since-appraisal",
    from: "2026-07-01",
    to: "2026-12-14",
    appraisalId: 3,
    range: "De 1 de julho a 14 de dezembro de 2026",
    label: "De 1 de julho a 14 de dezembro de 2026, desde a Avaliação 2026-S1.",
  },
  sinceAppraisalAvailable: true,
  appraisals: [],
  deliveries: [],
  praises: [],
  improvements: [],
  courses: [],
  actions: [],
  counts: { deliveries: 0, praises: 0, improvements: 0, courses: 0, actions: 0 },
  coursesWithoutDate: 0,
  actionsWithoutDate: 0,
};

describe("803 · Texto para copiar", () => {
  it("Critérios 2 e 3 · período, depois os 5 grupos na ordem da tela, um item por linha com hífen", () => {
    const data: Prepare = {
      ...empty,
      deliveries: [
        {
          id: 1,
          date: "2026-12-07",
          title: "Migração do deploy para AWS",
          result: "reduzi o tempo de deploy pela metade",
          resultMetric: "40%\n2 h por deploy",
        },
        { id: 2, date: "2026-11-15", title: "Sem resultado", result: null, resultMetric: null },
      ],
      praises: [
        {
          id: 1,
          date: "2026-11-20",
          title: "Apresentação do trimestre",
          context: "one_on_one",
          giver: "Tschumi",
          said: "Ótima clareza nos números.",
        },
      ],
      improvements: [{ id: 2, date: "2026-10-01", title: null, context: null, giver: null, said: "Avise\nantes." }],
      courses: [{ id: 1, name: "Docker na prática", institution: "Alura", completedOn: "2026-10-02" }],
      actions: [
        {
          id: 1,
          title: "Apresentar o resultado do squad",
          goalText: "Liderar rituais",
          term: "short",
          doneOn: "2026-09-10",
        },
      ],
    };
    expect(prepareText(data)).toBe(
      [
        "Preparar 1:1 · de 01/07/2026 a 14/12/2026 (desde a Avaliação 2026-S1)",
        "",
        "Entregas (2)",
        "- 07/12/2026 · Migração do deploy para AWS · Resultado: reduzi o tempo de deploy pela metade (40%; 2 h por deploy)",
        "- 15/11/2026 · Sem resultado",
        "Elogios (1)",
        '- 20/11/2026 · Apresentação do trimestre · 1:1 com Tschumi: "Ótima clareza nos números."',
        "Pontos de melhoria (1)",
        '- 01/10/2026: "Avise antes."',
        "Cursos concluídos (1)",
        "- 02/10/2026 · Docker na prática · Alura",
        "Ações feitas (1)",
        "- 10/09/2026 · Apresentar o resultado do squad · Objetivo: Liderar rituais · Curto prazo",
      ].join("\n"),
    );
  });

  it("Critério 2 · grupo vazio fica de fora; tudo vazio deixa só o período", () => {
    const onlyCourse: Prepare = {
      ...empty,
      courses: [{ id: 1, name: "Oratória", institution: null, completedOn: "2026-12-01" }],
    };
    expect(prepareText(onlyCourse)).toBe(
      "Preparar 1:1 · de 01/07/2026 a 14/12/2026 (desde a Avaliação 2026-S1)\n\nCursos concluídos (1)\n- 01/12/2026 · Oratória",
    );
    expect(prepareText(empty)).toBe("Preparar 1:1 · de 01/07/2026 a 14/12/2026 (desde a Avaliação 2026-S1)");
  });

  it("O motivo do período vem da frase do core, em cada tipo de período", () => {
    const head = (label: string) =>
      prepareText({ ...empty, period: { ...empty.period, label: `${empty.period.range}, ${label}.` } });
    expect(head("os últimos 3 meses")).toBe("Preparar 1:1 · de 01/07/2026 a 14/12/2026 (os últimos 3 meses)");
    expect(head("as datas que você escolheu")).toMatch(/\(as datas que você escolheu\)$/);
  });
});
