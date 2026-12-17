/**
 * Assert the packaged file set: every runtime resource is packed, and the
 * generator tooling or CI metadata never leaks into what users install.
 *
 * Uses `npm pack --dry-run --json`, the same packing rules pnpm applies to a
 * git-installed dependency, so this also proves a GitHub install works.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const here = import.meta.dirname
const root = path.resolve(here, '..')

const REQUIRED = [
  'package.json',
  'index.js',
  'client.js',
  'cordis.patch.yml',
  'icon.svg',
  'README.md',
  'THIRD_PARTY_NOTICES.md',
  'LICENSE',
  'locale/en.json',
  'locale/zh.json',
  'locale/zh-TW.json',
]

// Isolate npm from a broken or shared user cache; --dry-run writes nothing else.
const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'check-pack-'))
let raw
try {
  raw = execFileSync('npm', ['pack', '--dry-run', '--json'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, npm_config_cache: cache },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
} finally {
  fs.rmSync(cache, { recursive: true, force: true })
}
const packed = JSON.parse(raw.slice(raw.indexOf('[')))
const files = packed[0].files.map(entry => entry.path)
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

const problems = []
for (const file of REQUIRED) {
  if (!files.includes(file)) problems.push(`missing from the packed package: ${file}`)
}
for (const file of files) {
  if (file.startsWith('tools/') || file.startsWith('.github/') || file.startsWith('.git/')) {
    problems.push(`tooling leaked into the packed package: ${file}`)
  }
}
for (const entry of manifest.files ?? []) {
  if (entry.includes('*')) continue
  if (!files.includes(entry)) problems.push(`package.json files entry not packed: ${entry}`)
}

if (problems.length > 0) {
  console.error(`check-pack: ${problems.length} problem(s)`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log(`check-pack: ok (${files.length} files, ${(packed[0].size ?? 0)} bytes)`)
for (const file of files) console.log(`  ${file}`)
