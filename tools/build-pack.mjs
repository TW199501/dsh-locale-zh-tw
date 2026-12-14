/**
 * Build a namespace -> Simplified Chinese dictionary map for the installed DSH
 * client tree, purely from the mirrored TypeScript sources.
 *
 * Every `ctx.locale.register(ns, dicts)` call is resolved statically: the
 * namespace identifier and the `zh` dictionary are followed through local
 * constants and relative imports, then the dictionary object literal is
 * evaluated with its referenced constants bound as parameters (only strings,
 * object literals, arrays and spreads appear in these literals).
 */
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname
const mirror = path.join(here, 'mirror')

/** Mirror paths for bare specifiers a dictionary module imports values from. */
const ALIASES = {
  '@deepseek-ai/dsh-commands/builtin': path.join(mirror, 'dsh-commands/src/builtin.ts'),
}

const fileCache = new Map()
function readFile(file) {
  let text = fileCache.get(file)
  if (text === undefined) {
    text = fs.readFileSync(file, 'utf8')
    fileCache.set(file, text)
  }
  return text
}

/** Scan forward from an opening bracket and return the balanced text. */
function sliceBalanced(text, start) {
  const open = text[start]
  const close = open === '{' ? '}' : open === '[' ? ']' : open === '(' ? ')' : null
  if (!close) throw new Error(`not a bracket at ${start}: ${JSON.stringify(open)}`)
  let depth = 0
  for (let i = start; i < text.length; i++) {
    const char = text[i]
    if (char === "'" || char === '"' || char === '`') {
      const quote = char
      for (i++; i < text.length; i++) {
        if (text[i] === '\\') i++
        else if (text[i] === quote) break
      }
      continue
    }
    if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      continue
    }
    if (char === '/' && text[i + 1] === '*') {
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++
      i++
      continue
    }
    if (char === open) depth++
    else if (char === close) {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  throw new Error(`unbalanced bracket at ${start}`)
}

/** Split a call's argument text at top-level commas. */
function splitArgs(text) {
  const args = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === "'" || char === '"' || char === '`') {
      const quote = char
      for (i++; i < text.length; i++) {
        if (text[i] === '\\') i++
        else if (text[i] === quote) break
      }
      continue
    }
    if (char === '{' || char === '[' || char === '(') depth++
    else if (char === '}' || char === ']' || char === ')') depth--
    else if (char === ',' && depth === 0) {
      args.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  const tail = text.slice(start).trim()
  if (tail !== '') args.push(tail)
  return args
}

/** Map a source file's value imports and re-exports to their local identifiers. */
function bindingsOf(file) {
  const source = readFile(file)
  const map = new Map()
  const add = (clause, specifier) => {
    // `import * as ns from './file'`: whole-module binding read as ns.export.
    const namespace = /^\s*\*\s+as\s+([A-Za-z_$][\w$]*)\s*$/.exec(clause)
    if (namespace !== null) {
      map.set(namespace[1], { specifier, importedName: null, namespace: true })
      return
    }
    const braces = /\{([\s\S]*)\}/.exec(clause)
    if (!braces) return
    for (const part of braces[1].split(',')) {
      const trimmed = part.trim()
      if (trimmed === '' || trimmed.startsWith('type ')) continue
      const [importedName, localName] = trimmed.split(/\s+as\s+/)
      map.set((localName ?? importedName).trim(), { specifier, importedName: importedName.trim() })
    }
  }
  let match
  const reexport = /^export\s+(?!type\b)(\{[^}]*\})\s+from\s+'([^']+)'/gm
  while ((match = reexport.exec(source)) !== null) add(match[1], match[2])
  const imported = /^import\s+(?!type\b)([^;]*?)\s+from\s+'([^']+)'/gm
  while ((match = imported.exec(source)) !== null) add(match[1], match[2])
  return map
}

/** Resolve a relative module specifier (or an aliased bare one) to a mirror file. */
function resolveModule(specifier) {
  if (ALIASES[specifier] && fs.existsSync(ALIASES[specifier])) return ALIASES[specifier]
  if (!specifier.startsWith('.')) return null
  const base = path.resolve(path.dirname(currentFile), specifier)
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
  }
  return null
}

let currentFile = ''
function resolveFrom(fromFile, specifier) {
  currentFile = fromFile
  return resolveModule(specifier)
}

/** Find the initializer text of `const NAME =` (exported or not) in a file. */
function findConstText(file, name) {
  const source = readFile(file)
  const pattern = new RegExp(`(?:export\\s+)?const\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?::[^=]+)?=\\s*`, 'm')
  const match = pattern.exec(source)
  if (!match) return null
  return source.slice(match.index + match[0].length)
}

