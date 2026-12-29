# Dev Stats

[![Archive](https://github.com/JS-banana/dev-stats/actions/workflows/update-wakatime.yml/badge.svg)](https://github.com/JS-banana/dev-stats/actions)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![WakaTime](https://img.shields.io/badge/Powered%20by-WakaTime-orange?logo=wakatime&logoColor=white)](https://wakatime.com/)

> Archive your weekly WakaTime coding stats and generate beautiful SVG cards for GitHub README.

[English](./README.md) | [中文](./README-zh.md)

---

## ✨ Preview

|                       Light Mode                       |                            Dark Mode                             |
| :----------------------------------------------------: | :--------------------------------------------------------------: |
| ![Weekly coding stats](./assets/wakatime-language.svg) | ![Weekly coding stats dark](./assets/wakatime-language-dark.svg) |
|      ![Weekly AI stats](./assets/wakatime-ai.svg)      |      ![Weekly AI stats dark](./assets/wakatime-ai-dark.svg)      |

---

## 🚀 Quick Start

Get your stats cards in 3 steps:

### 1. Fork this repo

Fork the repo and remove the sample owner's `data/` and `assets/` from your fork before the first sync. A public fork publishes normalized daily activity, languages, model names and usage. Keep the repository private if you do not want those details shared.

### 2. Add a personal WakaTime OAuth token

1. Get a [personal OAuth token](https://wakatime.com/oauth) with `read_summaries` access. Keep the write-only plugin key in your editor.
2. In your forked repo, go to **Settings > Secrets and variables > Actions**.
3. Click **New repository secret**:
   - Name: `WAKATIME_API_KEY`
   - Secret: the OAuth token alone, without a `Bearer` prefix. The existing secret name is intentional.

### 3. Enable GitHub Actions

1. Go to the **Actions** tab in your repo.
2. Click **I understand my workflows, go ahead and enable them**.
3. Run the workflow manually or wait for the daily auto-run (UTC 01:18 / Beijing 09:18).

Done! Your SVG cards will be generated in `assets/` and updated daily.

---

## 📊 What You Get

| Card               | Description                             | Light                   | Dark                         |
| ------------------ | --------------------------------------- | ----------------------- | ---------------------------- |
| **Language Stats** | Weekly coding time per language         | `wakatime-language.svg` | `wakatime-language-dark.svg` |
| **AI Stats**       | AI tokens, cost, prompts & line changes | `wakatime-ai.svg`       | `wakatime-ai-dark.svg`       |

Each ISO week has one JSON file under the Monday's year and month. The current week includes Monday through today in `Asia/Shanghai`, including idle days. The next sync after Sunday closes the previous week, including any activity after Sunday's run. AI cost is WakaTime's estimated model cost in USD, not a subscription bill. The archive keeps its existing `agentTotalCost` and `agents` names and accepts both current model fields and legacy agent fields.

**Archive note for 2026.** Older AI observations can differ from later API calculations. We kept the original daily AI figures when a new reading decreased, including October 18. Treat the zero costs for W30–W44 as unknown. W30 includes near-continuous activity in the Other category. Recorded activity is not a timesheet.

## Recovering missing weeks

Run **Actions → Recover missing WakaTime weeks** with a starting Monday such as `2026-06-08`. Only absent, closed weeks with seven distinct dated summaries are written. The workflow leaves existing JSON and current cards alone. If some requests fail, it commits complete weeks and reports the gaps. Run again after fixing access. Two consecutive default-branch update failures open one tracking issue when Issues are enabled. The next successful update closes it.

For local recovery, export `WAKATIME_API_KEY` in the shell or use an uncompressed [daily JSON export](https://wakatime.com/settings) outside the repo. Input may be an array, `days` or `data`, with `date` or `range.date` and `grand_total.total_seconds` on each day. Keep raw exports private.

```bash
npm run backfill -- --from 2026-06-08
npm run backfill -- --from 2026-06-08 --file /path/to/daily.json
```

Use `--refresh` only to recheck existing closed weeks against complete data. Review the diff before committing. A drop in recorded time, tokens, line changes, prompts or estimated cost blocks that week's replacement. Confirm corrections separately. Updates and recovery accept `--timezone` for a different IANA zone. Use the same zone for both.

---

## 🎯 Features

- 📊 **Weekly archival** — structured JSON with normalized fields
- 🎨 **4 SVG variants** — 2 card types × 2 themes (light & dark)
- 🔄 **Auto updates** — daily via GitHub Actions
- 📱 **Local preview** — HTML preview for quick inspection
- 🧪 **Fully tested** — reliable and maintainable

---

## 📖 Embed in Your README

Replace `JS-banana/dev-stats` in these examples with your own repository path.

**Light theme:**

```md
![Weekly coding stats](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language.svg)
![Weekly AI stats](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-ai.svg)
```

**Dark theme:**

```md
![Weekly coding stats](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language-dark.svg)
![Weekly AI stats](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-ai-dark.svg)
```

**Responsive (auto switch):**

```html
<picture>
  <source
    media="(prefers-color-scheme: dark)"
    srcset="
      https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language-dark.svg
    "
  />
  <source
    media="(prefers-color-scheme: light)"
    srcset="https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language.svg"
  />
  <img
    alt="Weekly coding stats"
    src="https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language.svg"
  />
</picture>
```

---

## 💡 How It Works

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│  WakaTime   │────▶│  Dev Stats   │────▶│  Your Repo  │
│     API     │     │   (GitHub    │     │  - assets/  │
│             │     │   Actions)   │     │  - data/    │
└─────────────┘     └──────────────┘     └─────────────┘
     Weekly              Fetch &              SVG cards
     stats              Generate             + JSON archive
```

1. **Fetch** — pulls weekly stats from WakaTime API
2. **Normalize** — extracts and cleans relevant fields
3. **Archive** — saves as `data/YYYY/MM/YYYY-WW.json`
4. **Generate** — renders 4 SVG card variants
5. **Commit** — pushes updates to your repo

---

<details>
<summary><strong>⚙️ Advanced Setup (Local Development)</strong></summary>

### Prerequisites

- Node.js >= 22
- WakaTime account with [OAuth token](https://wakatime.com/oauth)

### Installation

```bash
git clone https://github.com/JS-banana/dev-stats.git
cd dev-stats
npm ci
cp .env.example .env
```

Set `WAKATIME_API_KEY` in the shell, or add the OAuth token to the ignored `.env` and explicitly load it for a local update.

```bash
node --env-file=.env --import tsx src/cli.ts
```

### Commands

```bash
npm run check:archive # Check dates and totals from the first archive through today
npm test              # Run tests
npm run lint          # Lint code
npm run format:check  # Check formatting
npm run build         # Build TypeScript
npm run update        # Fetch WakaTime data and generate artifacts
npm run preview       # Write fixtures to .preview/public/preview.html (no token)
```

### Environment Variables

| Variable           | Description                            | Required |
| ------------------ | -------------------------------------- | -------- |
| `WAKATIME_API_KEY` | OAuth token with read_summaries access | Yes      |

</details>

---

## 📄 License

[MIT](./LICENSE)
