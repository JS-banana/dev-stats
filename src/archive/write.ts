import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { renderHtmlPreview } from "../render/html-preview.js";
import { renderAllCards } from "../render/svg-card.js";
import type { WeeklyArchive } from "../wakatime/types.js";

export interface ArchiveWriteResult {
  archivePath: string;
  cards: {
    languagePath: string;
    aiPath: string;
    languageDarkPath: string;
    aiDarkPath: string;
  };
  previewPath: string;
}

export function archiveFile(root: string, week: WeeklyArchive["week"]) {
  const [year, month] = week.start.split("-");
  return join(root, "data", year, month, week.id + ".json");
}

// Compare individual observations. Older archives used rolling weekly totals.
export function assertNoLoss(saved: WeeklyArchive, next: WeeklyArchive) {
  for (const old of saved.days) {
    const day = next.days.find((item) => item.date === old.date);
    const losses: string[] = [];
    if ((day?.totalSeconds ?? 0) < old.totalSeconds) losses.push("seconds");
    if ((day?.ai.inputTokens ?? 0) < old.ai.inputTokens) losses.push("input tokens");
    if ((day?.ai.outputTokens ?? 0) < old.ai.outputTokens) losses.push("output tokens");
    if ((day?.ai.lineChangesTotal ?? 0) < old.ai.lineChangesTotal) losses.push("AI lines");
    if ((day?.ai.humanLineChangesTotal ?? 0) < old.ai.humanLineChangesTotal)
      losses.push("human lines");
    if ((day?.ai.promptEventsTotal ?? 0) < old.ai.promptEventsTotal) losses.push("prompts");
    if ((day?.ai.agentTotalCost ?? 0) < old.ai.agentTotalCost) losses.push("estimated cost");
    if (old.languages.length > 0 && !day?.languages.length) losses.push("languages");
    if (losses.length)
      throw new Error("Activity decreased on " + old.date + " (" + losses.join(", ") + ")");
  }
}

export async function writeWeek(root: string, archive: WeeklyArchive, createOnly = false) {
  const path = archiveFile(root, archive.week);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(archive, null, 2) + "\n", { flag: createOnly ? "wx" : "w" });
  return path;
}

export async function writeArchiveArtifacts(
  root: string,
  archive: WeeklyArchive,
): Promise<ArchiveWriteResult> {
  const assetsDir = join(root, "assets");
  const publicDir = join(root, "public");
  await Promise.all([mkdir(assetsDir, { recursive: true }), mkdir(publicDir, { recursive: true })]);

  const languagePath = join(assetsDir, "wakatime-language.svg");
  const aiPath = join(assetsDir, "wakatime-ai.svg");
  const languageDarkPath = join(assetsDir, "wakatime-language-dark.svg");
  const aiDarkPath = join(assetsDir, "wakatime-ai-dark.svg");
  const previewPath = join(publicDir, "preview.html");
  const cards = renderAllCards(archive);

  const archivePath = await writeWeek(root, archive);
  await writeFile(languagePath, cards.language);
  await writeFile(aiPath, cards.ai);
  await writeFile(languageDarkPath, cards.languageDark);
  await writeFile(aiDarkPath, cards.aiDark);
  await writeFile(previewPath, renderHtmlPreview());

  return {
    archivePath,
    cards: { languagePath, aiPath, languageDarkPath, aiDarkPath },
    previewPath,
  };
}
