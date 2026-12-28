/**
 * Load the built Client half in a stub module-loader environment and assert the
 * registration contract the Client locale service enforces, including the
 * package-text wrapper over resolveText.
 */
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname
const clientPath = path.resolve(here, '../client.js')
const source = fs.readFileSync(clientPath, 'utf8')

let module = null
globalThis.window = {
  __ModuleLoader__: {
    load({ id, factory }) {
      if (module !== null) throw new Error('module loaded twice')
      module = { id, ...factory(() => { throw new Error('unexpected require') }) }
    },
  },
}

// eslint-disable-next-line no-eval
Function(source)()

const LOCALE_ID_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u
const registered = new Map()
const languages = []
const disposers = []
const catalogue = new Map([['en', { id: 'en' }], ['zh', { id: 'zh', fallback: 'en' }]])
const failures = []
const active = { locale: 'zh-TW' }

// Minimal model of the Client locale runtime: dictionaries, the active
// fallback chain and the lookup/translate methods used by plugin code. The
// generic fallback wraps lookup(), so the stub must expose it as a method on
// the same object that translate() calls through.
const lookup = (ns, key, chain) => {
  for (const locale of chain) {
    const dict = registered.get(`${ns}::${locale.toLowerCase()}`)
    if (dict !== undefined && Object.prototype.hasOwnProperty.call(dict, key)) return dict[key]
  }
  return undefined
}
const fallbackChain = id => {
  const chain = []
  let current = catalogue.get(String(id).toLowerCase())
  while (current !== undefined) {
    chain.push(current.id)
    current = current.fallback === undefined ? undefined : catalogue.get(current.fallback.toLowerCase())
  }
  return chain
}

// The shipped resolveText: maps carry English and Simplified Chinese only.
const resolveText = text => (typeof text === 'string' ? text : text.zh ?? text.en)
const originalResolveText = resolveText

// Stub of the Host permission catalog remote: the derived `custom` state ships
// with hardcoded English name and description.
const presetService = {}
// The Client Remote namespace installs its methods as configurable getters that
// return a fresh callable on every read (RemoteNamespaceService in
// dsh-api-gateway), so the wrapper has to redefine the accessor.
Object.defineProperty(presetService, 'catalog', {
  configurable: true,
  enumerable: true,
  get() {
    return async () => ({
      ok: true,
      value: {
        options: [
          { value: 'custom', name: 'Custom', description: 'Current sandbox and approval settings do not match a preset.' },
          { value: 'read-only', name: 'Read-only', description: 'Nothing may be written.' },
        ],
      },
    })
  },
})
const originalCatalog = Object.getOwnPropertyDescriptor(presetService, 'catalog')

const ctx = {
  effect(fn) {
    const dispose = fn()
    disposers.push(dispose)
    return dispose
  },
  inject(deps, callback) {
    if (!deps.includes('remote:permissionPresets')) return
    callback({
      get: key => (key === 'remote:permissionPresets' ? presetService : undefined),
      effect: fn => {
        const dispose = fn()
        disposers.push(dispose)
        return dispose
      },
    })
  },
  locale: {
    resolveText,
    getSnapshot: () => ({ active: active.locale }),
    lookup,
    translate(ns, key, params) {
      const chain = fallbackChain(this.getSnapshot().active)
      const template = this.lookup(ns, key, chain)
        ?? (ns !== 'common' ? this.lookup('common', key, chain) : undefined)
        ?? key
      if (!params) return template
      return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    },
    bind(ns) {
      return (key, params) => this.translate(ns, key, params)
    },
    addLanguage(input) {
      if (!LOCALE_ID_PATTERN.test(input.id)) failures.push(`bad id ${input.id}`)
      const key = input.id.toLowerCase()
      if (catalogue.has(key)) failures.push(`duplicate language ${input.id}`)
      if (!catalogue.has(input.fallback.toLowerCase())) failures.push(`missing fallback ${input.fallback}`)
      catalogue.set(key, { ...input })
      languages.push(input)
      return () => {}
    },
    register(ns, localeOrDicts, dictArg) {
      const pairs = typeof localeOrDicts === 'string'
        ? [[localeOrDicts, dictArg]]
        : Object.entries(localeOrDicts)
      for (const [locale, dict] of pairs) {
        if (!LOCALE_ID_PATTERN.test(locale)) failures.push(`${ns}: bad locale ${locale}`)
        const key = `${ns}::${locale.toLowerCase()}`
        if (registered.has(key)) failures.push(`${ns}: duplicate registration`)
        if (typeof dict !== 'object' || dict === null) failures.push(`${ns}: missing dictionary`)
        for (const [k, v] of Object.entries(dict)) {
          if (typeof v !== 'string') failures.push(`${ns}/${k}: non-string value`)
          if (v.trim() === '') failures.push(`${ns}/${k}: empty value`)
        }
        registered.set(key, dict)
      }
      return () => {}
    },
  },
}

