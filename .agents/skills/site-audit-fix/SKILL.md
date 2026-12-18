---
name: site-audit-fix
description: >-
  Audits the MUP_React Next.js and Supabase website for React/Next.js logic and
  edge-case bugs, feature blind spots (cross-module data consistency and missing
  expected features), verifies runtime behavior in a live browser, and applies
  tiered fixes (auto-fixing low-risk issues while reporting high-risk auth, RLS,
  or architectural issues and feature proposals for confirmation). Use when the
  user asks to run site-audit-fix, find and fix website bugs or potential
  vulnerabilities, check for feature blind spots, or perform a full site health
  check.
---

# Site Audit & Fix (`MUP_React`)

針對本專案（Next.js 16 App Router + React 19 + TypeScript + Supabase + Tailwind CSS）執行系統化網站巡檢，涵蓋 **React/Next.js 邏輯與邊界 Bug 審查**、**功能盲點與跨模組一致性審查** 及 **動態瀏覽器實測**，並依風險分級進行精準修復與驗證。

## Project Context

- **Web 根目錄**: `web/`
- **主要路由**: `/`, `/about`, `/benefits`, `/privacy-policy`, `/login`, `/forum` (`[id]`, `edit`, `edit/[id]`), `/debate` (`[id]`, `async/[id]`, `spectate`, `spectate/[id]`), `/dashboard/[[...id]]`, `/admin`
- **關鍵架構檔案**: `web/src/proxy.ts`、`web/supabase/`

## Procedure

### Step 1 — 確認巡檢範圍

- 預設掃描全站主要頁面與共用元件／hooks／utils。
- 若使用者指定特定頁面、模組，或要求僅針對近期變更巡檢，先以 `git diff` / `git status` 或指定路由縮小範圍，不無故改動範圍外程式碼。

### Step 2 — React/Next.js 邏輯與邊界 Bug 審查

檢查目標檔案中的以下問題：

1. **Effect 與非同步競爭條件**：`useEffect` 競態條件（race condition）、過時閉包（stale closure）、缺少 cleanup（特別是 Supabase Realtime 訂閱、計時器、`addEventListener`）。
2. **空值與錯誤處理**：`null`/`undefined` 與動態路由參數（`[id]`、`[[...id]]`）邊界情況；缺少 `try/catch` 或未檢查 Supabase 查詢回傳的 `{ error }`。
3. **SSR / Hydration 一致性**：初始 render 直接使用 `window`、`localStorage`、`Date.now()` 等導致 hydration mismatch，或 Server / Client Component 邊界錯誤。
4. **互動流程邊界**：表單或按鈕重複送出（double-submit）、卡死的 loading / error 狀態、失效連結、快取未更新或 stale revalidation。
5. **高風險警訊標記**：審查過程中若發現 Auth、`proxy.ts`、Supabase RLS、權限控管或資料破壞性風險，先記錄位置與影響，**不要直接修改**。
6. **功能盲點與跨模組一致性審查**：
   - **跨模組數據／統計口徑一致性**：檢查不同頁面或功能之間的連動統計是否一致（例如：論壇貼文／留言／辯論觀點的按讚數，是否正確計入個人頁面 `/dashboard` 的「觀點獲讚」或相關成就統計；刪除或編輯內容後，關聯計數器與列表是否同步更新）。
   - **缺失或未閉環的預期功能**：檢查互動流程中應具備但尚未實作的功能，或 UI 文案／統計指標隱含但實際缺少的機制（例如：留言是否支援按讚、編輯、刪除、檢舉等基本互動，或只顯示數據卻無對應操作入口），**先記錄為建議提案，不要擅自實作**。

### Step 3 — 動態瀏覽器實測

1. 若 `http://localhost:3000` 尚未啟動，於 `web/` 目錄以背景 daemon 啟動 `npm run dev`（使用 `run_command` 並設定 `IsDaemon: true`）。
2. 委派 `browser` subagent 開啟目標路由，檢查：
   - Browser Console errors 與 React hydration warnings
   - 失敗的網路請求（`4xx` / `5xx`）
   - 破版、無法載入的圖片或異常 UI 狀態
   - 公開頁面的核心互動流程（導覽、篩選、表單送出與狀態切換等）
3. **登入牆處理**：不可繞過登入驗證；對於需登入的路由（`/dashboard`、`/forum/edit`、`/admin`），可視需求請使用者登入後繼續，或在報告中標記為因未登入而略過。

### Step 4 — 風險分級與精準修復

依循專案 `AGENTS.md` 原則，保持最小、精準（surgical）的修改，不順手重構無關程式碼：

- **低風險（直接修復）**：
  - 空值防呆、動態參數檢查
  - `useEffect` / Supabase Realtime 訂閱 / 計時器 cleanup
  - Hydration mismatch 修正
  - 卡死的 loading / error 狀態、表單 double-submit 防護、失效連結
  - 與上述修復直接相關的 TypeScript 型別或 ESLint 錯誤
- **高風險（先回報，經使用者確認後再修）**：
  - Auth 流程與 `web/src/proxy.ts`
  - Supabase RLS 政策或 SQL migrations（`web/supabase/`）
  - 具資料破壞性的異動（刪除／覆寫資料流程）
  - 架構層級重構或安全權限判斷邏輯變更
- **功能盲點／新功能建議（絕不自動實作，一律列為提案由使用者決定）**：
  - 跨模組統計口徑擴充或定義調整、尚未具備的互動功能（如留言按讚、編輯／刪除、排序等）與流程補齊，於報告中說明現況落差與可行選項，等待使用者拍板是否加入。

### Step 5 — 驗證與結果報告

1. 於 `web/` 執行靜態驗證：
   - `npx tsc --noEmit`
   - `npm run lint`
   - 若涉及 SSR、路由或跨檔案型別較大調整，加跑 `npm run build`
2. 透過 `browser` subagent 重新實測已修復的執行期或 UI 問題，確認錯誤已消除。
3. 若 Step 3 為了本次巡檢主動啟動了 dev server daemon，於完成後清理關閉該背景任務（`manage_task` `kill`）。
4. 以繁體中文輸出精簡報告，包含四個區塊：
   - **已自動修復（低風險）**：檔案連結、問題原因、修復內容與驗證結果
   - **待確認項目（高風險）**：發現位置、潛在影響與建議修復方案
   - **功能盲點與缺失功能建議（待確認是否加入）**：現況落差／不一致處、受影響頁面與資料表／流程，以及建議補齊方向或實作選項
   - **動態實測結果**：實測涵蓋的路由、通過項目，以及因需登入而略過或仍待確認的頁面
