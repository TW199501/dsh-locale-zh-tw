/**
 * Emit the zh-TW language-pack bundle from the generated dictionaries:
 * manifest, patch, Host half, Client half, locale metadata, icon, README.
 */
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'
import { OVERRIDES } from './lib/terminology.mjs'

const here = import.meta.dirname
// tools/ sits inside the package, so the repository root is also the package root.
const packageDir = path.resolve(here, '..')

const harness = JSON.parse(fs.readFileSync(path.join(here, 'out/dsh-version.json'), 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(harness.version ?? '')) {
  throw new Error(`unexpected harness version ${JSON.stringify(harness.version)}`)
}

/**
 * Bundle version: the harness version, plus an optional revision for fixes that
 * do not change the harness (`0.2.2-rc.5-1`). The revision resets to 0 whenever
 * the harness version changes.
 *
 *   node generate.mjs --bump-revision   # translation fix on the same harness
 *   node generate.mjs --revision=3      # pin an explicit revision
 *   node generate.mjs --revision=0      # drop the revision
 */
function existingVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')).version ?? ''
  } catch {
    return ''
  }
}

const flags = process.argv.slice(2)
const revisionFlag = flags.find(argument => argument.startsWith('--revision='))
const previous = existingVersion()
let revision = 0
if (previous.startsWith(`${harness.version}-`)) {
  const parsed = Number(previous.slice(harness.version.length + 1))
  if (Number.isInteger(parsed) && parsed > 0) revision = parsed
}
if (flags.includes('--bump-revision')) revision += 1
if (revisionFlag !== undefined) {
  const parsed = Number(revisionFlag.slice('--revision='.length))
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`unexpected --revision value ${revisionFlag}`)
  revision = parsed
}
const version = revision === 0 ? harness.version : `${harness.version}-${revision}`

// The bundle ships dictionaries for the DSH line it was generated from; widen
// this range when a newer DSH line arrives.
const ENGINES_DSH = '>=0.4.0-rc.1 <0.5.0'

const composerMenu = fs.readFileSync(path.join(here, 'parts/composer-menu.js'), 'utf8').trimEnd()
const sidebarDock = fs.readFileSync(path.join(here, 'parts/sidebar-dock.js'), 'utf8').trimEnd()
const metaPath = path.join(here, 'out/meta-zh-tw.json')
const hostText = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {}
const s2tPath = path.join(here, 'out/s2t.json')
const fallback = fs.existsSync(s2tPath) ? JSON.parse(fs.readFileSync(s2tPath, 'utf8')) : { phrases: [], chars: {} }

// The runtime converter is only used for third-party dictionary keys that have
// no zh-TW entry. Bundle the same OpenCC cn→twp converter used for the
// generated dictionaries so those strings get the same Taiwan wording without
// requiring every plugin to ship its own zh-TW dictionary. esbuild is a build
// tool only; the generated bundle is still a single plain client.js.
const runtimeOpenCCResult = await build({
  stdin: {
    contents: `import * as OpenCC from 'opencc-js/cn2t'
export const convert = OpenCC.Converter({ from: 'cn', to: 'twp' })
`,
    resolveDir: here,
    sourcefile: 'runtime-opencc-entry.mjs',
  },
  bundle: true,
  format: 'iife',
  globalName: '__DSH_ZH_TW_OPENCC__',
  platform: 'browser',
  target: 'es2018',
  charset: 'utf8',
  legalComments: 'none',
  minify: true,
  write: false,
})
const runtimeOpenCC = runtimeOpenCCResult.outputFiles[0]?.text?.trim()
if (!runtimeOpenCC) throw new Error('failed to build the runtime OpenCC converter')

const original = new Map()
for (const entry of JSON.parse(fs.readFileSync(path.join(here, 'out/namespaces.json'), 'utf8'))) {
  original.set(entry.ns, entry.dict)
}
const converted = JSON.parse(fs.readFileSync(path.join(here, 'out/zh-tw.json'), 'utf8'))

