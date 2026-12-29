import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { archiveFile, writeWeek } from "./archive/write.js";
import { calendarDate, getIsoWeekWindow, shiftDate } from "./date/week.js";
import { WakaTimeClient } from "./wakatime/client.js";
import { normalizeWakaTimeWeek } from "./wakatime/normalize.js";
import type { WakaTimeSummaryDay } from "./wakatime/types.js";
import { checkedDays } from "./wakatime/validate.js";

interface BackfillOptions {
  root: string;
  from: string;
  now: Date;
  timezone?: string;
  token?: string;
  fetch?: typeof fetch;
  file?: string;
}

async function readDays(file: string): Promise<WakaTimeSummaryDay[]> {
  const raw = JSON.parse(await readFile(file, "utf8"));
  const days = Array.isArray(raw) ? raw : (raw?.days ?? raw?.data);
  if (!Array.isArray(days)) throw new Error("Expected a WakaTime daily JSON export");
  return days.map((day: WakaTimeSummaryDay & { date?: string }) => {
    const date = day.range?.date ?? day.date;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid export date");
    return { ...day, range: { date } };
  });
}

export async function backfill({
  root,
  from,
  now,
  timezone = "Asia/Shanghai",
  token,
  fetch,
  file,
}: BackfillOptions) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !Number.isFinite(Date.parse(from)) ||
    shiftDate(from, 0) !== from ||
    new Date(from).getUTCDay() !== 1
  ) {
    throw new Error("--from must be a Monday (YYYY-MM-DD)");
  }
  const current = getIsoWeekWindow(new Date(calendarDate(now, timezone)));
  if (from >= current.start) throw new Error("Only closed weeks can be backfilled");
  const exported = file ? await readDays(file) : undefined;
  const client = token && !file ? new WakaTimeClient({ apiKey: token, fetch }) : undefined;
  if (!client && !exported) throw new Error("Provide WAKATIME_API_KEY or --file");
  const failed: string[] = [];
  for (let start = from; start < current.start; start = shiftDate(start, 7)) {
    const week = getIsoWeekWindow(new Date(start));
    if (existsSync(archiveFile(root, week))) continue;
    try {
      const data = client
        ? (await client.fetchSummaries({ start, end: week.end, timezone })).data
        : exported?.filter(
            (day) => day.range?.date && day.range.date >= start && day.range.date <= week.end,
          );
      const days = checkedDays(data, start, week.end);
      const archive = normalizeWakaTimeWeek(
        { summaries: { data: days } },
        { week, generatedAt: now.toISOString() },
      );
      await writeWeek(root, archive, true);
      console.log("Recovered " + week.id);
    } catch (error) {
      failed.push(week.id);
      const message = error instanceof Error ? error.message : "";
      console.error(
        week.id +
          " " +
          (/^(WakaTime request failed:|Invalid or missing summary|Duplicate or unexpected|Missing daily)/.test(
            message,
          )
            ? message
            : "Cannot validate or write summaries"),
      );
    }
  }
  if (failed.length) throw new Error("Unresolved weeks: " + failed.join(", "));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { values } = parseArgs({
    options: {
      from: { type: "string" },
      timezone: { type: "string" },
      file: { type: "string" },
      root: { type: "string" },
    },
  });
  backfill({
    root: values.root ?? process.cwd(),
    from: values.from ?? "",
    timezone: values.timezone,
    file: values.file,
    now: new Date(),
    token: process.env.WAKATIME_API_KEY,
  }).catch((e: unknown) => {
    console.error(
      e instanceof SyntaxError
        ? "Invalid JSON export"
        : e instanceof Error
          ? e.message
          : "Recovery failed",
    );
    process.exitCode = 1;
  });
}
