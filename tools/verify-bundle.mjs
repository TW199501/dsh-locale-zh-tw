/**
 * Static invariants for the language-pack bundle: manifest wiring, locale
 * metadata, icon constraints, and the dictionary shape inside client.js.
 *
 * Run from anywhere: `node tools/verify-bundle.mjs`. Exits non-zero on the
 * first failed group and lists every problem it found.
 */
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname
const root = path.resolve(here, '..')
const problems = []
const fail = message => problems.push(message)

const read = relative => fs.readFileSync(path.join(root, relative), 'utf8')
const exists = relative => fs.existsSync(path.join(root, relative))

const LANGUAGE_ID = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u
const LOCALE_ID = 'zh-TW'
const MINIMUM_ENTRIES = 2000

// --- manifest -----------------------------------------------------------------
let manifest
try {
  manifest = JSON.parse(read('package.json'))
} catch (error) {
  fail(`package.json: ${error.message}`)
}

if (manifest) {
  if (manifest.type !== 'module') fail('package.json: type must be "module"')
  if (typeof manifest.name !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/u.test(manifest.name)) {
    fail(`package.json: unexpected package name ${JSON.stringify(manifest.name)}`)
  }
  if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(manifest.version)) {
    fail(`package.json: unexpected version ${JSON.stringify(manifest.version)}`)
  }
  const patch = manifest.dsh?.bundle?.patch
  if (typeof patch !== 'string' || !patch) fail('package.json: dsh.bundle.patch is missing')
  else for (const file of [patch].flat()) if (!exists(file.replace(/^\.\//u, ''))) fail(`package.json: patch file ${file} does not exist`)

  const client = manifest.dsh?.client
  if (client?.platform !== 'web') fail('package.json: dsh.client.platform must be "web"')
  if (!Array.isArray(client?.inject) || !client.inject.includes('@deepseek-ai/dsh-client-locale')) {
    fail('package.json: dsh.client.inject must list @deepseek-ai/dsh-client-locale')
  }
  for (const entry of ['index.js', 'client.js', 'locale/en.json', 'icon.svg']) {
    if (!exists(entry)) fail(`package.json: missing runtime resource ${entry}`)
  }
  for (const entry of manifest.files ?? []) {
    if (entry.includes('*')) continue
    if (!exists(entry)) fail(`package.json: files entry ${entry} does not exist`)
  }
  if ((manifest.files ?? []).some(entry => entry.startsWith('tools'))) {
    fail('package.json: tools must stay out of the packed files list')
  }
}

// --- patch --------------------------------------------------------------------
if (exists('cordis.patch.yml')) {
  const patch = read('cordis.patch.yml')
  const name = manifest?.name
  if (!/^- insert:/mu.test(patch)) fail('cordis.patch.yml: expected a top-level "- insert:" list')
  if (name && !patch.includes(`name: '${name}'`)) fail(`cordis.patch.yml: does not insert ${name}`)
}

// --- locale metadata ----------------------------------------------------------
const localeDir = path.join(root, 'locale')
let localeFiles = []
try {
  localeFiles = fs.readdirSync(localeDir).filter(file => file.endsWith('.json'))
} catch (error) {
  fail(`locale/: ${error.message}`)
}
if (!localeFiles.includes('en.json')) fail('locale/en.json is required for display metadata')
for (const file of localeFiles) {
  const language = file.slice(0, -'.json'.length)
  if (!LANGUAGE_ID.test(language)) fail(`locale/${file}: filename must be a language id`)
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'))
  } catch (error) {
    fail(`locale/${file}: ${error.message}`)
    continue
  }
  for (const field of ['title', 'description']) {
    const value = parsed?.meta?.[field]
    if (typeof value !== 'string' || value.trim() === '') fail(`locale/${file}: meta.${field} must be a non-empty string`)
    else if (/[\u200B\uFEFF]/u.test(value)) fail(`locale/${file}: meta.${field} contains a zero-width space or BOM`)
  }
  if (parsed?.meta?.detail !== undefined) {
    const detail = parsed.meta.detail
    if (typeof detail !== 'string' || !/\.(?:md|markdown)$/u.test(detail)) fail(`locale/${file}: meta.detail must name a Markdown file`)
    else if (!exists(detail)) fail(`locale/${file}: meta.detail file ${detail} does not exist`)
  }
}
if (!localeFiles.some(file => file.toLowerCase() === `${LOCALE_ID.toLowerCase()}.json`)) {
  fail(`locale/: missing ${LOCALE_ID}.json metadata for the language this bundle adds`)
}

// --- icon ---------------------------------------------------------------------
if (exists('icon.svg')) {
  const icon = read('icon.svg')
  const bytes = fs.statSync(path.join(root, 'icon.svg')).size
  if (bytes > 256 * 1024) fail(`icon.svg: ${bytes} bytes exceeds the 256 KiB icon limit`)
  if (!/^<svg[\s>]/u.test(icon.trimStart())) fail('icon.svg: must start with an <svg> root element')
  if (!icon.trimEnd().endsWith('</svg>')) fail('icon.svg: must end with </svg>')
  if (!/viewBox="[^"]+"/u.test(icon)) fail('icon.svg: missing a viewBox')
  for (const forbidden of ['<script', '<style', '<foreignObject', '<image', '<animate', 'onload=', 'onclick=']) {
    if (icon.includes(forbidden)) fail(`icon.svg: must not contain ${forbidden}`)
  }
  if (/<text[\s>]/u.test(icon)) fail('icon.svg: draw lettering as paths instead of <text>')
}

// --- client half --------------------------------------------------------------
if (exists('client.js')) {
  const client = read('client.js')
  const loadedId = /window\.__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/u.exec(client)?.[1]
  if (!loadedId) fail("client.js: no __ModuleLoader__.load({ id }) found")
  else if (manifest?.name && loadedId !== manifest.name) {
    fail(`client.js: module id ${loadedId} must equal the package name ${manifest.name}`)
  }
  for (const needle of [`'zh-TW'`, 'fallback', 'addLanguage']) {
    if (!client.includes(needle)) fail(`client.js: expected language registration to mention ${needle}`)
  }

  const marker = 'const DICTIONARIES = '
  const start = client.indexOf(marker)
  const end = client.indexOf('\n    const HOST_TEXT', start)
  if (start < 0 || end < 0) fail('client.js: DICTIONARIES literal not found')
  else {
    let dictionaries
    try {
      dictionaries = JSON.parse(client.slice(start + marker.length, end))
    } catch (error) {
      fail(`client.js: DICTIONARIES is not valid JSON: ${error.message}`)
    }
    if (dictionaries) {
      const namespaces = Object.keys(dictionaries)
      if (namespaces.length === 0) fail('client.js: no namespace dictionary registered')
      let entries = 0
      for (const [namespace, dict] of Object.entries(dictionaries)) {
        if (!/^[A-Za-z0-9._-]+$/u.test(namespace)) fail(`client.js: namespace ${JSON.stringify(namespace)} is not a plain key`)
        if (typeof dict !== 'object' || dict === null || Array.isArray(dict)) {
          fail(`client.js: ${namespace} is not a key/value object`)
          continue
        }
        if (Object.keys(dict).length === 0) fail(`client.js: ${namespace} has no entries`)
        for (const [key, value] of Object.entries(dict)) {
          entries++
          if (typeof value !== 'string') fail(`client.js: ${namespace}/${key} is not a string`)
          else if (value.trim() === '') fail(`client.js: ${namespace}/${key} is empty`)
          else if (/[\u200B\uFEFF]/u.test(value)) fail(`client.js: ${namespace}/${key} contains a zero-width space or BOM`)
          if ((value.match(/\{/gu) ?? []).length !== (value.match(/\}/gu) ?? []).length) {
            fail(`client.js: ${namespace}/${key} has unbalanced placeholders`)
          }
          // DSH substitutes {\w+}; braces without a word are literal text (wildcard hints).
          for (const placeholder of value.matchAll(/\{([^}]*)\}/gu)) {
            const token = placeholder[1]
            if (/[\w]/u.test(token) && !/^\w+$/u.test(token)) fail(`client.js: ${namespace}/${key} has a malformed placeholder {${token}}`)
          }
        }
      }
      if (entries < MINIMUM_ENTRIES) fail(`client.js: only ${entries} translated entries (expected at least ${MINIMUM_ENTRIES})`)
      console.log(`dictionaries: ${namespaces.length} namespaces, ${entries} entries`)
    }
  }

  // Package text: built-in plugin titles and descriptions translated after resolveText.
  const hostMarker = 'const HOST_TEXT = '
  const hostStart = client.indexOf(hostMarker)
  const hostEnd = client.indexOf('\n    const FALLBACK_PHRASES', hostStart)
  if (hostStart < 0 || hostEnd < 0) fail('client.js: HOST_TEXT literal not found')
  else {
    let hostText
    try {
      hostText = JSON.parse(client.slice(hostStart + hostMarker.length, hostEnd))
    } catch (error) {
      fail(`client.js: HOST_TEXT is not valid JSON: ${error.message}`)
    }
    if (hostText) {
      const pairs = Object.entries(hostText)
      if (pairs.length < 100) fail(`client.js: only ${pairs.length} package-text entries (expected at least 100)`)
      for (const [key, value] of pairs) {
        if (typeof value !== 'string') fail(`client.js: package text for ${JSON.stringify(key).slice(0, 40)} is not a string`)
        else if (key === value) fail(`client.js: package text entry is unchanged: ${JSON.stringify(key).slice(0, 40)}`)
        else if (/[\u200B\uFEFF]/u.test(value)) fail(`client.js: package text for ${JSON.stringify(key).slice(0, 40)} contains a zero-width space or BOM`)
      }
      console.log(`package text: ${pairs.length} translated strings`)
    }
  }
  if (!client.includes('resolveText')) fail('client.js: no resolveText wrapper for package text')
  if (!client.includes('remote:permissionPresets')) fail('client.js: no permission catalog wrapper')
  if (!client.includes("getOwnPropertyDescriptor(service, 'catalog')")) fail('client.js: permission catalog wrapper does not handle accessor methods')
  if (!client.includes('自訂')) fail('client.js: permission catalog wrapper has no translation')
  if (!client.includes('fallbackTranslate')) fail('client.js: no host text fallback')
  if (!client.includes('FALLBACK_CHARS')) fail('client.js: no fallback character table')
  if (!client.includes('RUNTIME_OPENCC')) fail('client.js: no runtime OpenCC fallback for plugin dictionaries')
  if (!client.includes('zh-tw-locale: plugin dictionary fallback')) fail('client.js: no plugin dictionary fallback registration')
  if (!client.includes('installComposerContextMenu')) fail('client.js: no composer context menu')
  for (const label of ['復原', '重做', '剪下', '複製', '貼上', '全選']) {
    if (!client.includes(`'${label}'`)) fail(`client.js: composer menu is missing the ${label} label`)
  }

  try {
    // Parse-only: never executes the module body.
    new Function(client)
  } catch (error) {
    fail(`client.js: ${error.message}`)
  }
}

// --- report -------------------------------------------------------------------
if (problems.length > 0) {
  console.error(`verify-bundle: ${problems.length} problem(s)`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}
console.log(`verify-bundle: ok (${manifest.name}@${manifest.version}, ${localeFiles.length} locale files)`)
