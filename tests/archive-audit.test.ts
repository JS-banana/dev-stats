import { describe, expect, it } from "vitest";
import { checkTimeline } from "../src/archive/audit.js";
import { getIsoWeekWindow, shiftDate } from "../src/date/week.js";
import { normalizeWakaTimeWeek } from "../src/wakatime/normalize.js";

function makeWeek(date: string, length = 7) {
  const week = getIsoWeekWindow(new Date(date));
  const data = Array.from({ length }, (_, i) => ({
    range: { date: shiftDate(week.start, i) },
    grand_total: { total_seconds: 100, ai_input_tokens: i },
  }));
  return normalizeWakaTimeWeek(
    { summaries: { data } },
    { week, generatedAt: "2027-01-05T01:00:00Z" },
  );
}
describe("archive continuity", () => {
  const today = "2027-01-05";
  it("accepts the current partial week after ISO week 53", () => {
    expect(() => checkTimeline([makeWeek("2026-12-28"), makeWeek(today, 2)], today)).not.toThrow();
  });
  it("identifies the missing Monday even when the latest sync is green", () => {
    expect(() => checkTimeline([makeWeek("2026-12-21"), makeWeek(today, 2)], today)).toThrow(
      "2026-12-28",
    );
  });
  it("rejects wrong daily dates, stale tails and inconsistent weekly totals", () => {
    const week = makeWeek(today, 2);
    expect(() => checkTimeline([makeWeek(today, 1)], today)).toThrow(/dates/);
    week.ai.inputTokens++;
    expect(() => checkTimeline([week], today)).toThrow(/totals/);
    week.days[0].date = today;
    expect(() => checkTimeline([week], today)).toThrow(/dates/);
  });
});