const RESERVED = new Set(['true', 'false', 'null', 'undefined', 'this', 'new', 'typeof', 'in', 'of', 'void', 'as'])

/** Collect identifier tokens outside string literals. */
function identifiersIn(text) {
  const found = new Set()
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === "'" || char === '"') {
      const quote = char
      for (i++; i < text.length; i++) {
        if (text[i] === '\\') i++
        else if (text[i] === quote) break
      }
      continue
    }
    const spread = text.slice(i - 3, i) === '...'
    if (/[A-Za-z_$]/.test(char) && !/[\w$]/.test(text[i - 1] ?? '') && (spread || text[i - 1] !== '.')) {
      let end = i + 1
      while (end < text.length && /[\w$]/.test(text[end])) end++
      const token = text.slice(i, end)
      if (!RESERVED.has(token)) found.add(token)
      i = end - 1
    }
  }
  return found
}

const valueMemo = new Map()
const resolving = new Set()

/** Resolve a named constant to its runtime value (string or literal object). */
function resolveValue(file, name, depth = 0) {
  if (depth > 12) return undefined
  const key = `${file}::${name}`
  // `ns.export` read of a whole-module import.
  const member = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/.exec(name)
  if (member !== null) {
    const binding = bindingsOf(file).get(member[1])
    if (binding?.namespace === true) {
      const target = resolveFrom(file, binding.specifier)
      if (target !== null) {
        const value = resolveValue(target, member[2], depth + 1)
        valueMemo.set(key, value)
        return value
      }
    }
  }
  if (valueMemo.has(key)) return valueMemo.get(key)
  if (resolving.has(key)) return undefined
  resolving.add(key)
  try {
    const initializer = findConstText(file, name)
    if (initializer !== null) {
      const text = initializer.trimStart()
      const string = /^'([^']*)'/.exec(text) ?? /^"([^"]*)"/.exec(text)
      if (string) return string[1] ?? string[2]
      if (text.startsWith('{') || text.startsWith('[')) {
        const value = evaluateLiteral(file, sliceBalanced(text, 0))
        valueMemo.set(key, value)
        return value
      }
      const alias = /^([A-Za-z_$][\w$]*)/.exec(text)
      if (alias && alias[1] !== name) {
        const value = resolveValue(file, alias[1], depth + 1)
        valueMemo.set(key, value)
        return value
      }
      return undefined
    }
    const binding = bindingsOf(file).get(name)
    if (binding) {
      const target = resolveFrom(file, binding.specifier)
      if (target) {
        const value = resolveValue(target, binding.importedName, depth + 1)
        valueMemo.set(key, value)
        return value
      }
    }
    return undefined
  } finally {
    resolving.delete(key)
  }
}

/** Evaluate an object/array literal, binding every resolvable identifier. */
/** Replace `ns.export` reads of whole-module imports with their literal values. */
function expandNamespaceMembers(file, text) {
  let output = text
  for (const [local, binding] of bindingsOf(file)) {
    if (binding.namespace !== true) continue
    const target = resolveFrom(file, binding.specifier)
    if (target === null) continue
    const pattern = new RegExp(`\\b${local.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.([A-Za-z_$][\\w$]*)`, 'g')
    output = output.replace(pattern, (match, exported) => {
      const value = resolveValue(target, exported)
      return value === undefined ? match : JSON.stringify(value)
    })
  }
  return output
}

function evaluateLiteral(file, text) {
  text = expandNamespaceMembers(file, text)
  const names = []
  const values = []
  for (const identifier of identifiersIn(text)) {
    const value = resolveValue(file, identifier)
    if (value === undefined) continue
    names.push(identifier)
    values.push(value)
  }
  return Function(...names, `"use strict"; return (${text})`)(...values)
}

/** Resolve a namespace expression to its string value. */
function resolveString(file, expression) {
  const text = expression.trim()
  const literal = /^'([^']*)'$/.exec(text) ?? /^"([^"]*)"$/.exec(text)
  if (literal) return literal[1]
  if (!/^[A-Za-z_$][\w$]*$/.test(text)) return null
  const value = resolveValue(file, text)
  return typeof value === 'string' ? value : null
}

