/**
 * Exercise the shipped client.js sidebar customization, not just the source
 * part. The generated module is loaded with stubbed slots/uiWorkspace/locale/React
 * services so CI covers the actual mount path, locale gating, workspace menu
 * interactions, keyboard navigation and cleanup.
 */
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname
const source = fs.readFileSync(path.join(here, 'parts/sidebar-dock.js'), 'utf8')
const clientSource = fs.readFileSync(path.resolve(here, '../client.js'), 'utf8')
const failures = []
const fail = message => { failures.push(message) }

if (!clientSource.includes('function installSidebarDock(ctx, React, ReactDOM)')) {
  fail('client.js does not contain the generated sidebar installer')
}
if (!clientSource.includes(source.trimEnd())) {
  fail('client.js is stale: parts/sidebar-dock.js is not embedded verbatim')
}
if (!clientSource.includes('console.warn(\'zh-tw-locale: Windows sidebar customization could not load React:\', error)')) {
  fail('client.js does not warn when the lazy React imports fail')
}
if (clientSource.includes('CLAUDE_LOGO_PATH') || clientSource.includes('CODEX_LOGO_PATH')
  || clientSource.includes('#D97757') || clientSource.includes('#5061F7')) {
  fail('client.js unexpectedly contains Claude or Codex artwork')
}
if (clientSource.includes('div:has(> [data-slot="sidebar.session.action"])')) {
  fail('client.js still hides the whole New-session row instead of only the shipped button')
}
if (!clientSource.includes("id: 'hide-shipped-new-session'")) {
  fail('client.js does not register the HOC layer that hides only the shipped New-session button')
}

class FakeElement {
  constructor(tagName, document) {
    this.tagName = tagName.toUpperCase()
    this.ownerDocument = document
    this.attrs = new Map()
    this.children = []
    this.parentElement = null
    this.isConnected = false
  }

  setAttribute(name, value) { this.attrs.set(name, String(value)) }
  appendChild(child) {
    child.parentElement = this
    child.isConnected = true
    this.children.push(child)
    return child
  }

  remove() {
    if (this.parentElement !== null) {
      this.parentElement.children = this.parentElement.children.filter(child => child !== this)
      this.parentElement = null
    }
    this.isConnected = false
  }
}

function createDocument({ titlebar = true } = {}) {
  const document = {
    activeElement: null,
    documentElement: {
      hasAttribute: name => titlebar && name === 'data-windows-titlebar',
    },
    listeners: new Map(),
    addEventListener(name, listener) {
      const current = document.listeners.get(name) ?? []
      current.push(listener)
      document.listeners.set(name, current)
    },
    removeEventListener(name, listener) {
      document.listeners.set(name, (document.listeners.get(name) ?? []).filter(item => item !== listener))
    },
    createElement: tagName => new FakeElement(tagName, document),
  }
  document.body = new FakeElement('body', document)
  const root = new FakeElement('div', document)
  const header = new FakeElement('div', document)
  root.appendChild(header)
  document.querySelector = selector => selector === '[data-sidebar-workspace-header]' ? header : null
  return { document, root, header }
}

