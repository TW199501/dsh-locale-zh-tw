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

// The shipped resolveText: maps carry English and Simplified Chinese only.
const resolveText = text => (typeof text === 'string' ? text : text.zh ?? text.en)
const originalResolveText = resolveText

// Stub of the Host permission catalog remote: the derived `custom` state ships
// with hardcoded English name and description.
const presetService = {
  catalog: async () => ({
    ok: true,
    value: {
      options: [
        { value: 'custom', name: 'Custom', description: 'Current sandbox and approval settings do not match a preset.' },
        { value: 'read-only', name: 'Read-only', description: 'Nothing may be written.' },
      ],
    },
  }),
}
const originalCatalog = presetService.catalog

const ctx = {
  effect(fn) {
    const dispose = fn()
    disposers.push(dispose)
    return dispose
  },
  inject(deps, callback) {
    if (!deps.includes('remote.permissionPresets')) return
    callback({
      get: key => (key === 'remote.permissionPresets' ? presetService : undefined),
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
    addLanguage(input) {
      if (!LOCALE_ID_PATTERN.test(input.id)) failures.push(`bad id ${input.id}`)
      const key = input.id.toLowerCase()
      if (catalogue.has(key)) failures.push(`duplicate language ${input.id}`)
      if (!catalogue.has(input.fallback.toLowerCase())) failures.push(`missing fallback ${input.fallback}`)
      catalogue.set(key, { ...input })
      languages.push(input)
      return () => {}
    },
    register(ns, locale, dict) {
      if (!LOCALE_ID_PATTERN.test(locale)) failures.push(`${ns}: bad locale ${locale}`)
      const key = `${ns}::${locale.toLowerCase()}`
      if (registered.has(key)) failures.push(`${ns}: duplicate registration`)
      if (typeof dict !== 'object' || dict === null) failures.push(`${ns}: missing dictionary`)
      for (const [k, v] of Object.entries(dict)) {
        if (typeof v !== 'string') failures.push(`${ns}/${k}: non-string value`)
        if (v.trim() === '') failures.push(`${ns}/${k}: empty value`)
      }
      registered.set(key, dict)
      return () => {}
    },
  },
}

if (module === null) throw new Error('the module never registered with the loader')
if (module.id !== 'dsh-locale-zh-tw') failures.push(`unexpected module id ${module.id}`)
if (!module.inject?.includes('locale')) failures.push('missing locale injection')

module.apply(ctx)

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
if (presetService.catalog !== originalCatalog) failures.push('dispose did not restore the permission catalog')
if (failures.length > 0) {
  console.log('after dispose failures:', failures.length)
  for (const failure of failures.slice(0, 20)) console.log('  ', failure)
  process.exit(1)
}
console.log('dispose: resolveText restored')