if (module === null) throw new Error('the module never registered with the loader')
if (module.id !== 'dsh-locale-zh-tw') failures.push(`unexpected module id ${module.id}`)
if (!module.inject?.includes('locale')) failures.push('missing locale injection')

const originalLookup = ctx.locale.lookup
const translatedBeforeApply = ctx.locale.bind('third-party.only-zh')
module.apply(ctx)

// --- plugin dictionary fallback ----------------------------------------------
// Only the bundled namespaces have curated zh-TW dictionaries. A plugin that
// registers the usual zh + en pair must still get Traditional Chinese while
// zh-TW is active; a bound translator captured before apply() covers module
// initialisation order in the real client.
const thirdPartyZh = {
  about: '关于',
  greeting: '已连接的 {name} 个设备',
  flow: '工作流程',
  workflow: '工作流',
  process: '处理程序',
  setting: '后台设置',
}
ctx.locale.register('third-party.only-zh', {
  zh: thirdPartyZh,
  en: {
    about: 'About',
    greeting: 'Connected devices: {name}',
    flow: 'Workflow',
    workflow: 'Workflow',
    process: 'Process',
    setting: 'Backend settings',
  },
})
if (ctx.locale.lookup === originalLookup) failures.push('generic fallback: lookup was not wrapped')
if (translatedBeforeApply('about') !== '關於') {
  failures.push(`generic fallback: third-party zh was not converted (got ${translatedBeforeApply('about')})`)
}
if (translatedBeforeApply('workflow') !== '工作流程') {
  failures.push(`generic fallback: 工作流 was not converted (got ${translatedBeforeApply('workflow')})`)
}
if (translatedBeforeApply('flow') !== '工作流程') {
  failures.push(`generic fallback: 工作流程 was changed twice (got ${translatedBeforeApply('flow')})`)
}
if (translatedBeforeApply('process') !== '處理程序') {
  failures.push(`generic fallback: 处理程序 was converted wrongly (got ${translatedBeforeApply('process')})`)
}
const greeting = translatedBeforeApply('greeting', { name: '开发者' })
if (greeting !== '已連線的 开发者 個裝置') {
  failures.push(`generic fallback: placeholders were not preserved around converted text (got ${greeting})`)
}
active.locale = 'zh'
if (translatedBeforeApply('about') !== '关于') failures.push('generic fallback: converted text while zh was active')
active.locale = 'en'
if (translatedBeforeApply('about') !== 'About') failures.push('generic fallback: changed English output')
active.locale = 'zh-TW'

// An explicit zh-TW dictionary from any plugin must win over the generic
// fallback, even when its wording differs from what the converter would pick.
ctx.locale.register('third-party.explicit', {
  zh: { setting: '后台设置', approve: '批准' },
  en: { setting: 'Backend settings', approve: 'Approve' },
})
ctx.locale.register('third-party.explicit', 'zh-TW', {
  setting: '後台設定',
  approve: '核可',
})
if (ctx.locale.translate('third-party.explicit', 'setting') !== '後台設定') {
  failures.push('generic fallback: explicit zh-TW setting did not win')
}
if (ctx.locale.translate('third-party.explicit', 'approve') !== '核可') {
  failures.push('generic fallback: explicit zh-TW approve did not win')
}
if (ctx.locale.translate('remoteConnection', 'pairing.unavailable') !== '此申請已不在待核准狀態') {
  failures.push('generic fallback: a curated built-in translation was altered')
}

// --- package text ------------------------------------------------------------
const marker = 'const HOST_TEXT = '
const start = source.indexOf(marker)
const end = source.indexOf('\n    const FALLBACK_PHRASES', start)
let hostText = {}
if (start < 0 || end < 0) failures.push('client.js: HOST_TEXT literal not found')
else {
  try {
    hostText = JSON.parse(source.slice(start + marker.length, end))
  } catch (error) {
    failures.push(`client.js: HOST_TEXT is not valid JSON: ${error.message}`)
  }
}
const entries = Object.entries(hostText)
if (entries.length === 0) failures.push('client.js: HOST_TEXT has no entries')
for (const [key, value] of entries) {
  if (typeof key !== 'string' || typeof value !== 'string') failures.push('client.js: HOST_TEXT entry is not a string pair')
  if (key === value) failures.push(`client.js: HOST_TEXT maps an unchanged string: ${key.slice(0, 30)}`)
}