function createReactHarness(document) {
  const Fragment = Symbol('Fragment')
  let current = null

  const propsChanged = (previous, next) => {
    if (previous === undefined || next === undefined) return true
    if (previous.length !== next.length) return true
    return previous.some((value, index) => !Object.is(value, next[index]))
  }

  const useHook = create => {
    const index = current.cursor++
    if (index >= current.state.hooks.length) current.state.hooks.push(create())
    return current.state.hooks[index]
  }

  const React = {
    Fragment,
    createElement(type, props, ...children) {
      const flatChildren = children.flat()
      const element = { type, props: props ?? {}, children: flatChildren }
      if (type === 'button' || type === 'div' || type === 'span') {
        element.getBoundingClientRect = () => ({ top: 300, left: 10, right: 46, bottom: 336, width: 36, height: 36 })
        element.contains = node => node === element || inlineChildren(element).some(child => child.contains?.(node))
        element.querySelectorAll = selector => {
          const found = []
          const visit = node => {
            for (const child of inlineChildren(node)) {
              if (selector === '[role="menuitem"]' && child.props?.role === 'menuitem') found.push(child)
              if (selector === 'button' && child.type === 'button') found.push(child)
              visit(child)
            }
          }
          visit(element)
          return found
        }
        element.querySelector = selector => element.querySelectorAll(selector)[0] ?? null
        element.focus = (...args) => {
          element.focusArgs = args
          document.activeElement = element
        }
      }
      if (props?.ref !== undefined && props.ref !== null && typeof props.ref === 'object') {
        props.ref.current = element
      }
      return element
    },
    useState(initial) {
      const state = current.state
      const hook = useHook(() => ({
        kind: 'state',
        value: typeof initial === 'function' ? initial() : initial,
      }))
      const setValue = next => {
        const value = typeof next === 'function' ? next(hook.value) : next
        if (Object.is(value, hook.value)) return
        hook.value = value
        state.dirty = true
        if (!state.rendering) state.instance.rerender()
      }
      return [hook.value, setValue]
    },
    useRef(initial) {
      return useHook(() => ({ current: initial }))
    },
    useCallback(callback, deps) {
      const hook = useHook(() => ({ callback, deps }))
      if (!Object.is(hook.callback, callback) && (deps === undefined || propsChanged(hook.deps, deps))) {
        hook.callback = callback
        hook.deps = deps
      }
      return hook.callback
    },
    useEffect(effect, deps) {
      const hook = useHook(() => ({ kind: 'effect', effect, deps, cleanup: undefined, pending: true }))
      if (propsChanged(hook.deps, deps)) hook.pending = true
      hook.effect = effect
      hook.deps = deps
    },
  }

  const inlineChildren = element => (element.children ?? []).filter(child => child !== null && child !== undefined)

  function mount(Component, props) {
    const state = {
      hooks: [],
      rendering: false,
      dirty: false,
      tree: null,
      props,
      unmounted: false,
    }
    const instance = {
      get tree() { return state.tree },
      rerender() {
        if (state.unmounted) return
        renderOnce()
      },
      unmount() {
        if (state.unmounted) return
        state.unmounted = true
        for (const hook of state.hooks) {
          if (hook.kind === 'effect' && typeof hook.cleanup === 'function') hook.cleanup()
        }
      },
    }
    state.instance = instance

    function renderOnce() {
      let loops = 0
      do {
        state.rendering = true
        state.dirty = false
        current = { state, cursor: 0 }
        state.tree = Component(state.props)
        for (const hook of state.hooks) {
          if (hook.kind !== 'effect' || !hook.pending) continue
          hook.pending = false
          if (typeof hook.cleanup === 'function') hook.cleanup()
          const cleanup = hook.effect()
          hook.cleanup = typeof cleanup === 'function' ? cleanup : undefined
        }
        loops += 1
      } while (state.dirty && loops < 20)
      state.rendering = false
      return state.tree
    }

    state.tree = renderOnce()
    return instance
  }

  return { React, mount }
}

function createWindow(document) {
  const listeners = new Map()
  return {
    innerWidth: 1200,
    innerHeight: 800,
    document,
    addEventListener(name, listener) {
      const current = listeners.get(name) ?? []
      current.push(listener)
      listeners.set(name, current)
    },
    removeEventListener(name, listener) {
      listeners.set(name, (listeners.get(name) ?? []).filter(item => item !== listener))
    },
  }
}

