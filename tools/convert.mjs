/**
 * Convert every extracted Simplified Chinese dictionary value to Traditional
 * Chinese (Taiwan standard) and apply a curated UI terminology override list.
 */
import fs from 'node:fs'
import path from 'node:path'
import { Converter } from 'opencc-js'
import { convertValue, FALLBACK_PHRASES, OVERRIDES } from './lib/terminology.mjs'

const here = import.meta.dirname
const namespaces = JSON.parse(fs.readFileSync(path.join(here, 'out/namespaces.json'), 'utf8'))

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

// Host-provided package text: translate the resolved Simplified string, since
// the locale maps of shipped packages carry no zh-TW entry.
const metaPath = path.join(here, 'out/meta-zh.json')
if (fs.existsSync(metaPath)) {
  const metaZh = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
  const metaMap = {}
  for (const value of metaZh) {
    const text = convertValue(value)
    if (text !== value) metaMap[value] = text
  }
  fs.writeFileSync(path.join(here, 'out/meta-zh-tw.json'), JSON.stringify(metaMap, null, 2))
  console.log(`package text: ${metaZh.length} strings, ${Object.keys(metaMap).length} translated`)
}

// Runtime fallback for text the Host localizes outside Client dictionaries:
// plugin metadata from uninstalled plugins, MCP account copy, server labels.
// Only characters that OpenCC actually changes are kept.
// Derive the Simplified spelling of every terminology override so the runtime
// fallback keeps Taiwan usage for words the character table alone would miss.
const toSimplified = Converter({ from: 'tw', to: 'cn' })
const derivedPhrases = []
for (const [traditional, taiwan] of OVERRIDES) {
  if (!/[^\x00-\x7f]/.test(traditional)) continue
  const simplified = toSimplified(traditional)
  if (simplified !== traditional && simplified !== taiwan) derivedPhrases.push([simplified, taiwan])
}
const seenPhrases = new Set()
const fallbackPhrases = [...FALLBACK_PHRASES, ...derivedPhrases]
  .filter(([from]) => {
    if (seenPhrases.has(from)) return false
    seenPhrases.add(from)
    return true
  })
  .sort((left, right) => right[0].length - left[0].length)

const charConverter = Converter({ from: 'cn', to: 'twp' })
const fallbackChars = {}
for (let code = 0x4e00; code <= 0x9fff; code += 1) {
  const char = String.fromCodePoint(code)
  const converted = charConverter(char)
  if (converted !== char) fallbackChars[char] = converted
}
fs.writeFileSync(
  path.join(here, 'out/s2t.json'),
  JSON.stringify({ phrases: fallbackPhrases, chars: fallbackChars }, null, 0),
)
console.log('fallback: phrases', fallbackPhrases.length, '| chars', Object.keys(fallbackChars).length)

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
