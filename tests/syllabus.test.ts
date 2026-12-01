import { describe, expect, it } from "vitest";
import { groupSyllabusItems } from "@/lib/syllabus";

describe("Syllabus grouping", () => {
  it("groups consecutive items with the same contentType (e.g. SEMINÁRIO) and sums totalHours", () => {
    const result = groupSyllabusItems([
      {
        order: 1,
        contentType: "MÓDULO I",
        contentName: "Fundamentos Teóricos",
        hours: 20,
      },
      {
        order: 2,
        contentType: "SEMINÁRIO",
        contentName: "Palestra de Abertura",
        hours: 4,
      },
      {
        order: 3,
        contentType: "SEMINÁRIO",
        contentName: "Palestra de Encerramento",
        hours: 4,
      },
      {
        order: 4,
        contentType: "MÓDULO II",
        contentName: "Práticas Pedagógicas",
        hours: 20,
      },
    ]);

    expect(result.totalHours).toBe(48);
    expect(result.rows).toHaveLength(4);

    expect(result.rows[0].isFirstInGroup).toBe(true);
    expect(result.rows[0].rowSpan).toBe(1);

    expect(result.rows[1].contentType).toBe("SEMINÁRIO");
    expect(result.rows[1].isFirstInGroup).toBe(true);
    expect(result.rows[1].rowSpan).toBe(2);

    expect(result.rows[2].isFirstInGroup).toBe(false);
    expect(result.rows[2].rowSpan).toBe(0);

    expect(result.rows[3].isFirstInGroup).toBe(true);
    expect(result.rows[3].rowSpan).toBe(1);
  });
});
