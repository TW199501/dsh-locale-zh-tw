/**
 * Extract every shipped client locale dictionary (zh/en) from the installed DSH
 * app.asar so a zh-TW language pack can be generated from them.
 *
 * esbuild's native binary cannot read inside app.asar, so the TypeScript sources
 * are first mirrored to a real directory with Electron's ASAR-aware fs, then
 * bundled and imported from there.
 */
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'

const installDir = process.env.DSH_INSTALL_DIR
if (!installDir) throw new Error('DSH_INSTALL_DIR is not set')
const scoped = path.resolve(installDir, '../../@deepseek-ai')
const here = import.meta.dirname
const outDir = path.join(here, 'out')
const mirror = path.join(here, 'mirror')
fs.rmSync(mirror, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const packages = fs.readdirSync(scoped).filter((name) => {
  let manifest
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(scoped, name, 'package.json'), 'utf8'))
  } catch {
    return false
  }
  // Every package that ships a browser half carries locale dictionaries,
  // including non-`dsh-client-*` names such as dsh-cua or dsh-timeline.
  return manifest.dsh?.client !== undefined
})

/** Mirror every .ts/.tsx file of the given package sources into `mirror`. */
function mirrorPackage(pkg) {
  let copied = 0
  const walk = (src, depth) => {
    if (depth > 8) return
    let entries
    try {
      entries = fs.readdirSync(src, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules') continue
      const full = path.join(src, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (/\.tsx?$/.test(entry.name)) {
        const target = path.join(mirror, path.relative(scoped, full))
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.writeFileSync(target, fs.readFileSync(full))
        copied++
      }
    }
  }
  walk(path.join(scoped, pkg, 'src'), 0)
  return copied
}

// Record the running harness version: generate.mjs versions the bundle with it,
// so the published version always names the DSH release its dictionaries came from.
const harness = JSON.parse(fs.readFileSync(path.join(installDir, 'package.json'), 'utf8'))
fs.writeFileSync(
  path.join(outDir, 'dsh-version.json'),
  `${JSON.stringify({ name: harness.name, version: harness.version }, null, 2)}\n`,
)
console.log('harness:', harness.name, harness.version)

// Built-in plugins publish their titles and descriptions through each package's
// own locale files, so their text reaches the UI as English + Simplified only.
// Collect the Simplified strings so the bundle can translate them for zh-TW.
const packageText = new Set()
for (const pkg of fs.readdirSync(scoped)) {
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(scoped, pkg, 'locale', 'zh.json'), 'utf8'))
  } catch {
    continue
  }
  for (const field of ['title', 'description']) {
    const value = parsed?.meta?.[field]
    if (typeof value === 'string' && value.trim() !== '') packageText.add(value)
  }
}
// Plugins installed into the profile (official optional plugins such as Linear,
// or the user's own bundles) carry their own locale files outside the harness
// installation. Their metadata reaches the UI as LocalizedText, so collect it
// too or those plugin pages keep the Simplified description.
const profileDir = process.env.DSH_PROFILE_DIR
if (profileDir !== undefined) {
  const nodeModules = path.join(profileDir, 'node_modules')
  let names = []
  try {
    for (const entry of fs.readdirSync(nodeModules, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('@')) {
        try {
          for (const scopedName of fs.readdirSync(path.join(nodeModules, entry.name))) names.push(`${entry.name}/${scopedName}`)
        } catch {}
      } else {
        names.push(entry.name)
      }
    }
  } catch {}
  let profileStrings = 0
  for (const name of names) {
    let parsed
    try {
      parsed = JSON.parse(fs.readFileSync(path.join(nodeModules, name, 'locale', 'zh.json'), 'utf8'))
    } catch {
      continue
    }
    for (const field of ['title', 'description']) {
      const value = parsed?.meta?.[field]
      if (typeof value === 'string' && value.trim() !== '' && !packageText.has(value)) {
        packageText.add(value)
        profileStrings += 1
      }
    }
  }
  console.log('profile package text strings:', profileStrings)
}

fs.writeFileSync(path.join(outDir, 'meta-zh.json'), `${JSON.stringify([...packageText], null, 2)}\n`)
console.log('package text strings:', packageText.size)

let mirrored = 0
for (const pkg of packages) mirrored += mirrorPackage(pkg)
// The one value-bearing bare import used by a dictionary module.
mirrorPackage('dsh-commands')
console.log('mirrored files:', mirrored)

/** Collect candidate dictionary modules under one package's client sources. */
function dictionaryFiles(pkg) {
  const found = []
  const walk = (dir, depth) => {
    if (depth > 7) return
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (['node_modules', 'lib', 'dist'].includes(entry.name)) continue
        walk(full, depth + 1)
      } else if (/^(locale|i18n|locales?)\.tsx?$/.test(entry.name)) {
        found.push(full)
      }
    }
  }
  walk(path.join(mirror, pkg, 'src'), 0)
  return found
}

const aliasPlugin = {
  name: 'dsh-alias',
  setup(b) {
    b.onResolve({ filter: /^@deepseek-ai\/dsh-commands\/builtin$/ }, () => ({
      path: path.join(mirror, 'dsh-commands/src/builtin.ts'),
    }))
  },
}

const results = []
const problems = []

for (const pkg of packages) {
  for (const file of dictionaryFiles(pkg)) {
    const rel = path.relative(mirror, file)
    let code
    try {
      const built = await build({
        entryPoints: [file],
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        write: false,
        logLevel: 'silent',
        plugins: [aliasPlugin],
      })
      code = built.outputFiles[0].text
    } catch (error) {
      problems.push([rel, 'bundle', String(error).slice(0, 240)])
      continue
    }
    const temp = path.join(outDir, rel.split(path.sep).join('__').replace(/\.tsx?$/, '.mjs'))
    fs.writeFileSync(temp, code)
    let mod
    try {
      mod = await import(`file://${temp}`)
    } catch (error) {
      problems.push([rel, 'import', String(error).slice(0, 240)])
      continue
    }
    const zh = mod.zh
    if (!zh || typeof zh !== 'object') {
      problems.push([rel, 'no-zh', Object.keys(mod).join(',')])
      continue
    }
    const ns = typeof mod.NS === 'string'
      ? mod.NS
      : Object.entries(mod).find(([k, v]) => /^(NS|NAMESPACE|NS_NAME)$/.test(k) && typeof v === 'string')?.[1]
    results.push({
      package: pkg,
      file: rel,
      ns: ns ?? null,
      keys: Object.keys(zh).length,
      zh,
      en: mod.en && typeof mod.en === 'object' ? mod.en : null,
    })
  }
}

fs.writeFileSync(path.join(outDir, 'dictionaries.json'), JSON.stringify(results, null, 2))
fs.writeFileSync(path.join(outDir, 'problems.json'), JSON.stringify(problems, null, 2))

console.log('modules:', results.length)
console.log('keys:', results.reduce((n, r) => n + r.keys, 0))
console.log('namespaces:', results.filter(r => r.ns).length, '| without ns:', results.filter(r => !r.ns).length)
for (const r of results.filter(r => !r.ns)) console.log('   no-ns:', r.file, r.keys)
console.log('problems:', problems.length)
for (const p of problems) console.log('   ', p.join(' :: '))
