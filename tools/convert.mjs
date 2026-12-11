/**
 * Convert every extracted Simplified Chinese dictionary value to Traditional
 * Chinese (Taiwan standard) and apply a curated UI terminology override list.
 */
import fs from 'node:fs'
import path from 'node:path'
import { convertValue } from './lib/terminology.mjs'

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
