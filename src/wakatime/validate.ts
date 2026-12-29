import { shiftDate } from "../date/week.js";
import type { WakaTimeSummaryDay } from "./types.js";

// An idle day has an explicit zero total. A missing day is not an idle day.
export function checkedDays(data: WakaTimeSummaryDay[] | undefined, start: string, end: string) {
  if (!Array.isArray(data) || data.length === 0) throw new Error("Missing daily summaries");
  const byDate = new Map(data.map((day) => [day?.range?.date, day]));
  const days: WakaTimeSummaryDay[] = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const day = byDate.get(date);
    const seconds = day?.grand_total?.total_seconds;
    if (!day || typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
      throw new Error("Invalid or missing summary for " + date);
    }
    if (
      day.languages !== undefined &&
      (!Array.isArray(day.languages) ||
        day.languages.some(
          (l) =>
            typeof l?.name !== "string" ||
            !Number.isFinite(l.total_seconds) ||
            (l.total_seconds ?? -1) < 0,
        ))
    ) {
      throw new Error("Invalid languages for " + date);
    }
    days.push(day);
  }
  if (days.length !== data.length) throw new Error("Duplicate or unexpected summary dates");
  return days;
}
