# Dev Stats

> 将 WakaTime 编程统计归档到本仓库，并生成可嵌入 GitHub README 的 SVG 卡片，展示语言编程时间和 AI 编程指标。

[English](./README.md) | [中文](./README-zh.md)

## 预览

生成的 SVG 卡片：

|                      浅色                       |                           深色                            |
| :---------------------------------------------: | :-------------------------------------------------------: |
| ![每周编程统计](./assets/wakatime-language.svg) | ![每周编程统计-深色](./assets/wakatime-language-dark.svg) |
|    ![每周 AI 统计](./assets/wakatime-ai.svg)    |    ![每周 AI 统计-深色](./assets/wakatime-ai-dark.svg)    |

组合预览：

![Dev Stats 卡片预览](./public/dev-stats-card-reference.png)

## 什么是 Dev Stats？

Dev Stats 是一个轻量级工具，用于将你的 WakaTime 每周编程统计归档到本仓库，并生成精美的 SVG 卡片供 GitHub README 使用。

它追踪以下指标：

- **语言编程时间** — 每种编程语言的使用时长
- **AI 编程指标** — token 总量、AI 成本、AI prompts、代码变更行数，以及 AI 占比

每周一个 JSON，按周一所在的年份和月份存放。默认按上海时区统计本周一至今天的日均时长，包含已过去的零活动日。跨周后会重新查询上周最后一次同步当天至周日的数据，补齐周日夜间活动。

AI 费用是 WakaTime 估算的模型调用成本，实际账单以服务商为准。归档沿用 `agentTotalCost` 和 `agents`，优先读取模型字段，兼容旧版 Agent 字段。

**2026 年历史数据说明**　部分历史 AI 指标在重新查询后变低，归档保留了当时的日记录，包括 10 月 18 日。W30 至 W44 的零费用按未知处理。W30 出现长时间连续的 Other 活动，统计时长不宜直接作为人工工时。

## 功能特性

- 📊 每周数据归档为结构化 JSON（`data/YYYY/MM/YYYY-WW.json`）
- 🎨 四种 SVG 卡片变体（2 种卡片类型 × 2 种主题：浅色 & 深色）
- 🔄 通过 GitHub Actions 自动每日更新
- 📱 本地 HTML 预览，方便快速查看
- 🧪 完整的测试覆盖

## 安装使用

### 1. 配置 GitHub Actions

1. Fork 后先移除原作者的 `data/` 和 `assets/`。公开仓库会展示每天的活动、语言、模型名称及用量。如需保密，请使用私有仓库。
2. 在 [WakaTime](https://wakatime.com/oauth) 获取有 `read_summaries` 权限的个人 OAuth Token。编辑器继续使用插件 API Key，无需公开个人主页。
3. 在 **Settings → Secrets and variables → Actions** 添加 `WAKATIME_API_KEY`，值为 Token 本身，省略 `Bearer` 前缀。
4. 启用 Actions 后，手动运行 **Update WakaTime Archive**。每天计划在北京时间 09:18 更新，实际启动可能延迟。默认分支连续两次更新失败会创建一个跟踪 issue，恢复后自动关闭，需要启用 Issues。

### 2. 修复缺失周

在 **Actions → Recover missing WakaTime weeks** 输入起始周一，例如 `2026-06-08`。仅补缺少的已结束周，每周必须有 7 个不同日期且日期匹配。保留已有 JSON 和当前卡片。部分失败时会提交完整周，列出失败周，修复后可重新运行。

也可在本地设置环境变量后执行，或从 [WakaTime 设置](https://wakatime.com/settings) 导出每日 JSON，解压后放在仓库外。支持数组或 `days`、`data` 下的日记录，需包含 `date` 或 `range.date` 以及 `grand_total.total_seconds`。

```bash
npm run backfill -- --from 2026-06-08
npm run backfill -- --from 2026-06-08 --file /path/to/daily.json
```

需要复核已有完整周时，手动追加 `--refresh` 并检查差异。若出现时长、Token、变更行数、提示次数或估算费用回退，将保留该周旧数据。更新和补录都支持 `--timezone`，请保持时区一致。

### 3. 本地开发

使用 Node.js 22 或以上版本。将个人 OAuth Token 填入已忽略的 `.env` 后，可显式加载并运行更新。

```bash
npm ci
cp .env.example .env
# 填写 .env 后执行
node --env-file=.env --import tsx src/cli.ts
```

## 常用命令

```bash
npm run check:archive # 检查首周至今天的时间连续性和汇总数据
npm test              # 运行测试
npm run lint          # 代码检查
npm run format:check  # 格式检查
npm run build         # 编译 TypeScript
npm run update        # 拉取 WakaTime 数据并生成产物
npm run preview       # 在 .preview/public/preview.html 生成独立预览，无需令牌
```

## 在 README 中使用

在 README 中嵌入卡片时，将下方的 `JS-banana/dev-stats` 替换为自己的仓库路径。

```md
![每周编程统计](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language.svg)
![每周 AI 统计](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-ai.svg)
```

深色主题：

```md
![每周编程统计](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-language-dark.svg)
![每周 AI 统计](https://raw.githubusercontent.com/JS-banana/dev-stats/main/assets/wakatime-ai-dark.svg)
```

## 开源协议

MIT
