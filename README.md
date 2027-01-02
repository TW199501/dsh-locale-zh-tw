# 繁體中文介面（DeepSeek Harness 語言包）

[![check](https://github.com/TW199501/dsh-locale-zh-tw/actions/workflows/check.yml/badge.svg)](https://github.com/TW199501/dsh-locale-zh-tw/actions/workflows/check.yml)

把 DeepSeek Harness 桌面版的介面加入 **繁體中文（台灣）**，在原本的英文與簡體中文之外多一個可選語言。
安裝後，在 **設定 → 一般 → 語言** 選擇「繁體中文」即可切換；所有畫面、面板、對話框立即更新，不需要重新載入頁面。

- 語言代碼：`zh-TW`（BCP 47），標籤「繁體中文」，後備鏈 `zh-TW → zh → en`。
- **版本號跟隨產生當時的 DSH 版本**（目前 `0.4.0-rc.2-1`，即 DSH `0.4.0-rc.2` 的修訂版），GitHub tag 同名（`v0.4.0-rc.2-1`），所以看版本就知這份譯文對應哪個介面。
- 套件宣告 `engines.dsh: ">=0.4.0-rc.1 <0.5.0"`；範圍外的 DSH 會拒絕載入這個語言包，避免出現一半新介面沒翻到的情況。
- 只修譯文、不換 DSH 版本時，版本加修訂號（例如 `0.4.0-rc.2-1`，tag `v0.4.0-rc.2-1`）；DSH 一升版，修訂號自動歸零。
- 覆蓋範圍：**91 個介面命名空間、4,742 條台灣用語譯文**（對話、聊天、側邊欄、設定全系列、外掛管理／市集、模型、排程、工作流、遠端連線、Connectors、朗讀、CUA、語音輸入、Forge 變更請求、LiveShare、統計、時間軸、Session 檢查器…）。
- **第三方外掛通用回退**：其他外掛的介面若走 DSH 的 `ctx.locale`（`t()` 或 locale 字典），只提供 `zh`／`en` 而沒有 `zh-TW`，在繁體中文介面會用內嵌的 OpenCC（cn→twp）與同一份台灣用語表把缺少的詞條本機轉成繁體，不需要每個外掛各自準備字典。作者提供的 `zh-TW` 譯文優先；本語言包自己的 91 個命名空間不會被通用轉換二次改寫。
- 內建外掛清單的標題與說明（來自各套件自己的 locale 檔）另外收了 **613 條**對照（含 Profile 內安裝的外掛，如 Linear 等官方選用外掛的標題與說明），透過包裝 `resolveText` 套用，所以「設定 → 內建外掛」的卡片也是繁體。
- 未收錄的內建詞條或新版新增詞條會回退到簡體中文；第三方外掛缺少 `zh-TW` 的詞條則由通用回退轉換。
- 沒有相依套件、沒有建置步驟、沒有安裝腳本，只有預先打包好的 `client.js`。

## Windows 桌面版側欄客製

語言包安裝後，Windows 桌面版（具有原生標題列）且目前語言為**繁體中文**（zh-TW）時，會套用下列側欄版面；切換到其他語言時會完整還原，翻譯功能本身不受影響。

- **展開時**：品牌列只顯示 DeepSeek 鯨魚圖示，不顯示原本的文字字標；「新對話」移到左下角帳號旁。
- **收合時**：保留約 56px 的精簡側欄。最上方只顯示 DeepSeek 鯨魚作為展開按鈕；外掛、自動化任務、程式碼評審、計算機、筆記本、更多等功能圖示仍可點擊並顯示提示。
- 精簡側欄的**帳號固定在底部**，「＋ 新對話」圖示在帳號正上方並有滑鼠提示。
- 精簡側欄的**工作區區塊**提供資料夾入口，點擊後在右側開啟工作區選單供選擇；原本的新增工作區與搜尋按鈕仍保留。

側欄客製只在 Windows 桌面版且 zh-TW 為目前語言時啟用，其他語言與平台維持 DSH 原有版面；停用或移除此語言包也可恢復。版面配置依賴 DSH `0.4.0-rc.2` 的側欄插槽、服務與 DOM 標記，DSH 升級後若這些介面改名，需同步調整產生器的側欄元件。

## 安裝

### 方式 A：從 GitHub 安裝（推薦）

- **圖形介面**：外掛頁（側邊欄 Plugins）→ **新增外掛** → 在「包名或地址」貼上
  `https://github.com/TW199501/dsh-locale-zh-tw`
- **命令列**：

  ```sh
  dsh plugin --profile desktop add github:TW199501/dsh-locale-zh-tw#v0.4.0-rc.2-1
  ```

  帶 tag 會固定在那個 DSH 版本對應的譯文；省略 `#<tag>` 則跟 `main` 的最新內容（`main` 只從 `release` 快轉，兩者內容一致）。

  想完全固定也可以釘 commit：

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
pnpm pack            # 產生 dsh-locale-zh-tw-<版本>.tgz（內容由 package.json 的 files 決定；約 0.6 MB）
dsh plugin --profile desktop add ./dsh-locale-zh-tw-<版本>.tgz
```

## 使用

1. **設定 → 一般 → 語言**。
2. 選擇 **繁體中文**。

選擇會存進個人設定，重啟後仍有效。若清單中還沒出現，先重新載入頁面；用戶端模組採長效快取，必要時重啟桌面版。

## 更新

- **換到新版本**：先移除再安裝新的 tag。

  ```sh
  dsh plugin --profile desktop remove dsh-locale-zh-tw
  dsh plugin --profile desktop add github:TW199501/dsh-locale-zh-tw#v<新版本>
  ```

- 以完整 40 字元 commit 安裝時，外掛頁的該項目會提供「更新」，可換到指定的新 commit。
- 版本有三段式以上的 tag 時（如 `v0.4.0-rc.2-1`），那是同一個 DSH 版本下的譯文修訂，直接用該 tag 安裝即可。
- DSH 升級後若出現未翻譯的新詞條，介面仍會顯示簡體中文；要補譯請見「重新產生」。

## 移除

```sh
dsh plugin --profile desktop remove dsh-locale-zh-tw
```

移除後語言清單不再出現「繁體中文」，使用中的語言回到瀏覽器預設或英文；已儲存的偏好不會被清除。

## 限制

- **以翻譯介面為主，另有 Windows 桌面版側欄客製**。Agent 的回覆語言由對話內容與系統提示決定，本語言包不影響它；若需要 Agent 一律用繁體中文，請改 Agent 預設（preset）的指示。
- 詞條取自產生當時的 DSH 版本（`0.4.0-rc.2` 的介面詞條）。DSH 升級後新增的詞條未收錄時會回退簡體。
- 套件文字的翻譯是包裝 Client 端 `resolveText` 實作的，不是官方支援的語言包介面；若未來的 DSH 改掉這個方法，該部分會退回簡體，其餘介面翻譯不受影響。
- 第三方外掛的標題／說明若提供 en／zh，會經 `resolveText` 的簡→繁回退處理；只有英文時維持原文。`meta.detail` 文件（Markdown／預覽圖）不翻譯。
- **通用外掛回退只處理走 DSH locale 的字串**。直接寫在元件、後端回傳或第三方套件內容裡而沒有呼叫 `t()`／locale 字典的文字不會被轉換；只有英文而沒有中文詞條的外掛也不會被自動英譯成中文。通用轉換使用本機 OpenCC 與台灣用語表，仍可能與作者用語或專有名詞不同；需要精確措辭時，仍以作者提供的 `zh-TW` 字典為準。
- 為了接住 Host 端直接產生、不經 Client 字典的文字（外掛 metadata、MCP 帳號卡片、伺服器標籤），語言包內建一份 **執行期簡→繁對照表**（124 組台灣用語＋2,644 個單字轉換），在 `resolveText` 取得簡體結果時就地轉換；`meta.detail` 文件（Markdown／預覽圖）仍不翻譯。
- 權限控制在「沙箱／核准設定不符合任何預設」時，DSH Host 會回傳硬編碼英文的 `Custom`；本語言包另外包裝了 Client 的權限目錄回應，把它顯示為「自訂／目前的沙箱與核准設定不符合任何預設」（實驗性，可能需要重新載入頁面一次才會生效）。
- 輸入框的右鍵選單由 Electron 桌面主程序以 menu role 建立，macOS 上標籤固定英文（實測不受 `--lang` 或系統語言影響）。本語言包改在網頁層接管**可編輯欄位**的右鍵，顯示「復原／重做／剪下／複製／貼上／全選」；貼上走非同步剪貼簿 API（優先保留 HTML 與檔案）。只在 zh-TW active 時接管，其他右鍵選單（訊息文字、側欄等）維持原生或 DSH 自己的實作。實驗性：少數輸入法或富文字情境的行為可能與原生選單略有差異。
- Windows 桌面版側欄客製使用 DSH 的側欄插槽與內建 rail；若未來的 DSH 修改品牌列、工作區或側欄 DOM 結構，相關版面可能需要隨版本更新。其他平台不會套用此客製。

## 目錄結構

| 路徑 | 說明 |
|---|---|
| `client.js` | 語言包本體：註冊 `zh-TW` 與 91 個命名空間的字典（已預先打包，安裝時不需建置） |
| `index.js`、`cordis.patch.yml` | Host 半與 bundle 層；Host 半不做事，文案都在 `client.js` |
| `locale/*.json` | 外掛管理頁的顯示文字（`en`、`zh`、`zh-TW`） |
| `icon.svg` | 外掛清單圖示 |
| `THIRD_PARTY_NOTICES.md` | 內嵌 `opencc-js` 的第三方授權，以及 DeepSeek 鯨魚圖示來源與商標說明 |
| `tools/` | 字典產生器與驗證腳本，**不會被打包**給使用者 |
| `BRANCHING.md` | 分支規範（elf-team-rule 第 3 種：自有專案） |
| `.github/workflows/check.yml` | CI：語法、字典結構、註冊契約、打包內容、SVG、tag 對應 |

## 重新產生（DSH 升級後補譯）

`client.js` 的字典是由已安裝的 DSH 介面詞條產生：解析每個 `ctx.locale.register(...)` 的命名空間與簡體詞條，再以 OpenCC（cn→twp 台灣正體）轉換並套用台灣用語表（外掛、設定、檔案、逾時、核准、儲存、唯讀、相依、串流…）。

`generate.mjs` 也會用 esbuild 把 `opencc-js` 的 cn→twp 轉換器與台灣用語表打包進 `client.js`，供第三方外掛缺少 `zh-TW` 詞條時的通用回退使用；安裝端仍然只有預先打包好的 `client.js`，不需要建置。

產生器在 `tools/`（[tools/README.md](tools/README.md)），它會把執行中的 DSH 版本寫進 `package.json` 的 `version` 與 `client.js` 的註解，所以升版不用手改；同時會重新收集所有隨附套件的顯示文字（上面的 613 條）一起轉換。完整指令：

```sh
cd tools
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" node extract.mjs
node build-pack.mjs && node convert.mjs && node generate.mjs
cd .. && node tools/verify-bundle.mjs && node tools/check-client.mjs
```

改完後照下面的「分支與發佈」走 PR，合併後打 `v<package.json 版本>`。

## 分支與發佈

本 repo 依 elf-team-rule **第 3 種（自有專案）** 運作，詳見 [BRANCHING.md](BRANCHING.md)：

- `main`：主庫，只從 `release` 快轉，不在上面提交。
- `dev`：整合分支，只接受開發分支的 PR 合併。
- `release`：唯一的穩定版，只從測過的 `dev` 快轉。
- 開發分支：`feat/*`、`fix/*`、`docs/*`、`chore/*`、`test/*`，從 `dev` 開出。

貢獻流程：從 `dev` 開分支 → push → 對 `dev` 開 PR → 維護者合併 → 快轉 `release` 與 `main`。

發佈：

```sh
# 只修譯文、DSH 版本沒變時，先升修訂號（0.4.0-rc.2 → 0.4.0-rc.2-1）
node tools/generate.mjs --bump-revision

node tools/release.mjs --dry-run   # 確認會打哪個 tag
node tools/release.mjs             # 驗證後建立 v<package.json 版本>
git push origin release            # 先 release
git push origin main               # 再 main（快轉）
git push origin v<版本>            # 最後 tag
```

## 開發與驗證

```sh
node --check client.js             # 語法
node tools/verify-bundle.mjs       # manifest／patch／locale metadata／icon／字典結構
node tools/check-client.mjs        # 在樁環境實際呼叫 apply(ctx)，驗證註冊契約
node tools/check-pack.mjs          # 打包內容正好是執行期檔案（tools/、.github/ 不會混進去）
node tools/release.mjs --dry-run   # 版本／tag 對應檢查（不建立 tag）
```

CI 在 `main`／`dev` 的 push、pull request 與 `v*` tag 時執行以上檢查，另加 SVG 的 XML 解析；推送 `v*` tag 時再驗證 tag 與 `package.json` 版本一致。壞掉的 JSON、空字串、不平衡的佔位符、漏打包的檔案或打錯的 tag 都會被擋下。

## 授權與致謝

- 本套件以 MIT 授權釋出，詳見 [LICENSE](LICENSE)。
- 譯文衍生自 DeepSeek Harness 隨附的簡體中文介面詞條（MIT，Copyright (c) 2026 DeepSeek）。
- `client.js` 內嵌 [opencc-js](https://github.com/nk2028/opencc-js) 1.4.2（MIT 與 Apache-2.0，字典資料衍生自 `opencc-data`）；授權全文見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
