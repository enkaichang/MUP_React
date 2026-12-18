---
name: design-system-audit
description: >-
  Audits and fixes MUP_React pages and components against the canonical global
  design language and color tokens in web/src/app/globals.css. Detects ad-hoc
  Tailwind palette colors (red/green/emerald/amber/yellow/blue/indigo), inline
  style blocks, undefined tokens, and dark-mode token breakage, then migrates
  them to semantic brand tokens. Use when the user asks to audit CSS
  consistency, enforce the design system, replace off-brand local styles, or
  verify newly added pages against MUP_React design tokens.
---

# Design System & CSS Consistency Audit (`MUP_React`)

針對本專案（Next.js App Router + Tailwind CSS v4）執行全域設計語言與配色一致性審核，掃描並修復未依循 `web/src/app/globals.css` 語意 Token 規範的區域性 CSS、雜色 Tailwind class 與 `<style jsx>` 區塊。

## Canonical Design Language & Color Tokens

本網站的設計語言為「極簡高對比現代公民思辨介面（Polished Minimalistic Civic Debate UI）」：

### 1. Color Palette (`web/src/app/globals.css`)
所有頁面與元件必須使用語意 Token，嚴禁擅自使用 Tailwind 預設彩度色票（如 `emerald-*`、`red-*`、`green-*`、`amber-*`、`yellow-*`、`blue-*`、`indigo-*`）：

| Token | Tailwind Class | Light Mode | Dark Mode (`prefers-color-scheme: dark`) | 語意用途 |
| --- | --- | --- | --- | --- |
| `--background` | `bg-background` | `#ffffff` | `#0a0a0a` | 頁面主底色 |
| `--foreground` | `text-foreground` | `#171717` | `#ededed` | 主要文字與標題 |
| `--muted` | `bg-muted` | `#f4f4f5` | `#18181b` | 次要容器底色、統計子卡、標籤背景 |
| `--muted-foreground` | `text-muted-foreground` | `#52525b` | `#a1a1aa` | 次要說明文字、負面／中性數據 |
| `--primary` | `text-primary` / `bg-primary` / `border-primary` | `#3A7CA5` (鋼鐵藍) | `#81B2D1` (柔霧天藍) | 品牌主色、CTA 按鈕、正方立場、重點數據、置頂／段位徽章 |
| `--secondary` | `text-secondary` / `bg-secondary` | `#81B2D1` | `#94a3b8` | 品牌輔助色、漸層尾端、和局／次要強調 |
| `--success` | `text-success` / `bg-success` | `#3A7CA5` | `#81B2D1` | 成功／進行中／勝場／公開狀態（與品牌鋼鐵藍一致，不使用刺眼鮮綠） |
| `--error` | `text-error` / `bg-error` | `#D15E5E` (珊瑚紅) | `#E07A7A` | 錯誤提示、刪除／登出／取消危險操作、反方關鍵對比、未讀提示紅點 |
| `--ring` | `ring-ring` | `#3A7CA5` | `#81B2D1` | 鍵盤焦點外框 (`focus-visible:ring-ring`) |

> **關鍵架構原則**：`@theme inline` 中的 `--color-*` 必須引用 `:root` 的 CSS 變數（例如 `--color-primary: var(--primary)`），不可寫死靜態 hex 值，否則 Dark Mode 下 `@media (prefers-color-scheme: dark)` 覆寫無法生效。

### 2. Typography, Radii, Surfaces & Motion
- **字體**：`Geist Sans`（`--font-sans`、`--font-display`）與 `Geist Mono`（`--font-mono`，用於邀請碼、UID、編號）。
- **標題與標籤**：大標題使用 `font-display tracking-tight` / `tracking-tighter`；區塊前綴標籤使用 `text-[10px] font-bold tracking-[0.3em] uppercase`。
- **卡片與圓角**：大型區塊與卡片使用 `rounded-[2.5rem]` / `rounded-[2rem]` / `rounded-3xl`，按鈕與輸入框多為 `rounded-full` 或 `rounded-2xl`。
- **深色卡片表面與邊框**：卡片底色使用 `bg-background dark:bg-[#111111]`（次層 `#161616` / `#0a0a0a`），搭配細邊框 `border border-gray-200 dark:border-gray-800`。
- **光影與動效**：頂部固定品牌放射漸層背景（`layout.tsx`）、Hover 浮起與陰影加深（`hover:-translate-y-1` / `hover:-translate-y-2` + `hover:shadow-2xl`）、全域動畫集中於 `globals.css`（如 `.animate-float-up`）。

---

## Allowed Exceptions（審核白名單）

以下情況屬於合理例外，審核掃描時應保留，不強制改寫：
1. **第三方品牌官方圖示**：例如 Google OAuth 登入按鈕的 SVG 固定四色 (`#4285F4`, `#34A853`, `#FBBC05`, `#EA4335`)。
2. **`web/src/app/global-error.tsx`**：渲染於 Root Layout 之外（不保證載入 `globals.css`），可使用與品牌 Token 完全對齊的 hex fallback（`#3A7CA5`、`#D15E5E`）。
3. **深色模式表面微調 hex 與 SVG 純白描邊**：`#111111`、`#161616`、`#0a0a0a`、`#1a1a1a` 等深色卡片底色，以及 `ScoreRadarChart.tsx` 中的 `stroke="#ffffff"`。
4. **動態計算百分比之 inline style**：例如進度條或位置計算 `style={{ width: `${pct}%` }}`、`style={{ left: `${r.left}%` }}`（無關配色，屬必要動態數值）。