/** Hand-checked replacements that the phrase rules cannot express safely. */
const EXACT = {
  common: { submit: '送出' },
  'agent-team': { blocked: '被相依性阻塞' },
  pluginManager: { rowPhasePending: '等待相依套件' },
}

const dictionaries = {}
let entries = 0
let skipped = 0
for (const entry of converted) {
  const source = original.get(entry.ns) ?? {}
  const dict = {}
  for (const [key, value] of Object.entries(entry.dict)) {
    const exact = EXACT[entry.ns]?.[key]
    if (exact !== undefined) {
      dict[key] = exact
      entries++
      continue
    }
    if (value === source[key]) {
      skipped++
      continue
    }
    dict[key] = value
    entries++
  }
  if (Object.keys(dict).length > 0) dictionaries[entry.ns] = dict
}

fs.mkdirSync(path.join(packageDir, 'locale'), { recursive: true })

const write = (relative, contents) => {
  const target = path.join(packageDir, relative)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, contents)
}

write('package.json', `${JSON.stringify({
  name: 'dsh-locale-zh-tw',
  version,
  private: true,
  type: 'module',
  description: `Traditional Chinese (Taiwan) interface language and Windows Desktop sidebar customization (while zh-TW is selected) for DeepSeek Harness ${harness.version}.`,
  license: 'MIT',
  engines: { dsh: ENGINES_DSH },
  exports: {
    '.': './index.js',
    './client': './client.js',
    './locale/*.json': './locale/*.json',
    './icon': './icon.svg',
  },
  files: ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'README.md', 'THIRD_PARTY_NOTICES.md'],
  dsh: {
    bundle: { patch: './cordis.patch.yml' },
    client: { platform: 'web', immediately: true, inject: ['@deepseek-ai/dsh-client-locale'] },
  },
}, null, 2)}\n`)

write('cordis.patch.yml', `- insert:\n    - id: zh-tw-locale\n      name: 'dsh-locale-zh-tw'\n`)

write('index.js', `/** Host half of the Traditional Chinese language pack: the Client half owns all copy. */
export function apply() {}
`)

