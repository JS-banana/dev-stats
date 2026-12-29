import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";

import { archiveFile, assertNoLoss, writeWeek } from "./archive/write.js";
import { calendarDate, getIsoWeekWindow, shiftDate } from "./date/week.js";
import { WakaTimeClient } from "./wakatime/client.js";
import { aggregateDays, normalizeWakaTimeWeek } from "./wakatime/normalize.js";
import type { WakaTimeSummaryDay, WeeklyArchive } from "./wakatime/types.js";
import { checkedDays } from "./wakatime/validate.js";

interface BackfillOptions {
  root: string;
  from: string;
  now: Date;
  timezone?: string;
  token?: string;
  fetch?: typeof fetch;
  file?: string;
  finalize?: boolean;
  refresh?: boolean;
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
  finalize = false,
  refresh = false,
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
  for (let monday = from; monday < current.start; monday = shiftDate(monday, 7)) {
    const week = getIsoWeekWindow(new Date(monday));
    const path = archiveFile(root, week);
    const exists = existsSync(path);
    if (exists && !finalize && !refresh) continue;
    try {
      const saved: WeeklyArchive | undefined = exists
        ? JSON.parse(await readFile(path, "utf8"))
        : undefined;
      // Everything before the last sync day is settled. Refresh its partial
      // day and the remainder, including Sunday night, after the week ends.
      const savedDate = saved && calendarDate(new Date(saved.generatedAt), timezone);
      const start = !refresh && savedDate ? savedDate : monday;
      if (start > week.end) continue;
      const prefix = saved?.days.filter((day) => day.date < start) ?? [];
      if (
        (saved && saved.week.id !== week.id) ||
        shiftDate(monday, prefix.length) !== start ||
        prefix.some((day, i) => day.date !== shiftDate(monday, i))
      ) {
        throw new Error("Invalid stored week");
      }
      const data = client
        ? (await client.fetchSummaries({ start, end: week.end, timezone })).data
        : exported?.filter(
            (day) => day.range?.date && day.range.date >= start && day.range.date <= week.end,
          );
      const days = checkedDays(data, start, week.end);
      const options = { week, generatedAt: now.toISOString() };
      const tail = normalizeWakaTimeWeek({ summaries: { data: days } }, options);
      const archive = aggregateDays([...prefix, ...tail.days], options);
      if (saved) {
        assertNoLoss(saved, archive);
        if (
          savedDate &&
          savedDate > week.end &&
          isDeepStrictEqual({ ...archive, generatedAt: saved.generatedAt }, saved)
        )
          continue;
      }
      await writeWeek(root, archive, !saved);
      console.log((saved ? "Finalized " : "Recovered ") + week.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const safe =
        /^(WakaTime request failed:|Invalid or missing summary|Duplicate or unexpected|Missing daily|Activity decreased)/.test(
          message,
        );
      failed.push(week.id + " (" + (safe ? message : "cannot validate or write summaries") + ")");
    }
  }
  if (failed.length) throw new Error("Unresolved weeks: " + failed.join(", "));
}

export function finalizePrevious(options: Omit<BackfillOptions, "from" | "file" | "finalize">) {
  const today = calendarDate(options.now, options.timezone ?? "Asia/Shanghai");
  return backfill({
    ...options,
    from: shiftDate(getIsoWeekWindow(new Date(today)).start, -7),
    finalize: true,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { values } = parseArgs({
    options: {
      from: { type: "string" },
      previous: { type: "boolean" },
      refresh: { type: "boolean" },
      timezone: { type: "string" },
      file: { type: "string" },
      root: { type: "string" },
    },
  });
  const options = {
    root: values.root ?? process.cwd(),
    timezone: values.timezone,
    now: new Date(),
    token: process.env.WAKATIME_API_KEY,
  };
  if (values.previous && (values.from || values.file || values.refresh))
    throw new Error("--previous cannot be combined with --file, --refresh or --from");
  const run = values.previous
    ? finalizePrevious(options)
    : backfill({
        ...options,
        from: values.from ?? "",
        file: values.file,
        refresh: values.refresh,
      });
  run.catch((e: unknown) => {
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
