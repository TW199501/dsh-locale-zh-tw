# 語言包產生器

`client.js` 裡的字典不是手寫的：它由**已安裝的 DSH 介面詞條**產生 —— 解析每個 `ctx.locale.register(...)` 的命名空間與簡體詞條，用 OpenCC（cn→twp 台灣正體）轉換，再套上台灣用語表（外掛、設定、檔案、逾時、核准、儲存、唯讀、相依、串流…）。DSH 升級後出現新的簡體詞條時，重跑一次即可補譯。

同一份 OpenCC 轉換器也會被 esbuild 打包進 `client.js`，供**第三方外掛**的通用回退使用：外掛只註冊 `zh`／`en` 而沒有 `zh-TW` 時，執行期會把缺漏的繁體詞條本機轉換出來（作者提供的 `zh-TW` 與本語言包自己的命名空間優先）。這不包含外掛元件內沒走 `ctx.locale` 的硬編碼文字。

這個目錄位於套件內，但 `package.json` 的 `files` 沒有列出它，所以 `pnpm pack` / git 安裝都不會把它帶給使用者（`npm pack` 的內容由同一個清單決定）。

## 一次性準備

```sh
cd tools
npm install            # esbuild、opencc-js
```

需要一個已安裝的 DSH 桌面版（產生器要讀 `app.asar` 內的 client 原始碼）。在 DSH 工作階段裡執行時，`DSH_INSTALL_DIR`、`DSH_NODE_EXECUTABLE` 由環境提供；在其他機器上手動指定這兩個變數即可。

## 每次重新產生

```sh
cd tools
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" node extract.mjs   # 1. 鏡像 client 原始碼 → mirror/，並收集套件顯示文字 → out/meta-zh.json
node build-pack.mjs                                              # 2. 解析 locale.register 的命名空間與 zh 詞條 → out/namespaces.json
node convert.mjs                                                 # 3. OpenCC cn→twp ＋ 台灣用語覆寫 → out/zh-tw.json、out/meta-zh-tw.json
node generate.mjs                                                # 4. 產生 ../client.js（含內嵌 OpenCC runtime）、../THIRD_PARTY_NOTICES.md 等
node check-client.mjs                                            # 5. 用樁替身驗證 Client 註冊契約與第三方外掛通用回退
```

`generate.mjs` 只覆寫它負責的檔案；`README.md`、`LICENSE`、`.gitignore` 是手動維護的，不會被清掉。

改完 `client.js` 後，已安裝該外掛的機器需要重新載入頁面（用戶端 bundle 有快取），必要時重啟 DSH。發佈時打一個與 `package.json` 版本同名的 tag（例如 `v0.4.0-rc.2`），使用者就能用 `#v<版本>` 固定在對應 DSH 版本的譯文。

## 驗證

```sh
node tools/verify-bundle.mjs    # 從 repo 根目錄執行：manifest／locale／icon／字典結構
```

CI（`.github/workflows/check.yml`）也會跑 `node --check`、`verify-bundle.mjs`、`check-client.mjs`、SVG 解析，並確認 `npm pack` 的內容正好是執行期檔案（不會混進 `tools/`）。

## 檔案角色