const clientSource = `/**
 * Traditional Chinese (Taiwan) interface language for DeepSeek Harness.
 *
 * Registers the \`zh-TW\` language with the Client locale service and supplies a
 * dictionary for every namespace the shipped interface owns. Untranslated or
 * newly added keys fall back to the shipped Simplified Chinese (\`zh\`) copy, then
 * to English, so a newer harness stays readable instead of showing raw keys.
 *
 * DICTIONARIES is generated from the dictionaries of DeepSeek Harness
 * ${harness.version}; this bundle is version ${version}; entries whose
 * Traditional form equals the Simplified one are omitted.
 *
 * HOST_TEXT covers text that ships with each package instead of a namespace
 * dictionary: built-in plugin titles and descriptions arrive as English plus
 * Simplified Chinese maps, so they are translated after resolveText picks the
 * Simplified entry.
 *
 * Third-party plugins that register only a zh dictionary still fall back to
 * Simplified Chinese. RUNTIME_OPENCC supplies the same OpenCC cn→twp +
 * Taiwan-terms conversion for namespaces this pack does not own; explicit
 * zh-TW translations always win. The bundled converter is opencc-js v1.4.2.
 *
 * On Windows Desktop the pack also installs an optional sidebar layout
 * customization while zh-TW is active: New chat moves beside the account,
 * the expanded brand row keeps only the DeepSeek whale mark, a functional
 * 56px rail remains when collapsed, and that rail has a right-side workspace
 * picker. Other platforms and other active locales keep the shipped layout.
 */
${composerMenu}
${sidebarDock}

window.__ModuleLoader__.load({
  id: 'dsh-locale-zh-tw',
  factory(require) {
    const DICTIONARIES = ${JSON.stringify(dictionaries, null, 0)}
    const HOST_TEXT = ${JSON.stringify(hostText, null, 0)}
    const FALLBACK_PHRASES = ${JSON.stringify(fallback.phrases, null, 0)}
    const FALLBACK_CHARS = ${JSON.stringify(fallback.chars, null, 0)}
    const LOCALE_ID = 'zh-TW'
    const RUNTIME_TERMS = ${JSON.stringify(OVERRIDES, null, 0)}
    const RUNTIME_OPENCC = (() => {
${runtimeOpenCC.split('\n').map(line => `      ${line}`).join('\n')}
      return __DSH_ZH_TW_OPENCC__.convert
    })()

    /** Convert Host-localized text that Client dictionaries never see. */
    const fallbackTranslate = text => {
      if (typeof text !== 'string') return text
      let output = text
      for (const [from, to] of FALLBACK_PHRASES) {
        if (output.includes(from)) output = output.split(from).join(to)
      }
      if (!/[\u4e00-\u9fff]/.test(output)) return output
      let converted = ''
      for (const char of output) converted += FALLBACK_CHARS[char] ?? char
      return converted
    }

    /** Apply the Taiwan terminology pass after RUNTIME_OPENCC converted a string. */
    const applyRuntimeTerms = text => {
      for (const [from, to] of RUNTIME_TERMS) {
        if (!text.includes(from)) continue
        if (!to.includes(from)) {
          text = text.split(from).join(to)
          continue
        }
        // 工作流→工作流程 and 程序→處理程序 contain their own source. Never
        // replace inside an occurrence that already uses the target spelling.
        let output = ''
        let index = 0
        while (index < text.length) {
          if (text.startsWith(to, index)) {
            output += to
            index += to.length
          } else if (text.startsWith(from, index)) {
            output += to
            index += from.length
          } else {
            output += text[index]
            index += 1
          }
        }
        text = output
      }
      return text
    }

    /** Convert a value from a zh fallback using the same pipeline as convert.mjs. */
    const convertPluginText = text => {
      if (typeof text !== 'string' || !/[一-鿿]/.test(text)) return text
      return applyRuntimeTerms(RUNTIME_OPENCC(text))
    }

    const convertedFallbackCache = new Map()
    const convertMissingTranslation = (namespace, key, source) => {
      const cacheKey = namespace + '|' + key
      const hit = convertedFallbackCache.get(cacheKey)
      if (hit !== undefined && hit.source === source) return hit.value
      const value = convertPluginText(source)
      convertedFallbackCache.set(cacheKey, { source, value })
      if (convertedFallbackCache.size > 2048) convertedFallbackCache.delete(convertedFallbackCache.keys().next().value)
      return value
    }
    return {
      inject: ['locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.addLanguage({ id: LOCALE_ID, label: '繁體中文', fallback: 'zh' }),
          'zh-tw-locale: language',
        )
        for (const [namespace, dict] of Object.entries(DICTIONARIES)) {
          ctx.effect(
            () => ctx.locale.register(namespace, LOCALE_ID, dict),
            \`zh-tw-locale: \${namespace}\`,
          )
        }
        // Plugins that register only their own zh / en (and sometimes ru)
        // dictionaries fall back to Simplified Chinese when zh-TW is active.
        // Wrap the lookup used by translate(): when an explicit zh-TW value is
        // absent, convert the zh fallback locally. This pack's own namespaces
        // and any explicit zh-TW translations win, other locales are untouched,
        // and translate() still substitutes the {placeholders} afterwards so
        // user data is never converted.
        ctx.effect(() => {
          const locale = ctx.locale
          const previousLookup = locale.lookup
          if (typeof previousLookup !== 'function') return
          const wrappedLookup = function (namespace, key, chain) {
            const value = previousLookup.call(this, namespace, key, chain)
            if (typeof value !== 'string' || !Array.isArray(chain)) return value
            if (String(chain[0]).toLowerCase() !== LOCALE_ID.toLowerCase()) return value
            if (locale.getSnapshot().active !== LOCALE_ID) return value
            if (Object.prototype.hasOwnProperty.call(DICTIONARIES, namespace)) return value
            if (previousLookup.call(this, namespace, key, [LOCALE_ID]) !== undefined) return value
            return convertMissingTranslation(namespace, key, value)
          }
          locale.lookup = wrappedLookup
          return () => {
            if (locale.lookup === wrappedLookup) locale.lookup = previousLookup
          }
        }, 'zh-tw-locale: plugin dictionary fallback')
        // Package metadata (built-in plugin cards, plugin rows) resolves through
        // resolveText, whose maps carry no zh-TW entry. Translate the resolved
        // Simplified string while this locale is active, and restore on unload.
        ctx.effect(() => {
          const locale = ctx.locale
          const previous = locale.resolveText
          locale.resolveText = text => {
            const resolved = previous.call(locale, text)
            if (typeof text === 'string') return resolved
            if (locale.getSnapshot().active !== LOCALE_ID) return resolved
            const exact = HOST_TEXT[resolved]
            return exact ?? fallbackTranslate(resolved)
          }
          return () => { locale.resolveText = previous }
        }, 'zh-tw-locale: package text')

        // The derived \`custom\` permission preset reaches the Client with a
        // hardcoded English name and description from the Host. Rewrite that one
        // option in the catalog response, and restore the method on unload.
        ctx.inject(['remote:permissionPresets'], child => {
          const service = child.get('remote:permissionPresets')
          if (typeof service?.catalog !== 'function') return
          child.effect(() => {
            // The Client Remote namespace installs its methods as configurable
            // getters that return a fresh callable on each read (RemoteNamespaceService
            // in dsh-api-gateway), so assigning over the method does nothing.
            // Redefine the accessor and restore the original descriptor on unload.
            const descriptor = Object.getOwnPropertyDescriptor(service, 'catalog')
            if (descriptor === undefined) return () => {}
            const read = descriptor.get === undefined
              ? () => descriptor.value
              : () => descriptor.get.call(service)
            const translateResult = result => {
              if (ctx.locale.getSnapshot().active !== LOCALE_ID) return result
              const options = result?.value?.options
              if (result?.ok !== true || !Array.isArray(options)) return result
              let changed = false
              const translated = options.map(option => {
                if (option?.value !== 'custom' || option?.name !== 'Custom') return option
                changed = true
                return { ...option, name: '自訂', description: '目前的沙箱與核准設定不符合任何預設。' }
              })
              return changed ? { ...result, value: { ...result.value, options: translated } } : result
            }
            if (descriptor.get !== undefined) {
              Object.defineProperty(service, 'catalog', {
                configurable: true,
                enumerable: descriptor.enumerable,
                get() {
                  const original = read()
                  return function (...args) {
                    return Promise.resolve(original.apply(service, args)).then(translateResult)
                  }
                },
              })
            } else {
              Object.defineProperty(service, 'catalog', {
                configurable: descriptor.configurable,
                enumerable: descriptor.enumerable,
                writable: descriptor.writable,
                value: function (...args) {
                  return Promise.resolve(descriptor.value.apply(this, args)).then(translateResult)
                },
              })
            }
            return () => { Object.defineProperty(service, 'catalog', descriptor) }
          }, 'zh-tw-locale: permission preset text')
        })

        // The native composer context menu is built by the desktop shell from
        // Electron menu roles, whose labels are English on macOS. Take over the
        // editable fields with a translated menu while this locale is active.
        ctx.effect(() => installComposerContextMenu(ctx, LOCALE_ID), 'zh-tw-locale: composer context menu')

        // Windows Desktop only: bundle the sidebar layout customization with
        // this pack. Wait for the UI slots and workspace service so the locale
        // pack still works in surfaces that do not expose those services.
        ctx.inject(['slots', 'uiWorkspace'], child => {
          if (typeof require !== 'function') return
          let React
          let ReactDOM
          try {
            React = require('react')
            ReactDOM = require('react-dom')
          } catch (error) {
            console.warn('zh-tw-locale: Windows sidebar customization could not load React:', error)
            return
          }
          installSidebarDock(child, React, ReactDOM)
        })
      },
    }
  },
})
`
write('client.js', clientSource)

