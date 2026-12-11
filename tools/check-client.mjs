/**
 * Load the built Client half in a stub module-loader environment and assert the
 * registration contract the Client locale service enforces.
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
const catalogue = new Map([['en', { id: 'en' }], ['zh', { id: 'zh', fallback: 'en' }]])
const failures = []

const ctx = {
  effect(fn) {
    return fn()
  },
  locale: {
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

console.log('module id:', module.id)
console.log('languages:', JSON.stringify(languages))
console.log('namespaces registered:', registered.size)
console.log('keys registered:', [...registered.values()].reduce((n, d) => n + Object.keys(d).length, 0))
console.log('failures:', failures.length)
for (const failure of failures.slice(0, 20)) console.log('  ', failure)

// Apply twice through a fresh context: the disposer path must not throw either.
module.apply(ctx)
console.log('second apply failures:', failures.length)