| 檔案 | 作用 |
|---|---|
| `extract.mjs` | 用 Electron 的 ASAR 感知 `fs` 把**所有宣告 `dsh.client` 的套件**（含 `dsh-cua`、`dsh-timeline`、`dsh-experimental-*` 等非 `dsh-client-*` 名稱）的 TypeScript 原始碼鏡像到 `mirror/`，把執行中的 DSH 版本寫進 `out/dsh-version.json`，並收集所有隨附套件 `locale/zh.json` 的標題／說明到 `out/meta-zh.json` |
| `build-pack.mjs` | 靜態解析 `ctx.locale.register(...)`：命名空間常數、`zh` 詞條常數、相對匯入與再匯出、namespace import（`import * as x` 與 `x.en`）、物件展開與別名，全部沿匯入鏈解析 |
| `convert.mjs` | 詞條與套件文字都走 `lib/terminology.mjs` 的 OpenCC `cn→twp` ＋ `OVERRIDES`（台灣用語表）；報表會列出殘留的大陸用語 |
| `generate.mjs` | 輸出語言包；版本號取自 `out/dsh-version.json`（跟隨 DSH，`--bump-revision` 加上修訂號），只保留與簡體不同的詞條（其餘靠 `zh` 後備），`EXACT` 放無法用字串規則表達的人工修正；另以 esbuild 打包 OpenCC cn→twp runtime 與第三方授權檔 |
| `check-client.mjs` | 在 Node 樁環境呼叫 `apply(ctx)`，驗證語言註冊、命名空間數量、無重複、無空值、`resolveText` 包裝、第三方外掛缺 `zh-TW` 時的通用回退與明示譯文優先（含離開時還原） |
| `check-sidebar-dock.mjs` | 載入生成的 `client.js`，驗證 slots／uiWorkspace 掛載路徑、zh-TW 啟用與切換 dispose、DeepSeek 鯨魚品牌覆寫、新對話動作、工作區選單（載入／空清單／選取／鍵盤／失焦關閉）、portal 重掛、非 Windows 不註冊與 React 載入失敗警告 |
| `lib/terminology.mjs` | 共用的簡→繁轉換器、台灣用語表與執行期 fallback 詞表，`convert.mjs` 引用 |
| `out/s2t.json`（產生物） | 執行期 fallback 對照表：台灣用語片語＋單字轉換，`generate.mjs` 內嵌進 `client.js` |
| `parts/composer-menu.js` | 輸入框右鍵選單的繁中實作（Electron 原生選單在 macOS 標籤固定英文）；`generate.mjs` 會把它內嵌進 `client.js` |
| `parts/sidebar-dock.js` | Windows 桌面版且 zh-TW 啟用時的側欄客製（DeepSeek 鯨魚品牌列、可操作精簡 rail、工作區右側選單、帳號旁新對話）；`generate.mjs` 會把它內嵌進 `client.js`，只在 DSH 提供側欄服務且具 Windows 標題列時安裝，切到其他語言會 dispose |
| `verify-bundle.mjs` | 靜態檢查 manifest 與 patch 的接線、locale metadata、icon 限制、字典與套件文字（`HOST_TEXT`）的形狀與佔位符 |
| `release.mjs` | 發佈輔助：驗證後建立 `v<package.json 版本>`（版本＝產生當時的 DSH 版本）；`--check` 供 CI 驗證 tag 與版本一致 |

## 發佈流程

版本號不用手改：重跑 1→4 步後 `package.json` 的 `version` 就是執行中的 DSH 版本，`engines.dsh` 則由 `generate.mjs` 的 `ENGINES_DSH` 提供（目前 `>=0.4.0-rc.1 <0.5.0`，換 DSH 線時要一起調整）。只修譯文、DSH 版本沒變時，用 `--bump-revision` 加修訂號（`0.4.0-rc.2` → `0.4.0-rc.2-1`，DSH 升版後自動歸零）。發佈時：

```sh
node tools/generate.mjs --bump-revision   # 只修譯文時才需要
node tools/release.mjs --dry-run          # 先看會打哪個 tag
node tools/release.mjs             # 驗證後建立 tag（工作區需乾淨）
git push origin release            # 先快轉 release
git push origin main               # 再快轉 main（release → main 符合規範，不需 ELF_ALLOW）
git push origin v<版本>            # 最後推 tag
```

改動請走開發分支並對 `dev` 開 PR（見 [BRANCHING.md](../BRANCHING.md)），不要在 `main`、`release` 上提交。

CI 在推送 `v*` tag 時會跑 `release.mjs --check`，tag 與 `package.json` 版本不一致就失敗。

## 維護提示

- 新增台灣用語：在 `convert.mjs` 的 `OVERRIDES` 加一組 `['簡體詞', '台灣詞']`（比對對象是 OpenCC 轉換後的結果），重跑 3、4 步。
- 單一詞條要特別修：在 `generate.mjs` 的 `EXACT` 以 `命名空間: { key: '譯文' }` 指定。
- 佔位符（`{name}`、`{count}`）由 OpenCC 原樣保留；`verify-bundle.mjs` 會擋下不平衡或格式不對的佔位符。
- `mirror/`、`out/`、`node_modules/` 都在 `.gitignore` 內，不要提交。
