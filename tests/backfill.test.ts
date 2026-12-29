import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli.js";
import { describe, expect, it } from "vitest";

import { backfill, finalizePrevious } from "../src/backfill.js";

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

describe("finalizePrevious", () => {
  it("refreshes the unfinished Sunday only, leaves the card alone and runs once", async () => {
    const root = await makeRoot();
    const { cards } = await runCli(["--root", root, "--now", "2027-01-03T04:00:00Z"], {
      env: { WAKATIME_API_KEY: "test" },
      fetch: async () => Response.json({ data: week() }),
    });
    const card = await readFile(cards.languagePath, "utf8");
    const calls: string[] = [];
    const options = {
      root,
      now,
      token: "test",
      fetch: async (url: URL | Request | string) => {
        calls.push(String(url));
        return Response.json({
          data: [{ ...week()[6], grand_total: { total_seconds: 90, ai_input_tokens: 10 } }],
        });
      },
    };
    await finalizePrevious(options);
    await finalizePrevious(options);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("start=2027-01-03&end=2027-01-03");
    const closed = JSON.parse(await readFile(path(root), "utf8"));
    expect(closed.days).toHaveLength(7);
    expect(closed.totals.totalSeconds).toBe(240);
    expect(closed.ai.inputTokens).toBe(25);
    expect(await readFile(cards.languagePath, "utf8")).toBe(card);
  });
  it("keeps the last good JSON on incomplete refresh", async () => {
    const root = await makeRoot();
    await runCli(["--root", root, "--now", "2027-01-03T04:00:00Z"], {
      env: { WAKATIME_API_KEY: "test" },
      fetch: async () => Response.json({ data: week() }),
    });
    const before = await readFile(path(root), "utf8");
    await expect(
      finalizePrevious({
        root,
        now,
        token: "test",
        fetch: async () => Response.json({ data: [] }),
      }),
    ).rejects.toThrow();
    expect(await readFile(path(root), "utf8")).toBe(before);
  });
});

it("only revisits provisional archives on request and blocks a daily regression", async () => {
  const root = await makeRoot();
  await runCli(["--root", root, "--now", "2027-01-03T04:00:00Z"], {
    env: { WAKATIME_API_KEY: "test" },
    fetch: async () => Response.json({ data: week() }),
  });
  const before = await readFile(path(root), "utf8");
  const options = {
    root,
    from,
    token: "test",
    now,
    finalize: true,
    fetch: async () =>
      Response.json({ data: [{ ...week()[6], grand_total: { total_seconds: 0 } }] }),
  };
  await backfill({ ...options, finalize: false });
  await expect(backfill(options)).rejects.toThrow(/2026-W53/);
  expect(await readFile(path(root), "utf8")).toBe(before);
});

it("refreshes complete weeks only when explicitly requested, without timestamp-only churn", async () => {
  const root = await makeRoot();
  const options = {
    root,
    from,
    now,
    token: "mock",
    fetch: async () => Response.json({ data: week() }),
  };
  await backfill(options);
  const refreshed = {
    ...options,
    now: new Date("2027-01-06T00:00:00Z"),
    refresh: true,
    fetch: async () =>
      Response.json({
        data: week().map((day) => ({
          ...day,
          grand_total: { ...day.grand_total, ai_model_total_cost: 3 },
        })),
      }),
  };
  await backfill(refreshed);
  const updated = await readFile(path(root), "utf8");
  expect(JSON.parse(updated).ai.agentTotalCost).toBe(21);
  await backfill({ ...refreshed, now: new Date("2027-01-07T00:00:00Z") });
  expect(await readFile(path(root), "utf8")).toBe(updated);
});
