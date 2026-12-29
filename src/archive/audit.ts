import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { calendarDate, getIsoWeekWindow, shiftDate } from "../date/week.js";
import { aggregateDays } from "../wakatime/normalize.js";
import type { WeeklyArchive } from "../wakatime/types.js";
import { archiveFile } from "./write.js";

export function checkTimeline(archives: WeeklyArchive[], today: string) {
  if (!archives.length) throw new Error("Archive is empty");
  let expected = archives[0].week.start;
  for (const archive of archives) {
    const { week, days, ai, totals } = archive;
    const iso = getIsoWeekWindow(new Date(expected));
    if (
      week.start !== iso.start ||
      week.end !== iso.end ||
      week.id !== iso.id ||
      week.start > today
    ) {
      throw new Error("Check archive sequence at " + expected);
    }
    const end = week.end < today ? week.end : today;
    if (
      shiftDate(expected, days.length - 1) !== end ||
      days.some((day, i) => day.date !== shiftDate(expected, i))
    ) {
      throw new Error("Unexpected daily dates in " + week.id);
    }
    const sum = aggregateDays(days, archive);
    if (
      sum.totals.totalSeconds !== totals.totalSeconds ||
      sum.totals.dailyAverageSeconds !== totals.dailyAverageSeconds ||
      sum.ai.inputTokens !== ai.inputTokens ||
      sum.ai.outputTokens !== ai.outputTokens ||
      sum.ai.promptEventsTotal !== ai.promptEventsTotal ||
      sum.ai.lineChangesTotal !== ai.lineChangesTotal ||
      sum.ai.agentTotalCost !== ai.agentTotalCost
    ) {
      throw new Error("Inconsistent weekly totals in " + week.id);
    }
    expected = shiftDate(expected, 7);
  }
  if (expected <= today) throw new Error("Missing archive starting " + expected);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const paths = (await readdir("data", { recursive: true }))
    .filter((p) => p.endsWith(".json"))
    .sort();
  const archives = await Promise.all(
    paths.map(async (path) => {
      const file = join("data", path);
      const archive: WeeklyArchive = JSON.parse(await readFile(file, "utf8"));
      if (archiveFile(".", archive.week) !== file)
        throw new Error("Unexpected archive path " + file);
      return archive;
    }),
  );
  checkTimeline(archives, calendarDate(new Date(), process.argv[2] ?? "Asia/Shanghai"));
  console.log("Verified " + archives.length + " continuous weeks through today");
}