if (ctx.locale.resolveText === originalResolveText) failures.push('resolveText was not wrapped')
if (entries.length > 0) {
  const [zh, tw] = entries[0]
  const translated = ctx.locale.resolveText({ en: 'placeholder', zh })
  if (translated !== tw) failures.push(`resolveText did not translate package text (got ${translated})`)
  const literal = 'plain literal'
  if (ctx.locale.resolveText(literal) !== literal) failures.push('resolveText altered a literal string')
  active.locale = 'zh'
  if (ctx.locale.resolveText({ en: 'placeholder', zh }) !== zh) failures.push('resolveText translated outside zh-TW')
  active.locale = 'zh-TW'
}

// --- permission preset text --------------------------------------------------
const catalog = await presetService.catalog()
const options = catalog.value.options
if (options?.[0]?.name !== '自訂') failures.push(`permission catalog: custom name not translated (got ${options?.[0]?.name})`)
if (typeof options?.[0]?.description !== 'string' || !/[\u4e00-\u9fff]/u.test(options[0].description)) {
  failures.push('permission catalog: custom description not translated')
}
if (options?.[1]?.name !== 'Read-only' || options?.[1]?.description !== 'Nothing may be written.') {
  failures.push('permission catalog: unrelated option changed')
}
active.locale = 'zh'
const simplified = await presetService.catalog()
if (simplified.value.options[0].name !== 'Custom') failures.push('permission catalog: translated outside zh-TW')
active.locale = 'zh-TW'

// --- host text fallback ------------------------------------------------------
// Text the Host localizes outside Client dictionaries (plugin metadata from
// plugins that ship no zh-TW, MCP account copy) must come out Traditional.
const hostOnly = ctx.locale.resolveText({ en: 'Connected', zh: '已连接' })
if (!/[\u4e00-\u9fff]/u.test(hostOnly)) failures.push('fallback: no Chinese output')
else if (!/[\u4e00-\u9fff]/u.test(hostOnly) || hostOnly.includes('连')) failures.push(`fallback: did not convert 已连接 (got ${hostOnly})`)
const hostSentence = ctx.locale.resolveText({ en: 'x', zh: '授权需要在运行 DSH 的这台电脑上的浏览器中完成。' })
if (hostSentence.includes('授权') || hostSentence.includes('这台')) failures.push(`fallback: did not convert the sentence (got ${hostSentence})`)
if (entries.length > 0) {
  const exact = entries[0]
  if (ctx.locale.resolveText({ en: 'placeholder', zh: exact[0] }) !== exact[1]) failures.push('fallback overrode an exact HOST_TEXT entry')
}

console.log('module id:', module.id)
console.log('languages:', JSON.stringify(languages))
console.log('namespaces registered:', registered.size)
console.log('keys registered:', [...registered.values()].reduce((n, d) => n + Object.keys(d).length, 0))
console.log('package text entries:', entries.length)
console.log('failures:', failures.length)
for (const failure of failures.slice(0, 20)) console.log('  ', failure)

// Disposing must restore the shared service method.
for (const dispose of disposers.reverse()) dispose()
if (ctx.locale.resolveText !== originalResolveText) failures.push('dispose did not restore resolveText')
const restoredCatalog = Object.getOwnPropertyDescriptor(presetService, 'catalog')
if (restoredCatalog === undefined || restoredCatalog.get !== originalCatalog.get || restoredCatalog.enumerable !== originalCatalog.enumerable || restoredCatalog.configurable !== originalCatalog.configurable) failures.push('dispose did not restore the permission catalog')
if (ctx.locale.lookup !== originalLookup) failures.push('dispose did not restore lookup')
if (translatedBeforeApply('about') !== '关于') failures.push('dispose left the generic fallback active')
if (failures.length > 0) {
  console.log('after dispose failures:', failures.length)
  for (const failure of failures.slice(0, 20)) console.log('  ', failure)
  process.exit(1)
}
console.log('dispose: locale methods restored')