/** Follow an expression to the source text of its object/array literal. */
function resolveLiteralText(file, expression, depth = 0) {
  if (depth > 12) return null
  const text = expression.trim()
  const member = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/.exec(text)
  if (member !== null) {
    const binding = bindingsOf(file).get(member[1])
    if (binding?.namespace === true) {
      const target = resolveFrom(file, binding.specifier)
      if (target !== null) return resolveLiteralText(target, member[2], depth + 1)
    }
    return null
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    return { file, text: sliceBalanced(text, 0) }
  }
  if (!/^[A-Za-z_$][\w$]*$/.test(text)) return null
  const initializer = findConstText(file, text)
  if (initializer !== null) {
    const next = initializer.trimStart()
    if (next.startsWith('{') || next.startsWith('[')) return { file, text: sliceBalanced(next, 0) }
    const alias = /^([A-Za-z_$][\w$]*)/.exec(next)
    if (alias && alias[1] !== text) return resolveLiteralText(file, alias[1], depth + 1)
    return null
  }
  const binding = bindingsOf(file).get(text)
  if (binding) {
    const target = resolveFrom(file, binding.specifier)
    if (target) return resolveLiteralText(target, binding.importedName, depth + 1)
  }
  return null
}

/** Extract the `zh` dictionary from a resolved object or pair-table literal. */
function zhFromLiteral(literal) {
  if (literal.text.startsWith('[')) {
    const table = evaluateLiteral(literal.file, literal.text)
    if (!Array.isArray(table)) return null
    const pair = table.find(row => Array.isArray(row) && row[0] === 'zh')
    return pair && typeof pair[1] === 'object' ? pair[1] : null
  }
  const property = /(?:^|[{,\s])['"]?zh['"]?\s*:\s*([A-Za-z_$][\w$]*)/.exec(literal.text)
  if (property) {
    const nested = resolveLiteralText(literal.file, property[1])
    if (nested) return zhFromLiteral(nested)
    const value = resolveValue(literal.file, property[1])
    return value && typeof value === 'object' ? value : null
  }
  if (/(?:^|[{,]\s*)zh\s*(?=[,}])/.test(literal.text)) {
    const nested = resolveLiteralText(literal.file, 'zh')
    if (nested) return zhFromLiteral(nested)
  }
  const value = evaluateLiteral(literal.file, literal.text)
  if (!value || typeof value !== 'object') return null
  // A resolved literal that has no `zh` key is already the zh dictionary itself.
  return typeof value.zh === 'object' ? value.zh : value
}

function walk(dir, cb) {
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
      walk(full, cb)
    } else if (/\.(ts|tsx)$/.test(entry.name)) cb(full)
  }
}

// extract.mjs mirrors every package that declares dsh.client, plus dsh-commands.
const packages = fs.readdirSync(mirror)
const namespaces = new Map()
const failures = []

for (const pkg of packages) {
  walk(path.join(mirror, pkg, 'src'), file => {
    const source = readFile(file)
    let index = -1
    while ((index = source.indexOf('locale.register(', index + 1)) !== -1) {
      const open = index + 'locale.register('.length - 1
      let callText
      try {
        callText = sliceBalanced(source, open).slice(1, -1)
      } catch {
        failures.push([path.relative(mirror, file), 'unbalanced call'])
        continue
      }
      const args = splitArgs(callText)
      const ns = args[0] ? resolveString(file, args[0]) : null
      let dicts = null
      try {
        if (args.length >= 3) {
          // register(ns, locale, dict) inside a loop over a [locale, dict] table.
          for (const table of findArrayTables(file)) {
            const literal = { file, text: table }
            const zh = zhFromLiteral(literal)
            if (zh) {
              dicts = zh
              break
            }
          }
        } else if (args[1]) {
          const literal = resolveLiteralText(file, args[1])
          if (literal) dicts = zhFromLiteral(literal)
        }
      } catch (error) {
        failures.push([path.relative(mirror, file), `dict: ${error.message}`])
      }
      if (!ns) failures.push([path.relative(mirror, file), `ns: ${args[0]}`])
      else if (!dicts) failures.push([path.relative(mirror, file), `zh for ${ns}`])
      if (ns && dicts) namespaces.set(ns, { ns, package: pkg, file: path.relative(mirror, file), dict: dicts })
    }
  })
}

/** Find every array literal assigned to a top-level constant in a file. */
function findArrayTables(file) {
  const source = readFile(file)
  const tables = []
  const pattern = /(?:export\s+)?const\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*(?=\[)/g
  let match
  while ((match = pattern.exec(source)) !== null) {
    const start = match.index + match[0].length
    try {
      tables.push(sliceBalanced(source, start))
    } catch {
      // ignore malformed regions
    }
  }
  return tables
}

fs.writeFileSync(path.join(here, 'out/namespaces.json'), JSON.stringify([...namespaces.values()], null, 2))
const totalKeys = [...namespaces.values()].reduce((n, entry) => n + Object.keys(entry.dict).length, 0)
console.log('namespaces:', namespaces.size, 'keys:', totalKeys)
console.log('\n--- failures ---')
for (const f of failures) console.log('  ', f.join(' :: '))
