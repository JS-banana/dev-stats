import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { backfill } from "../src/backfill.js";

const makeRoot = () => mkdtemp(join(tmpdir(), "dev-stats-"));
const now = new Date("2027-01-04T03:00:00Z");
const from = "2026-12-28";
function week(start = from) {
  return Array.from({ length: 7 }, (_, i) => ({
    range: { date: new Date(Date.parse(start) + 86400000 * i).toISOString().slice(0, 10) },
    grand_total: { total_seconds: i * 10, ai_input_tokens: i },
    projects: [{ name: "confidential" }],
    languages: [{ name: "TypeScript", total_seconds: i * 10 }],
  }));
}
const path = (root: string) => join(root, "data/2026/12/2026-W53.json");

describe("backfill", () => {
  it("fills closed weeks once and never renders old cards or exports raw data", async () => {
    const root = await makeRoot();
    const requests: string[] = [];
    const fetch: typeof globalThis.fetch = async (url) => {
      requests.push(String(url));
      return Response.json({ data: week().reverse() });
    };
    const options = { root, from, now, fetch, token: "mock-token" };
    await backfill(options);
    const first = await readFile(path(root), "utf8");
    expect(JSON.parse(first)).toMatchObject({
      week: { id: "2026-W53" },
      totals: { totalSeconds: 210 },
      ai: { inputTokens: 21 },
    });
    expect(JSON.parse(first).days[0].date).toBe(from);
    expect(first).not.toMatch(/confidential|mock-token/);
    await expect(readFile(join(root, "assets/wakatime-ai.svg"))).rejects.toMatchObject({
      code: "ENOENT",
    });
    await backfill({ ...options, now: new Date("2027-01-05T00:00:00Z") });
    expect(requests).toHaveLength(1);
    expect(await readFile(path(root), "utf8")).toBe(first);
  });
  it.each(
    [
      [],
      week().slice(1),
      [...week().slice(1), week()[1]],
      week("2026-12-21"),
      [{ range: { date: from } }, ...week().slice(1)],
      [{ ...week()[0], grand_total: { total_seconds: -1 } }, ...week().slice(1)],
    ].map((data) => ({ data })),
  )("rejects missing, duplicate, invalid or out-of-range days", async ({ data }) => {
    const root = await makeRoot();
    await expect(
      backfill({ root, from, now, token: "test", fetch: async () => Response.json({ data }) }),
    ).rejects.toThrow();
    await expect(readFile(path(root))).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("accepts an offline daily export with no network and ignores unrelated days", async () => {
    const root = await makeRoot();
    const file = join(root, "daily.json");
    await writeFile(
      file,
      JSON.stringify({
        days: [...week("2026-12-21"), ...week()].map(({ range, ...day }) => ({
          ...day,
          date: range.date,
        })),
      }),
    );
    await backfill({ root, from, now, file });
    expect(JSON.parse(await readFile(path(root), "utf8")).totals.totalSeconds).toBe(210);
  });
  it("retains recovered weeks but reports partial success as failure", async () => {
    const root = await makeRoot();
    await expect(
      backfill({
        root,
        from: "2026-12-21",
        now,
        token: "test",
        fetch: async (url) =>
          String(url).includes("start=2026-12-21")
            ? new Response("private", { status: 402 })
            : Response.json({ data: week() }),
      }),
    ).rejects.toThrow(/2026-W52/);
    expect(JSON.parse(await readFile(path(root), "utf8")).days).toHaveLength(7);
  });
});