function loadClient({ titlebar = true, active = 'zh-TW', requireImpl } = {}) {
  const dom = createDocument({ titlebar })
  const window = createWindow(dom.document)
  const harness = createReactHarness(dom.document)
  const React = harness.React
  React.mount = harness.mount
  const ReactDOM = {
    createPortal: (node, host) => ({ type: 'portal', node, host }),
  }
  const loadRequire = requireImpl ?? (name => {
    if (name === 'react') return React
    if (name === 'react-dom') return ReactDOM
    throw new Error(`unexpected require ${name}`)
  })
  let module = null
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const originalMutationObserver = globalThis.MutationObserver
  const observers = []
  globalThis.window = window
  globalThis.document = dom.document
  globalThis.MutationObserver = class {
    constructor(callback) { this.callback = callback; this.active = true; observers.push(this) }
    observe() {}
    disconnect() { this.active = false }
    trigger() { if (this.active) this.callback([]) }
  }
  window.__ModuleLoader__ = {
    load({ id, factory }) {
      if (module !== null) throw new Error('module loaded twice')
      module = { id, ...factory(loadRequire) }
    },
  }
  // eslint-disable-next-line no-eval
  Function(clientSource)()
  if (!module.inject?.includes('locale')) fail('generated module lost locale injection')

  const localeListeners = new Set()
  const registrations = []
  const activeEffects = []
  const uiWorkspaceCalls = []
  const state = { active, requireImpl }

  const locale = {
    active,
    addLanguage() { return () => {} },
    register() { return () => {} },
    subscribe(listener) {
      localeListeners.add(listener)
      return () => { localeListeners.delete(listener) }
    },
    getSnapshot() { return { active: state.active, revision: 0 } },
    lookup() { return undefined },
    resolveText(text) { return typeof text === 'string' ? text : text?.zh ?? text?.en },
    bind() { return key => key },
    setActive(next) {
      state.active = next
      for (const listener of [...localeListeners]) listener()
    },
  }

  const slots = {
    inject(name, callback) {
      const dispose = callback()
      return () => { if (typeof dispose === 'function') dispose() }
    },
    register(options, component) {
      const registration = { options, component }
      registrations.push(registration)
      return () => {
        const index = registrations.indexOf(registration)
        if (index !== -1) registrations.splice(index, 1)
        const componentIndex = activeEffects.indexOf(registration)
        if (componentIndex !== -1) activeEffects.splice(componentIndex, 1)
      }
    },
  }

  const ctx = {
    locale,
    slots,
    effect(fn) {
      const dispose = fn()
      const entry = { dispose }
      activeEffects.push(entry)
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    inject(deps, callback) {
      if (!deps.includes('remote:permissionPresets') && deps.includes('slots') && deps.includes('uiWorkspace')) {
        callback(ctx)
      }
    },
    get(name) {
      return name === 'uiWorkspace'
        ? { startSession: (...args) => { uiWorkspaceCalls.push(args) } }
        : undefined
    },
  }
  module.apply(ctx)
  return {
    dom,
    window,
    React,
    registrations,
    uiWorkspaceCalls,
    locale,
    observers,
    restore() {
      for (const entry of [...activeEffects].reverse()) {
        if (typeof entry.dispose === 'function') entry.dispose()
      }
      globalThis.window = originalWindow
      globalThis.document = originalDocument
      globalThis.MutationObserver = originalMutationObserver
    },
  }
}

const byName = (registrations, name) => registrations.find(entry => entry.options.name === name)
const treeText = node => {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  return (node.children ?? []).map(treeText).join('')
}

// --- zh-TW active on Windows: mount, locale switching and cleanup ------------
const main = loadClient({ active: 'zh-TW' })
try {
  const names = () => main.registrations.map(entry => entry.options.name)
  for (const name of ['sidebar.session.action', 'sidebar.brand.mark', 'sidebar.brand.name', 'sidebar.footer.action']) {
    if (!byName(main.registrations, name)) fail(`shipped client did not register ${name} while zh-TW is active`)
  }
  const hide = byName(main.registrations, 'sidebar.session.action')
  const mark = byName(main.registrations, 'sidebar.brand.mark')
  const brandName = byName(main.registrations, 'sidebar.brand.name')
  const footer = byName(main.registrations, 'sidebar.footer.action')
  if (hide && (hide.options.id !== 'hide-shipped-new-session' || hide.component() !== null)) {
    fail('sidebar.session.action must only replace the shipped inner button')
  }
  if (hide && (hide.options.priority !== Number.MAX_SAFE_INTEGER
    || hide.options.order !== Number.MAX_SAFE_INTEGER)) {
    fail('New-session replacement must sort inside every other HOC layer (priority then order)')
  }
  if (mark && mark.options.priority !== -2) fail('brand mark priority should shadow the standalone copy at -2')
  if (brandName && brandName.options.priority !== -2) fail('brand name priority should shadow the standalone copy at -2')
  if (footer && footer.options.priority !== -1) fail('footer action should shadow a standalone copy at -1')
  if (footer?.options.locale !== 'zh-tw-sidebar-dock') fail('footer action locale namespace is wrong')

  const injected = footer?.options.inject?.()
  if (typeof injected?.startSession !== 'function') fail('footer did not inject startSession')
  else {
    injected.startSession('workspace-a', { clearPreviousDraft: false })
    if (main.uiWorkspaceCalls[0]?.[0] !== 'workspace-a'
      || main.uiWorkspaceCalls[0]?.[1]?.clearPreviousDraft !== false) {
      fail('workspace picker startSession did not forward workspace and options')
    }
  }

  // Render the footer action and its New chat button through the hooks stub.
  // Contract source: DSH 0.4.0-rc.2 ui-renderer standardProps() supplies the
  // slot's standard hooks (useRemoteAccess, useWorkspaces) to every entry; only
  // startSession is expected from this registration's business inject().
  let footerInstance
  if (footer) {
    const standardFooterProps = {
      wide: false,
      useRemoteAccess: () => true,
      useWorkspaces: () => {},
      t: key => key,
    }
    if (Object.keys(injected ?? {}).some(key => key in standardFooterProps)) {
      fail('business injection overlaps standard footer props')
    }
    footerInstance = main.React.mount(footer.component, { ...standardFooterProps, ...injected })
    const style = footerInstance.tree.children[0]
    const newChatElement = footerInstance.tree.children[1]
    const selectorElement = footerInstance.tree.children[2]
    if (style?.type !== 'style') fail('footer action did not render its local style')
    if (typeof newChatElement?.type !== 'function' || typeof selectorElement?.type !== 'function') {
      fail('footer action did not render New chat and the workspace selector')
    } else {
      const blocked = newChatElement.type({ wide: false, useRemoteAccess: () => false, startSession: () => {}, t: key => key })
      if (blocked !== null) fail('New chat should render null when session/create is unavailable')
      const newChat = newChatElement.type({
        wide: false,
        useRemoteAccess: () => true,
        startSession: () => {},
        t: key => key,
      })
      if (newChat?.type !== 'button' || newChat.props?.title !== 'newChat' || newChat.props?.['aria-label'] !== 'newChat') {
        fail('collapsed New chat lost its accessible label or title tooltip')
      }
      if (newChat.children.length !== 2) fail('collapsed New chat should be icon-only')

      // Render the workspace selector and its menu through the hooks stub.
      const workspaceSnapshot = {
        items: [
          { workspaceId: 'ws-a', title: 'Alpha', path: 'D:\\alpha' },
          { workspaceId: 'ws-b', title: '', path: 'D:\\beta' },
        ],
        phase: 'ready',
      }
      const useWorkspaces = selector => selector(workspaceSnapshot)
      const selector = main.React.mount(selectorElement.type, {
        wide: false,
        useWorkspaces,
        t: key => key,
        ...injected,
      })
      const portal = selector.tree
      if (portal?.type !== 'portal') fail('workspace selector did not portal into the workspace rail')
      const originalHost = portal?.host
      if (originalHost === undefined || originalHost.parentElement !== main.dom.root) {
        fail('workspace selector host was not appended to the workspace rail root')
      }
      // Keep observing across a React-like node replacement and reattach.
      if (originalHost !== undefined) {
        originalHost.remove()
        for (const observer of main.observers) observer.trigger()
        const replacement = selector.tree?.host
        if (replacement === undefined || replacement === originalHost || !replacement.isConnected) {
          fail('workspace selector did not reattach after its host node was removed')
        }
      }

      const controlElement = portal?.node
      if (controlElement === undefined) {
        fail('workspace selector did not render its control')
      } else {
        const control = main.React.mount(controlElement.type, controlElement.props)
        const button = control.tree.children.find(child => child?.type === 'button')
        if (button?.props?.title !== 'selectWorkspace' || button?.props?.['aria-label'] !== 'selectWorkspace') {
          fail('workspace trigger lost its accessible label or title tooltip')
        }
        if (button?.props?.['aria-expanded'] !== false) fail('workspace trigger should start collapsed')
        button?.props?.onClick?.()
        let menu = control.tree.children.find(child => child?.props?.role === 'menu')
        if (!menu) fail('workspace menu did not open')
        else {
          let items = menu.querySelectorAll('[role="menuitem"]')
          if (items.length !== 2) fail('workspace menu did not list both workspaces')
          if (treeText(menu.children[0]) !== 'workspaces') fail('workspace menu heading is missing')
          if (!treeText(items[0]).includes('Alpha') || !treeText(items[0]).includes('D:\\alpha')) {
            fail('workspace item did not show title and path')
          }
          if (!treeText(items[1]).includes('beta') || !treeText(items[1]).includes('D:\\beta')) {
            fail('workspace item did not fall back to the folder name')
          }
          if (menu.props.style?.left <= 46) fail('workspace menu was not placed to the right of the rail trigger')
          if (treeText(main.dom.document.activeElement) !== treeText(items[0])) {
            fail('workspace menu did not focus its first item')
          }

          // Arrow keys, Home and End move focus within role=menu.
          const key = (name, target) => {
            let prevented = false
            menu.props.onKeyDown({ key: name, target, preventDefault: () => { prevented = true } })
            return prevented
          }
          if (!key('ArrowDown', items[0]) || main.dom.document.activeElement !== items[1]) {
            fail('ArrowDown did not move to the next workspace item')
          }
          if (main.dom.document.activeElement?.focusArgs?.some(arg => arg?.preventScroll === true)) {
            fail('keyboard navigation must not prevent scrolling the focused workspace into view')
          }
          if (!key('ArrowDown', items[1]) || main.dom.document.activeElement !== items[0]) {
            fail('ArrowDown did not wrap to the first workspace item')
          }
          if (!key('ArrowUp', items[0]) || main.dom.document.activeElement !== items[1]) {
            fail('ArrowUp did not wrap to the last workspace item')
          }
          if (!key('Home', items[1]) || main.dom.document.activeElement !== items[0]) {
            fail('Home did not focus the first workspace item')
          }
          if (!key('End', items[0]) || main.dom.document.activeElement !== items[1]) {
            fail('End did not focus the last workspace item')
          }

          // Loading and empty states.
          workspaceSnapshot.items = []
          workspaceSnapshot.phase = 'loading'
          control.rerender()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          if (!treeText(menu).includes('loadingWorkspaces')) fail('workspace loading state is missing')
          workspaceSnapshot.phase = 'ready'
          control.rerender()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          if (!treeText(menu).includes('noWorkspaces')) fail('workspace empty state is missing')

          // Restore rows and select one by click.
          workspaceSnapshot.items = [
            { workspaceId: 'ws-a', title: 'Alpha', path: 'D:\\alpha' },
            { workspaceId: 'ws-b', title: '', path: 'D:\\beta' },
          ]
          control.rerender()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          items = menu.querySelectorAll('[role="menuitem"]')
          const before = main.uiWorkspaceCalls.length
          items[1].props.onClick()
          if (main.uiWorkspaceCalls.length !== before + 1
            || main.uiWorkspaceCalls.at(-1)?.[0] !== 'ws-b'
            || main.uiWorkspaceCalls.at(-1)?.[1]?.clearPreviousDraft !== false) {
            fail('selecting a workspace did not call startSession with the workspace and options')
          }
          if (control.tree.children.some(child => child?.props?.role === 'menu')) {
            fail('workspace menu did not close after selection')
          }

          // Reopen, then Tab/focus leaving the menu closes it.
          button.props.onClick()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          if (!menu) fail('workspace menu did not reopen')
          else {
            menu.props.onBlur({ relatedTarget: null })
            if (control.tree.children.some(child => child?.props?.role === 'menu')) {
              fail('workspace menu did not close when focus left it')
            }
          }
          if ((main.dom.document.listeners.get('keydown') ?? []).length !== 0
            || (main.dom.document.listeners.get('pointerdown') ?? []).length !== 0) {
            fail('workspace menu did not remove its document listeners after closing')
          }

          // Escape closes the menu and returns focus to the trigger.
          button.props.onClick()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          const onEscape = (main.dom.document.listeners.get('keydown') ?? []).at(-1)
          if (!menu || typeof onEscape !== 'function') {
            fail('workspace menu did not register its Escape handler')
          } else {
            onEscape({ key: 'Escape' })
            if (control.tree.children.some(child => child?.props?.role === 'menu')) {
              fail('Escape did not close the workspace menu')
            }
            if (main.dom.document.activeElement?.props?.title !== 'selectWorkspace') {
              fail('Escape did not return focus to the workspace trigger')
            }
          }
          if ((main.dom.document.listeners.get('keydown') ?? []).length !== 0
            || (main.dom.document.listeners.get('pointerdown') ?? []).length !== 0) {
            fail('workspace menu did not remove its document listeners after Escape')
          }

          // A pointer press outside both the menu and trigger closes it.
          button.props.onClick()
          menu = control.tree.children.find(child => child?.props?.role === 'menu')
          const onOutsidePointer = (main.dom.document.listeners.get('pointerdown') ?? []).at(-1)
          if (!menu || typeof onOutsidePointer !== 'function') {
            fail('workspace menu did not register its outside-pointer handler')
          } else {
            onOutsidePointer({ target: {} })
            if (control.tree.children.some(child => child?.props?.role === 'menu')) {
              fail('outside pointer press did not close the workspace menu')
            }
          }
          if ((main.dom.document.listeners.get('keydown') ?? []).length !== 0
            || (main.dom.document.listeners.get('pointerdown') ?? []).length !== 0) {
            fail('workspace menu did not remove its document listeners after an outside press')
          }
        }
        control.unmount()
      }
      selector.unmount()
    }
    footerInstance.unmount()
  }

  // Switching away from zh-TW removes every slot override and restores the UI.
  const registrationsBefore = main.registrations.length
  main.locale.setActive('en')
  if (main.registrations.length !== 0) {
    fail(`switching to en did not dispose sidebar registrations (${registrationsBefore} -> ${main.registrations.length})`)
  }
  main.locale.setActive('zh-TW')
  if (!byName(main.registrations, 'sidebar.footer.action')) {
    fail('switching back to zh-TW did not remount the sidebar customization')
  }
} finally {
  main.restore()
}

// --- non-Windows and non-zh-TW starts never install the UI --------------------
const otherPlatform = loadClient({ titlebar: false, active: 'zh-TW' })
try {
  if (otherPlatform.registrations.some(entry => entry.options.name.startsWith('sidebar.'))) {
    fail('sidebar customization registered outside Windows Desktop')
  }
} finally {
  otherPlatform.restore()
}

const inactiveLocale = loadClient({ active: 'en' })
try {
  if (inactiveLocale.registrations.some(entry => entry.options.name.startsWith('sidebar.'))) {
    fail('sidebar customization registered while zh-TW was inactive')
  }
  inactiveLocale.locale.setActive('zh-TW')
  if (!byName(inactiveLocale.registrations, 'sidebar.footer.action')) {
    fail('sidebar customization did not mount after switching to zh-TW')
  }
} finally {
  inactiveLocale.restore()
}

// --- missing React modules warn and leave the locale pack usable --------------
const warnings = []
const originalWarn = console.warn
console.warn = (...args) => { warnings.push(args.join(' ')) }
let missingReact
try {
  missingReact = loadClient({
    active: 'zh-TW',
    requireImpl: name => { throw new Error(`missing ${name}`) },
  })
  if (!warnings.some(line => line.includes('sidebar customization could not load React'))) {
    fail('missing React did not produce a warning')
  }
  if (missingReact.registrations.length !== 0) {
    fail('sidebar customization registered slots after the React imports failed')
  }
} finally {
  console.warn = originalWarn
  missingReact?.restore()
}

if (failures.length > 0) {
  console.error(`check-sidebar-dock: ${failures.length} problem(s)`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('check-sidebar-dock: ok (generated client mount, locale gating/dispose, brand override, New chat, workspace menu + keyboard, non-Windows guard, React warning)')