---

## Workflow Procedure

### Step 1 — 檢查全域 Token 定義 (`globals.css` & `layout.tsx`)
1. 讀取 `web/src/app/globals.css` 與 `web/src/app/layout.tsx`。
2. 確認 `--primary`、`--secondary`、`--success`、`--error`、`--ring` 皆定義於 `:root` 與 `@media (prefers-color-scheme: dark)` `:root`，且 `@theme inline` 以 `var(--...)` 參照它們。
3. 確認無全域動畫散落在個別頁面的 `<style jsx>` 中；若有，應統一收斂至 `globals.css`。

### Step 2 — 全站區域 CSS 與雜色掃描
於專案根目錄或 `web/` 使用 PowerShell 執行全量掃描。
> **注意**：Next.js 動態路由資料夾含有中括號（如 `[id]`、`[[...id]]`），PowerShell 必須使用 `Select-String -LiteralPath` 避免萬用字元解析失敗，且不可將迴圈變數命名為 `$matches`（會與 PowerShell 內建自動變數衝突）。

```powershell
$files = Get-ChildItem -Path "web\src" -Recurse -Include *.tsx,*.ts,*.css
$pattern = '(?:text|bg|border|from|to|via|ring|stroke|fill|shadow|decoration|accent|divide|outline)-(?:red|green|emerald|rose|amber|yellow|orange|blue|indigo|purple|violet|pink|cyan|teal|lime|fuchsia|sky)-[0-9]{2,3}|#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(|style=\{\{|<style|bg-card-bg'
foreach ($f in $files) {
  $hits = Select-String -LiteralPath $f.FullName -Pattern $pattern
  if ($hits) {
    Write-Output "=== $($f.FullName) ($($hits.Count) lines) ==="
    foreach ($h in $hits) {
      Write-Output "  L$($h.LineNumber): $($h.Line.Trim())"
    }
  }
}
```

### Step 3 — 依語意規則對照修復
逐檔檢視掃描命中結果，排除「Allowed Exceptions」後，依下列映射規則執行最小、精準（surgical）修改：

1. **個人頁與數據卡（含段位、勝敗場、戰績）**：
   - 勝場／勝出／公開／進行中／段位／置頂徽章 → `bg-primary/10 text-primary` 或 `bg-success/15 text-success border-success/25`。
   - 敗場／落敗等負面統計數據 → 使用克制的單色灰階 `bg-muted/60 dark:bg-gray-800/60 text-muted-foreground`（避免出現刺眼的紅綠交通燈對比）。
   - 和局／平手 → `bg-secondary/15 text-foreground border-secondary/30`。
2. **品牌藍雜色 (`blue-*`、`indigo-*`)**：
   - 一律替換為 `primary` / `secondary` / `ring`（例如 `text-blue-600 dark:text-blue-400` → `text-primary`、`focus:border-blue-500` → `focus:border-primary`）。
3. **成功綠雜色 (`green-*`、`emerald-*`)**：
   - 替換為 `success` 或 `primary`（例如 `text-green-500` → `text-success`、`bg-green-100 dark:bg-green-900/30` → `bg-success/10`）。
4. **警示黃／橘雜色 (`amber-*`、`yellow-*`、`orange-*`)**：
   - 非必要警示區塊（通知條、徽章、圖示）改為品牌藍 `bg-primary/5 dark:bg-primary/10 border-primary/20 text-primary`。
5. **錯誤紅雜色 (`red-*`、`rose-*`)**：
   - 表單錯誤、API 錯誤框、刪除／登出／取消按鈕、未讀提示紅點 → 改為 `text-error`、`bg-error`、`bg-error/10`、`border-error/25`。
   - 若僅為強調置頂圖示（如 `ArticleCard.tsx` 置頂 Pin），改用 `text-primary`。
6. **硬編碼淺色表面或未定義 Token**：
   - 補齊 `dark:bg-[#111111]` / `dark:bg-[#161616]` 與 `dark:border-gray-800`；將 `bg-card-bg` 等未定義 token 修正為 `bg-muted`。
   - 頁面內的 `<style jsx global>` 移至 `web/src/app/globals.css`。

### Step 4 — 靜態驗證與複掃
1. 再次執行 Step 2 的 PowerShell `-LiteralPath` 掃描，確認除「Allowed Exceptions」與 `globals.css` 外，**0 筆未授權區域色彩或 `<style>` 殘留**。
2. 於 `web/` 目錄執行：
   - `npx tsc --noEmit`
   - `npm run lint`
   確認皆通過且無新增錯誤或警告。

### Step 5 — 輸出繁體中文審核修復報告
報告需包含：
1. **設計語言與配色規範摘要**（Palette、字體、圓角、卡片與動效規範）。
2. **審核發現與修復清單**（以可點擊檔案連結標註修改檔案與具體修正項目，特別指出全域 Token 修正與個人頁／各功能頁的修復前後差異）。
3. **驗證結果**（複掃結果、`tsc`、`lint` 實測輸出）。
