/**
 * Convert every extracted Simplified Chinese dictionary value to Traditional
 * Chinese (Taiwan standard) and apply a curated UI terminology override list.
 */
import fs from 'node:fs'
import path from 'node:path'
import { Converter } from 'opencc-js'

const here = import.meta.dirname
const namespaces = JSON.parse(fs.readFileSync(path.join(here, 'out/namespaces.json'), 'utf8'))

const convert = Converter({ from: 'cn', to: 'twp' })

/**
 * Mainland-to-Taiwan terminology the dictionary converter leaves alone or turns
 * into a less idiomatic form for a software UI.
 */
const OVERRIDES = [
  ['設定檔案', '設定檔'],
  ['會話記錄', '對話記錄'],
  ['程式碼塊', '程式碼區塊'],
  ['反饋', '回饋'],
  ['提供商', '供應商'],
  ['文檔', '文件'],
  ['源碼', '原始碼'],
  ['調試', '偵錯'],
  ['渠道', '頻道'],
  ['賬號', '帳號'],
  ['許可權', '權限'],
  ['會話', '對話'],
  ['消息', '訊息'],
  ['剪貼板', '剪貼簿'],
  ['鏈接', '連結'],
  ['視頻', '影片'],
  ['音頻', '音訊'],
  ['文件夾', '資料夾'],
  ['標簽', '標籤'],
  ['插件', '外掛'],
  ['命令行', '命令列'],
  ['日誌', '記錄'],
  ['模塊', '模組'],
  ['字節', '位元組'],
  ['用戶', '使用者'],
  ['登錄', '登入'],
  ['在線', '線上'],
  ['支持', '支援'],
  ['設備', '裝置'],
  ['鼠標', '滑鼠'],
  ['快捷鍵', '快速鍵'],
  ['菜單', '選單'],
  ['項目', '專案'],
  ['進程', '處理程序'],
  ['線程', '執行緒'],
  ['內存', '記憶體'],
  ['硬盤', '硬碟'],
  ['光標', '游標'],
  ['點擊', '點選'],
  ['單擊', '點選'],
  ['拖動', '拖曳'],
  ['拖拽', '拖曳'],
  ['粘貼', '貼上'],
  ['文本', '文字'],
  ['列表', '清單'],
  ['配置', '設定'],
  ['克隆', '複製'],
  ['全屏', '全螢幕'],
  ['彈窗', '彈出視窗'],
  ['時間線', '時間軸'],
  ['計劃', '計畫'],
  ['恢復', '復原'],
  ['工作流', '工作流程'],
  ['編寫', '撰寫'],
  ['界面', '介面'],
  ['智能', '智慧'],
  ['網絡', '網路'],
  ['響應', '回應'],
  ['滾動', '捲動'],
  ['工具欄', '工具列'],
  ['構建', '建置'],
  ['令牌', '權杖'],
  ['協議', '協定'],
  ['通過', '透過'],
  ['示例', '範例'],
  ['生成', '產生'],
  // Taiwan vocabulary and register fixes: applied after OpenCC phrases.
  ['設定文件', '設定檔'],
  ['執行時檢查', '執行階段檢查'],
  ['執行時上下文', '執行階段內容'],
  ['查詢執行時', '查詢執行環境'],
  ['標識該', '識別該'],
  ['標識', '識別碼'],
  ['介面卡', '配接器'],
  ['祖先對話', '上層對話'],
  ['單清單', '單一清單'],
  ['鬆開組合鍵', '放開組合鍵'],
  ['聲明瞭', '宣告了'],
  ['以下包', '以下套件'],
  ['提交回饋', '送出回饋'],
  ['提交內容', '送出內容'],
  ['未提交', '未送出'],
  ['再提交', '再送出'],
  ['無法提交', '無法送出'],
  ['正在提交', '正在送出'],
  ['擴充套件', '擴充'],
  ['軟體包', '軟體套件'],
  ['中轉站', '中繼服務'],
  ['限流', '流量限制'],
  ['獲取', '取得'],
  ['服務端', '伺服器端'],
  ['檢測', '偵測'],
  ['發送', '傳送'],
  ['憑據', '憑證'],
  ['分叉', '分支'],
  ['彈層', '彈出層'],
  ['空閒', '閒置'],
  ['丟失', '遺失'],
  ['開銷', '成本'],
  ['複用', '重複使用'],
  ['映象', '鏡像'],
  ['登入檔', '註冊表'],
  ['依賴', '相依'],
  ['迴復', '回覆'],
  ['併發送', '並發送'],
  ['只讀', '唯讀'],
  ['後臺', '背景'],
  ['全域性', '全域'],
  ['腳註', '註腳'],
  ['超時', '逾時'],
  ['充值', '儲值'],
  ['審批', '核准'],
  ['當前', '目前'],
  ['自定義', '自訂'],
  ['定製', '自訂'],
  ['提供方', '供應商'],
  ['程序', '處理程序'],
  ['釋出', '發布'],
  ['派生', '衍生'],
]

/** Convert one value: sentinel-protected, converted, then normalized. */
function convertValue(source) {
  let text = convert(source)
  for (const [from, to] of OVERRIDES) text = text.split(from).join(to)
  return text
}

const out = []
let changed = 0
let untouched = 0
for (const entry of namespaces) {
  const dict = {}
  for (const [key, value] of Object.entries(entry.dict)) {
    const text = typeof value === 'string' ? convertValue(value) : String(value)
    dict[key] = text
    if (text === value) untouched++
    else changed++
  }
  out.push({ ns: entry.ns, keys: Object.keys(dict).length, dict })
}

fs.mkdirSync(path.join(here, 'out'), { recursive: true })
fs.writeFileSync(path.join(here, 'out/zh-tw.json'), JSON.stringify(out, null, 2))

console.log('namespaces:', out.length)
console.log('values:', changed + untouched, '| converted:', changed, '| unchanged:', untouched)

// Report residual mainland-only vocabulary so the override list can grow.
const SUSPECT = ['文件', '信息', '软件', '网络', '默认', '设置', '会话', '账号', '权限', '用户', '项目', '菜单', '快捷键', '日志', '模块', '进程', '线程', '内存', '加载', '支持', '插件', '链接']
for (const term of SUSPECT) {
  const hits = []
  for (const entry of out) {
    for (const [key, value] of Object.entries(entry.dict)) {
      if (value.includes(term)) hits.push(`${entry.ns}/${key}: ${value}`)
    }
  }
  if (hits.length) {
    console.log(`\n[${term}] ${hits.length}`)
    for (const hit of hits.slice(0, 4)) console.log('   ', hit.slice(0, 120))
  }
}
