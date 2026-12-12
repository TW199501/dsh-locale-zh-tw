/**
 * Traditional Chinese replacement for the native composer context menu.
 *
 * Electron builds that menu in the desktop main process from menu roles, and on
 * macOS those role labels are always English. The page can suppress that menu by
 * cancelling `contextmenu`, so this installs a small menu with the same six
 * actions using the theme's overlay surface. Only editable fields are taken over,
 * only while zh-TW is active, and the handler is removed when the plugin unloads.
 *
 * Keep this file plain script: it is inlined into client.js, so avoid template
 * literals and any interpolation syntax.
 */
function installComposerContextMenu(ctx, localeId) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {}

  var NON_TEXT_INPUTS = ['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'password', 'radio', 'range', 'reset', 'submit']
  var MENU_LABEL = {
    undo: '復原',
    redo: '重做',
    cut: '剪下',
    copy: '複製',
    paste: '貼上',
    selectAll: '全選',
  }

  var menu = null
  var menuEditable = null
  var clipboardItems = null

  function active() {
    return ctx.locale.getSnapshot().active === localeId
  }

  function editableFrom(target) {
    if (!(target instanceof Element)) return null
    var field = target.closest('textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], input')
    if (field === null) return null
    if (field.tagName === 'INPUT') {
      var type = (field.getAttribute('type') || 'text').toLowerCase()
      if (NON_TEXT_INPUTS.indexOf(type) !== -1) return null
    }
    if (field.disabled === true || field.readOnly === true) return null
    return field
  }

  function isTextControl(field) {
    return field.tagName === 'INPUT' || field.tagName === 'TEXTAREA'
  }

  function hasContent(field) {
    if (isTextControl(field)) return field.value.length > 0
    return (field.textContent || '').length > 0
  }

  function hasSelection(field) {
    if (isTextControl(field)) {
      return typeof field.selectionStart === 'number' && field.selectionStart !== field.selectionEnd
    }
    var selection = window.getSelection()
    if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return false
    var anchor = selection.anchorNode
    return anchor !== null && field.contains(anchor)
  }

  function runCommand(field, action) {
    if (action === 'paste') {
      pasteInto(field)
      return
    }
    if (action === 'selectAll') {
      if (isTextControl(field)) field.select()
      else document.execCommand('selectAll')
      return
    }
    try {
      document.execCommand(action)
    } catch (error) {
      // A refused command leaves the field untouched; the menu is still usable.
    }
  }

  function clipboardTransfer(html, text, files) {
    var transfer = new DataTransfer()
    for (var index = 0; index < files.length; index += 1) transfer.items.add(files[index])
    if (html !== null) transfer.setData('text/html', html)
    if (text !== null) transfer.setData('text/plain', text)
    return transfer
  }

  function readClipboardItems() {
    if (navigator.clipboard === undefined) return Promise.resolve([])
    if (typeof navigator.clipboard.read === 'function') return navigator.clipboard.read()
    return Promise.resolve([])
  }

  function pasteInto(field) {
    var read = clipboardItems === null
      ? readClipboardItems().catch(function () { return [] })
      : Promise.resolve(clipboardItems)
    read.then(function (items) {
      var html = null
      var text = null
      var files = []
      var pending = []
      for (var index = 0; index < items.length; index += 1) {
        var item = items[index]
        for (var typeIndex = 0; typeIndex < item.types.length; typeIndex += 1) {
          pending.push({ type: item.types[typeIndex], blob: item.getType(item.types[typeIndex]) })
        }
      }
      return Promise.all(pending.map(function (entry) {
        return entry.blob.then(function (blob) {
          if (entry.type === 'text/html' && html === null) return blob.text().then(function (value) { html = value })
          if (entry.type === 'text/plain' && text === null) return blob.text().then(function (value) { text = value })
          if (entry.type.indexOf('image/') === 0 || entry.type === 'application/pdf') {
            files.push(new File([blob], 'pasted', { type: entry.type }))
          }
          return undefined
        })
      })).then(function () {
        if (html === null && text === null && files.length === 0) {
          if (navigator.clipboard !== undefined && typeof navigator.clipboard.readText === 'function') {
            navigator.clipboard.readText().then(function (value) {
              if (value !== '') document.execCommand('insertText', false, value)
            }).catch(function () {})
          }
          return
        }
        try {
          var event = new ClipboardEvent('paste', {
            clipboardData: clipboardTransfer(html, text, files),
            bubbles: true,
            cancelable: true,
          })
          field.dispatchEvent(event)
          if (event.defaultPrevented) return
        } catch (error) {
          // A browser that refuses a synthetic paste falls through to insertion.
        }
        if (html !== null) {
          document.execCommand('insertHTML', false, html)
          return
        }
        if (text !== null) document.execCommand('insertText', false, text)
      })
    })
  }

  function row(label, options) {
    var element = document.createElement('button')
    element.type = 'button'
    element.textContent = label
    element.setAttribute('role', 'menuitem')
    element.setAttribute('data-action', options.action)
    element.style.display = 'block'
    element.style.width = '100%'
    element.style.margin = '0'
    element.style.padding = '6px 10px'
    element.style.border = '0'
    element.style.borderRadius = '5px'
    element.style.background = 'transparent'
    element.style.color = options.disabled ? 'var(--dsw-alias-label-secondary, GrayText)' : 'inherit'
    element.style.font = 'inherit'
    element.style.textAlign = 'start'
    element.style.cursor = 'default'
    element.style.whiteSpace = 'nowrap'
    element.disabled = options.disabled === true
    element.addEventListener('mousedown', function (event) { event.preventDefault() })
    if (!element.disabled) {
      element.addEventListener('mouseenter', function () {
        element.style.background = 'var(--dsw-alias-bg-layer-2, color-mix(in srgb, currentColor 12%, transparent))'
      })
      element.addEventListener('mouseleave', function () { element.style.background = 'transparent' })
    }
    element.addEventListener('click', function () {
      var field = menuEditable
      closeMenu()
      if (field !== null) runCommand(field, options.action)
    })
    return element
  }

  function separator() {
    var element = document.createElement('div')
    element.style.height = '1px'
    element.style.margin = '4px 6px'
    element.style.background = 'var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 16%, transparent))'
    return element
  }

  function closeMenu() {
    if (menu !== null) {
      menu.remove()
      menu = null
    }
    menuEditable = null
    clipboardItems = null
    document.removeEventListener('mousedown', onOutsidePointer, true)
    document.removeEventListener('keydown', onMenuKey, true)
    document.removeEventListener('scroll', onScroll, true)
    document.removeEventListener('contextmenu', onSecondContextMenu, true)
    window.removeEventListener('resize', closeMenu)
    window.removeEventListener('blur', closeMenu)
  }

  function onOutsidePointer(event) {
    if (menu !== null && event.target instanceof Node && menu.contains(event.target)) return
    closeMenu()
  }

  function onMenuKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu()
    }
  }

  function onScroll() {
    closeMenu()
  }

  function onSecondContextMenu(event) {
    if (menu !== null && event.target instanceof Node && menu.contains(event.target)) return
    closeMenu()
  }

  function openMenu(field, x, y) {
    closeMenu()
    menuEditable = field
    var selection = hasSelection(field)
    var content = hasContent(field)
    var element = document.createElement('div')
    element.setAttribute('role', 'menu')
    element.setAttribute('aria-label', '編輯選單')
    var style = {
      position: 'fixed',
      top: '0px',
      left: '0px',
      zIndex: '2147483000',
      minWidth: '176px',
      padding: '4px',
      borderRadius: '8px',
      border: '1px solid var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 20%, transparent))',
      background: 'var(--dsw-alias-bg-overlay, Canvas)',
      color: 'var(--dsw-alias-label-primary, CanvasText)',
      boxShadow: '0 8px 24px color-mix(in srgb, #000 18%, transparent)',
      font: '13px/1.45 system-ui, -apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
      userSelect: 'none',
      WebkitUserSelect: 'none',
    }
    for (var name in style) element.style[name] = style[name]
    element.appendChild(row(MENU_LABEL.undo, { action: 'undo', disabled: false }))
    element.appendChild(row(MENU_LABEL.redo, { action: 'redo', disabled: false }))
    element.appendChild(separator())
    element.appendChild(row(MENU_LABEL.cut, { action: 'cut', disabled: !selection }))
    element.appendChild(row(MENU_LABEL.copy, { action: 'copy', disabled: !selection }))
    element.appendChild(row(MENU_LABEL.paste, { action: 'paste', disabled: false }))
    element.appendChild(separator())
    element.appendChild(row(MENU_LABEL.selectAll, { action: 'selectAll', disabled: !content }))
    document.body.appendChild(element)
    menu = element
    var rect = element.getBoundingClientRect()
    var limitX = window.innerWidth - rect.width - 8
    var limitY = window.innerHeight - rect.height - 8
    element.style.left = Math.max(8, Math.min(x, limitX)) + 'px'
    element.style.top = Math.max(8, Math.min(y, limitY)) + 'px'
    document.addEventListener('mousedown', onOutsidePointer, true)
    document.addEventListener('keydown', onMenuKey, true)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('contextmenu', onSecondContextMenu, true)
    window.addEventListener('resize', closeMenu)
    window.addEventListener('blur', closeMenu)
    readClipboardItems().then(function (items) {
      clipboardItems = items
      if (menu === null) return
      if (items.length === 0) {
        var pasteRow = menu.querySelector('[data-action="paste"]')
        if (pasteRow !== null) {
          pasteRow.disabled = true
          pasteRow.style.color = 'var(--dsw-alias-label-secondary, GrayText)'
        }
      }
    }).catch(function () { clipboardItems = null })
  }

  function onContextMenu(event) {
    if (event.defaultPrevented || !active()) return
    var field = editableFrom(event.target)
    if (field === null) return
    event.preventDefault()
    try {
      field.focus({ preventScroll: true })
    } catch (error) {
      field.focus()
    }
    openMenu(field, event.clientX, event.clientY)
  }

  document.addEventListener('contextmenu', onContextMenu, true)
  return function dispose() {
    document.removeEventListener('contextmenu', onContextMenu, true)
    closeMenu()
  }
}
