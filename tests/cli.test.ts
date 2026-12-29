import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runCli } from "../src/cli.js";

describe("runCli", () => {
  it("generates artifacts from a fixture bundle", async () => {
    const root = await mkdtemp(join(tmpdir(), "ai-wakatime-cli-"));

    const result = await runCli([
      "--fixture",
      "tests/fixtures/wakatime-week.json",
      "--root",
      root,
      "--now",
      "2026-05-30T00:00:00.000Z",
    ]);

    expect(result.week.id).toBe("2026-W22");
    await expect(readFile(join(root, "data/2026/05/2026-W22.json"), "utf8")).resolves.toContain(
      '"generatedAt": "2026-05-30T00:00:00.000Z"',
    );
    await expect(readFile(join(root, "assets/wakatime-language.svg"), "utf8")).resolves.toContain(
      "Weekly Coding Stats",
    );
    await expect(readFile(join(root, "assets/wakatime-ai.svg"), "utf8")).resolves.toContain(
      "Weekly AI Stats",
    );
  });

  it("fails before network work when no API key is available", async () => {
    await expect(runCli(["--root", "/tmp/noop"], { env: {} })).rejects.toThrow(
      "WAKATIME_API_KEY is required",
    );
  });

  it("uses local Monday at a UTC Sunday boundary and excludes future days", async () => {
    const calls: string[] = [];
    const fetchMock = (async (input: string | URL | Request) => {
      calls.push(String(input));
      return Response.json({
        data: [
          { range: { date: "2026-12-28" }, grand_total: { total_seconds: 120 }, languages: [] },
        ],
      });
    }) as typeof fetch;

    const result = await runCli(
      [
        "--root",
        await mkdtemp(join(tmpdir(), "ai-wakatime-cli-")),
        "--now",
        "2026-12-27T17:00:00.000Z",
        "--timezone",
        "Asia/Shanghai",
      ],
      {
        env: { WAKATIME_API_KEY: "secret" },
        fetch: fetchMock,
      },
    );

    const week = JSON.parse(await readFile(result.archivePath, "utf8"));
    expect(week.week.end).toBe("2027-01-03");
    expect(week.totals.dailyAverageSeconds).toBe(120);
    expect(calls).toEqual([
      "https://api.wakatime.com/api/v1/users/current/summaries?start=2026-12-28&end=2026-12-28&timezone=Asia%2FShanghai",
    ]);
  });
});

it("does not replace live JSON or cards with a lower reading", async () => {
  const root = await mkdtemp(join(tmpdir(), "dev-stats-"));
  const args = ["--root", root, "--now", "2026-12-28T06:00:00Z"];
  const deps = (seconds: number) => ({
    env: { WAKATIME_API_KEY: "test" },
    fetch: async () =>
      Response.json({
        data: [
          {
            range: { date: "2026-12-28" },
            grand_total: { total_seconds: seconds },
            languages: [{ name: "TypeScript", total_seconds: seconds }],
          },
        ],
      }),
  });
  const result = await runCli(args, deps(240));
  const json = await readFile(result.archivePath, "utf8");
  const svg = await readFile(result.cards.languagePath, "utf8");
  await expect(runCli(args, deps(0))).rejects.toThrow("Activity decreased");
  expect(await readFile(result.archivePath, "utf8")).toBe(json);
  expect(await readFile(result.cards.languagePath, "utf8")).toBe(svg);
});