const openccLicense = fs.readFileSync(path.join(here, 'node_modules/opencc-js/LICENSE'), 'utf8').trimEnd()
const openccNotices = fs.readFileSync(path.join(here, 'node_modules/opencc-js/THIRD_PARTY_LICENSES.md'), 'utf8').trimEnd()
write('THIRD_PARTY_NOTICES.md', [
  '# Third-party notices',
  '',
  'The generated client.js embeds opencc-js 1.4.2 for the runtime Simplified-to-Traditional conversion used when a plugin has no zh-TW dictionary.',
  '',
  '## opencc-js',
  '',
  openccLicense,
  '',
  openccNotices,
  '',
  '## DeepSeek whale artwork',
  '',
  'The optional Windows Desktop sidebar customization in the generated client.js embeds the DeepSeek whale path taken from the FishLogo component of @deepseek-ai/dsh-client-ui-primitives 0.4.0-rc.2 (MIT, Copyright (c) 2026 DeepSeek). DeepSeek and its marks belong to their respective owner. No Claude, Anthropic, OpenAI, or Codex artwork is bundled.',
  '',
].join('\n'))

write('locale/en.json', `${JSON.stringify({
  meta: {
    title: 'Traditional Chinese interface',
    description: 'Adds 繁體中文（台灣） as an interface language. Pick it in Settings → General → Language; every screen, panel, and dialog switches immediately, with untranslated text falling back to Simplified Chinese. While zh-TW is active on Windows Desktop it also customizes the sidebar: New chat beside the account, the DeepSeek whale brand mark, a functional collapsed rail with the DeepSeek whale, and a right-side workspace picker.',
  },
}, null, 2)}\n`)

