# 繁體中文介面（繁體中文語言包）

把 DeepSeek Harness 桌面版的介面加入 **繁體中文（台灣）**，在原本的英文與簡體中文之外多一個可選語言。
安裝後，在 **設定 → 一般 → 語言** 選擇「繁體中文」即可切換；所有畫面、面板、對話框立即更新，不需要重新載入頁面。

- 語言代碼：`zh-TW`（BCP 47），標籤「繁體中文」，後備鏈 `zh-TW → zh → en`。
- **版本號跟隨產生當時的 DSH 版本**（目前 `0.2.2-rc.5`），GitHub tag 同名（`v0.2.2-rc.5`），所以看版本就知這份譯文對應哪個介面。
- 覆蓋範圍：66 個介面命名空間、2,641 條台灣用語譯文（對話、聊天、側邊欄、設定全系列、外掛管理／市集、模型、排程、工作流、快捷鍵、工作區…）。
- 未翻譯或新版新增的詞條會回退到簡體中文，不會顯示原始鍵名。
- 沒有相依套件、沒有建置步驟、沒有安裝腳本，只有預先打包好的 `client.js`。

## 安裝

### 方式 A：從 GitHub 安裝（推薦）

先把這個目錄推到 GitHub（`TW199501/dsh-locale-zh-tw`），然後任選一種：

- **圖形介面**：外掛頁（側邊欄 Plugins）→ **新增外掛** → 在「包名或地址」貼上
  `https://github.com/TW199501/dsh-locale-zh-tw`
- **命令列**：

  ```sh
  dsh plugin --profile desktop add github:TW199501/dsh-locale-zh-tw#v0.2.2-rc.5
  ```

  省略 `#<tag>` 會安裝 `main` 的最新內容；帶 tag 則固定在那個 DSH 版本對應的譯文。

  建議釘住 commit，避免之後推送的內容改變你安裝到的東西：

  ```sh
  dsh plugin --profile desktop add github:TW199501/dsh-locale-zh-tw#<40 字元 commit>
  ```

安裝後 `dsh.profile.bundles` 會自動列出此語言包，重啟或重新載入頁面後生效。
本套件沒有 `prepare`／`build` 腳本，所以**不需要**在 `pnpm-workspace.yaml` 允許任何建置腳本。

### 方式 B：本機目錄

```sh
dsh plugin --profile desktop add /absolute/path/to/zh-tw-locale
```

或在介面的 **新增外掛** 填入該目錄的絕對路徑。目錄形式是 link 安裝，改檔即生效。

### 方式 C：打包成 tarball

```sh
pnpm pack            # 產生 local-zh-tw-locale-1.0.0.tgz（內容由 package.json 的 files 決定；本機實測 48 KB）
dsh plugin --profile desktop add ./<產生的檔名>.tgz
```

## 使用

1. **設定 → 一般 → 語言**。
2. 選擇 **繁體中文**。

選擇會存進個人設定，重啟後仍有效。若清單中還沒出現，先重新載入頁面；用戶端模組採長效快取，必要時重啟桌面版。

## 更新

- 以分支／標籤安裝：先 `dsh plugin --profile desktop remove dsh-locale-zh-tw`，再用新的 ref 重新安裝。
- 以完整 40 字元 commit 安裝：外掛頁的該項目會提供「更新」，可換到你指定的新 commit；也可以移除後重裝。
- 更新 DSH 後若出現未翻譯的新詞條，介面仍會顯示簡體中文；要補譯請見「重新產生」。

## 移除

```sh
dsh plugin --profile desktop remove dsh-locale-zh-tw
```

移除後語言清單不再出現「繁體中文」，使用中的語言回到瀏覽器預設或英文；已儲存的偏好不會被清除。

## 限制

- **只翻譯介面**。Agent 的回覆語言由對話內容與系統提示決定，本語言包不影響它；若需要 Agent 一律用繁體中文，請改 Agent 預設（preset）的指示。
- 詞條取自產生當時的 DSH 版本（0.2.2-rc.5 的介面詞條）。DSH 升級後新增的詞條未收錄時會回退簡體。

## 重新產生（DSH 升級後補譯）

`client.js` 的字典是由已安裝的 DSH 介面詞條產生：解析每個 `ctx.locale.register(...)` 的命名空間與簡體詞條，再以 OpenCC（cn→twp 台灣正體）轉換並套用台灣用語表（外掛、設定、檔案、逾時、核准、儲存、唯讀、相依、串流…）。

產生器就在 repo 的 `tools/`（[tools/README.md](tools/README.md)）：它會讀取已安裝 DSH 的介面詞條、轉換並輸出 `client.js`，並把執行中的 DSH 版本寫進 `package.json` 的 `version`（所以升版不用手改，重跑產生器就會跟著 DSH 走）。`tools/` 只存在於 repo，`package.json` 的 `files` 沒有列出它，所以安裝這個外掛的人不會下載到產生器。重新產生後只要把 `client.js` 換掉即可，`package.json` 版本號建議同步提升。

## 開發與驗證

```sh
node tools/verify-bundle.mjs    # manifest／patch／locale metadata／icon／字典結構
node tools/check-client.mjs     # 在樁環境實際呼叫 apply(ctx)，驗證註冊契約
node tools/check-pack.mjs       # 確認打包內容正好是執行期檔案（tools/、.github/ 不會混進去）
node --check client.js
node tools/release.mjs --dry-run   # 版本／tag 對應檢查（不建立 tag）
```

`.github/workflows/check.yml` 在 push 與 pull request 時執行以上檢查，另加 SVG 的 XML 解析，所以壞掉的 JSON、空字串、不平衡的佔位符或漏打包的檔案都會被 CI 擋下。

## 授權與致謝

- 本套件以 MIT 授權釋出，詳見 [LICENSE](LICENSE)。
- 譯文衍生自 DeepSeek Harness 隨附的簡體中文介面詞條（MIT，Copyright (c) 2026 DeepSeek）。
