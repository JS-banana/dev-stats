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