write('locale/zh.json', `${JSON.stringify({
  meta: {
    title: '繁体中文界面',
    description: '把繁體中文（台灣）加入界面语言。在「设置 → 通用 → 语言」中选择后，所有界面、面板和对话框立即切换；未翻译的文字回退到简体中文。在 Windows 桌面版且 zh-TW 启用时还包含侧栏版面定制：新对话移到账号旁、DeepSeek 鲸鱼品牌图标、带 DeepSeek 鲸鱼的可操作收合侧栏，以及右侧工作区选择菜单。',
  },
}, null, 2)}\n`)

write('locale/zh-TW.json', `${JSON.stringify({
  meta: {
    title: '繁體中文介面',
    description: '把繁體中文（台灣）加入介面語言。在「設定 → 一般 → 語言」中選擇後，所有畫面、面板與對話框立即切換；尚未翻譯的文字會回退到簡體中文，再回退到英文。Windows 桌面版且 zh-TW 啟用時另含側欄版面客製：新對話移到帳號旁、DeepSeek 鯨魚品牌圖示、可操作的鯨魚收合側欄，以及右側工作區選單。',
  },
}, null, 2)}\n`)

write('icon.svg', `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="7.5" y="7.5" width="21" height="21" rx="5" fill="url(#zh-tw-locale-card)" fill-opacity="0.92" />
  <path d="M18 10.6V13.1" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" />
  <path d="M12.4 15.3H23.6" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" />
  <path d="M16.9 16.6C15.8 19.6 14.3 22 12.2 23.9" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" />
  <path d="M18.4 16.9C19.6 20 21.2 22.3 23.4 24.2" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" />
  <defs>
    <linearGradient id="zh-tw-locale-card" x1="10" y1="8" x2="27" y2="28" gradientUnits="userSpaceOnUse">
      <stop stop-color="#67C7FE" />
      <stop offset="1" stop-color="#3F77D8" />
    </linearGradient>
  </defs>
</svg>
`)

console.log('package:', packageDir)
console.log('version:', version, revision === 0 ? '' : `(harness ${harness.version} + revision ${revision})`)
console.log('namespaces:', Object.keys(dictionaries).length, 'entries:', entries, 'skipped (identical):', skipped)
console.log('package text:', Object.keys(hostText).length, 'translated strings')
console.log('fallback table: phrases', fallback.phrases.length, '| chars', Object.keys(fallback.chars).length)
console.log('runtime OpenCC bytes:', runtimeOpenCC.length)
console.log('client.js bytes:', fs.statSync(path.join(packageDir, 'client.js')).size)
