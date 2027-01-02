/**
 * Windows Desktop sidebar customization bundled with the zh-TW language pack.
 *
 * Keeps the shipped sidebar, workspace browser, settings and account menu but
 * moves New chat beside the account, keeps the DeepSeek whale as the expanded
 * brand mark, keeps a 56px functional rail when collapsed, and adds a
 * right-side workspace picker to that rail.
 *
 * The installer is Windows-titlebar guarded and runs only once slots and
 * uiWorkspace are present. Keep this file plain script: it is inlined into
 * client.js, so avoid template literals and interpolation syntax.
 */
function installSidebarDock(ctx, React, ReactDOM) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  if (!document.documentElement.hasAttribute('data-windows-titlebar')) return
  if (ctx === null || ctx === undefined || ctx.slots === undefined || ctx.locale === undefined) return
  // DSH 0.4.0-rc.2 platform contracts used below:
  // - ui-renderer standardProps() spreads the root standard kit into every
  //   slot entry (scoped-slots.tsx:529-554,591-603), so footer/workspace slots
  //   receive useRemoteAccess and useWorkspaces without business inject().
  // - AppFrame.markCollapsedCaption toggles html[data-windows-sidebar-collapsed]
  //   from the Windows sidebar column ref (ui-layout AppFrame.tsx:67-69,325-327).
  // - HOC layers sort by priority then order (ui-slots SlotCore.register);
  //   HideShippedNewSession uses the maximum for both to stay innermost.
  const h = React.createElement

  const { useCallback, useEffect, useRef, useState } = React;
  const NS = 'zh-tw-sidebar-dock';
  const FISH_LOGO_PATH = 'M22.9168 1.43018C22.6713 1.31018 22.5658 1.53918 22.4223 1.65519C22.3733 1.69269 22.3318 1.74169 22.2903 1.78669C21.9317 2.1697 21.5127 2.42121 20.9657 2.39121C20.1657 2.34621 19.4827 2.59771 18.8787 3.20973C18.7502 2.45521 18.3236 2.0047 17.6746 1.71569C17.3351 1.56568 16.9916 1.41518 16.7536 1.08867C16.5876 0.856163 16.5421 0.597155 16.4591 0.341647C16.4061 0.187643 16.3536 0.0301382 16.1761 0.00363739C15.9836 -0.0263635 15.9081 0.135141 15.8326 0.270145C15.5306 0.822162 15.4136 1.43018 15.4251 2.0462C15.4516 3.43174 16.0366 4.53527 17.1991 5.3203C17.3311 5.4103 17.3651 5.5003 17.3236 5.63181C17.2441 5.90231 17.1501 6.16482 17.0671 6.43533C17.0141 6.60784 16.9351 6.64584 16.7501 6.57033C16.1121 6.30383 15.5611 5.90931 15.074 5.4328C14.2475 4.63328 13.5 3.75075 12.568 3.05973C12.349 2.89822 12.13 2.74822 11.9034 2.60522C10.9524 1.68169 12.028 0.923165 12.277 0.833162C12.5375 0.739159 12.3675 0.41615 11.5259 0.42015C10.6844 0.42365 9.91439 0.705658 8.93286 1.08117C8.78935 1.13767 8.63835 1.17867 8.48384 1.21267C7.59332 1.04367 6.66829 1.00617 5.70226 1.11517C3.88321 1.31768 2.43016 2.1777 1.36213 3.64575C0.0790928 5.4103 -0.222916 7.41536 0.146595 9.50642C0.535106 11.7105 1.66014 13.535 3.38869 14.9616C5.18125 16.4406 7.24581 17.1657 9.60138 17.0266C11.0319 16.9441 12.6245 16.7526 14.421 15.2321C14.874 15.4576 15.3496 15.5476 16.1381 15.6151C16.7456 15.6716 17.3306 15.5851 17.7836 15.4911C18.4931 15.3411 18.4441 14.6841 18.1876 14.5636C16.1081 13.595 16.5646 13.9891 16.1496 13.67C17.2061 12.42 18.8202 10.1979 19.3182 7.17235C19.3672 6.83834 19.4297 6.36783 19.4222 6.09732C19.4182 5.93231 19.4562 5.86831 19.6447 5.84931C20.1657 5.78931 20.6712 5.64681 21.1357 5.3913C22.4833 4.65528 23.0268 3.44624 23.1548 1.9972C23.1738 1.77569 23.1508 1.54668 22.9168 1.43018ZM11.1749 14.4736C9.15936 12.889 8.18184 12.3675 7.77832 12.39C7.40081 12.4125 7.46881 12.8445 7.55182 13.126C7.63882 13.404 7.75182 13.5955 7.91033 13.8396C8.01983 14.0011 8.09533 14.2411 7.80083 14.4216C7.15181 14.8231 6.02327 14.2866 5.97027 14.2601C4.65673 13.4865 3.5587 12.4655 2.78467 11.069C2.03715 9.72493 1.60314 8.28289 1.53164 6.74384C1.51264 6.37233 1.62214 6.24082 1.99215 6.17332C2.47916 6.08332 2.98118 6.06432 3.46769 6.13582C5.52476 6.43633 7.27581 7.35586 8.74385 8.8129C9.58188 9.64243 10.2159 10.634 10.8689 11.6025C11.5634 12.631 12.3105 13.611 13.262 14.4146C13.598 14.6961 13.866 14.9101 14.1225 15.0681C13.349 15.1546 12.058 15.1731 11.1749 14.4746L11.1749 14.4736ZM12.141 8.25988C12.141 8.09488 12.273 7.96338 12.439 7.96338C12.4765 7.96338 12.5105 7.97088 12.541 7.98188C12.5825 7.99688 12.6205 8.01938 12.6505 8.05338C12.7035 8.10588 12.7335 8.18088 12.7335 8.25988C12.7335 8.42489 12.6015 8.55639 12.4355 8.55639C12.2695 8.55639 12.141 8.42489 12.141 8.25988ZM15.1415 9.79893C14.949 9.87793 14.7565 9.94544 14.5715 9.95294C14.2845 9.96794 13.9715 9.85143 13.8015 9.70893C13.5375 9.48742 13.3485 9.36342 13.2695 8.97691C13.2355 8.8119 13.2545 8.55639 13.2845 8.40989C13.3525 8.09438 13.277 7.89187 13.0545 7.70787C12.8735 7.55786 12.643 7.51636 12.39 7.51636C12.2955 7.51636 12.209 7.47486 12.1445 7.44136C12.039 7.38886 11.9519 7.25735 12.035 7.09585C12.0615 7.04335 12.19 6.91584 12.22 6.89334C12.5635 6.69784 12.9595 6.76184 13.326 6.90834C13.6655 7.04735 13.9225 7.30236 14.292 7.66287C14.6695 8.09838 14.7375 8.21838 14.9525 8.54539C15.1225 8.8009 15.277 9.06341 15.3831 9.36392C15.4471 9.55142 15.3641 9.70493 15.1415 9.79893Z';

  const WHALE_MASK = 'url("data:image/svg+xml,'
    + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 23.16 17.04"><path fill="#000" d="' + FISH_LOGO_PATH + '"/></svg>')
    + '")';

  const en = {
    newChat: 'New chat',
    selectWorkspace: 'Choose workspace',
    workspaces: 'Workspaces',
    noWorkspaces: 'No workspaces yet',
    loadingWorkspaces: 'Loading workspaces…',
  };
  const zh = {
    newChat: '新对话',
    selectWorkspace: '选择工作区',
    workspaces: '工作区',
    noWorkspaces: '尚无工作区',
    loadingWorkspaces: '正在加载工作区…',
  };
  const zhTW = {
    newChat: '新對話',
    selectWorkspace: '選擇工作區',
    workspaces: '工作區',
    noWorkspaces: '尚無工作區',
    loadingWorkspaces: '正在載入工作區…',
  };

  const STYLES = [
    '/* Keep the shipped toggle inside the sidebar flow; the collapsed root becomes the rail. */',
    'html[data-windows-titlebar] [data-sidebar-toggle] {',
    '  position: static !important;',
    '  inset: auto !important;',
    '  z-index: auto !important;',
    '}',
    '',
    'html[data-windows-titlebar] {',
    '  --dsh-sidebar-dock-whale: ' + WHALE_MASK + ';',
    '}',
    '',
    '/* Collapsed: turn the shipped expand control into the rail\'s 36px whale button. */',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] [data-sidebar-toggle] {',
    '  width: 36px !important;',
    '  height: 36px !important;',
    '  border-radius: var(--dsw-radius-md) !important;',
    '  color: var(--dsw-alias-label-primary) !important;',
    '  -webkit-app-region: no-drag;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] [data-sidebar-toggle] > svg {',
    '  display: none !important;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] [data-sidebar-toggle]::before {',
    '  content: "";',
    '  display: block;',
    '  flex: none;',
    '  width: 24px;',
    '  height: 17.66px;',
    '  background-color: currentColor;',
    '  -webkit-mask: var(--dsh-sidebar-dock-whale) center / contain no-repeat;',
    '  mask: var(--dsh-sidebar-dock-whale) center / contain no-repeat;',
    '}',
    '',
    '/* Collapsed: the shipped sidebar root becomes the fixed 56px rail. */',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> div > [data-sidebar-toggle]) {',
    '  position: fixed !important;',
    '  top: var(--dsh-windows-titlebar-height) !important;',
    '  bottom: 0 !important;',
    '  left: 0 !important;',
    '  z-index: 30 !important;',
    '  width: 56px !important;',
    '  height: auto !important;',
    '  box-sizing: border-box !important;',
    '  padding: 18px 10px 6px !important;',
    '  background: var(--dsw-specific-sidebar-fill) !important;',
    '  border-right: 0.5px solid var(--dsw-alias-border-l3) !important;',
    '  color: var(--dsw-alias-label-primary);',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> [data-sidebar-toggle]) {',
    '  height: 36px !important;',
    '  margin: 0 0 12px !important;',
    '  padding: 0 !important;',
    '  justify-content: flex-start !important;',
    '  overflow: visible !important;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> div > [data-sidebar-toggle]) nav {',
    '  display: flex !important;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> [data-slot="sidebar.workspaces"]) {',
    '  display: flex !important;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> div > [data-slot="sidebar.settings"]) {',
    '  display: flex !important;',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] div:has(> [data-slot="sidebar.footer.action"]) {',
    '  flex-direction: column;',
    '  align-items: center;',
    '  gap: 2px;',
    '}',
    '',
    '/* Reserve the rail width in the collapsed frame so content never sits behind it. */',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] [data-sidebar-collapsed] > div:has(+ [data-rightbar-col]) {',
    '  margin-left: 56px;',
    '}',
    '',
    '/* The custom brand row is icon-only; remove the empty name wrapper and its flex gap. */',
    'html[data-windows-titlebar] span:has(> [data-slot="sidebar.brand.name"]) {',
    '  display: none !important;',
    '}',
    '.dsh-sidebar-dock-brands {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 10px;',
    '}',
    '.dsh-sidebar-dock-brands > svg { display: block; flex: none; }',
    '',
    '/* Workspace selector injected into the shipped workspace rail with a portal. */',
    '.dsh-sidebar-dock-workspace-host { display: none; }',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] .dsh-sidebar-dock-workspace-host {',
    '  display: flex;',
    '  order: -1;',
    '  justify-content: center;',
    '  width: 100%;',
    '  margin: 0 0 12px;',
    '}',
    '.dsh-sidebar-dock-workspace-button {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  width: 36px;',
    '  height: 36px;',
    '  padding: 0;',
    '  border: none;',
    '  border-radius: var(--dsw-radius-md);',
    '  background: transparent;',
    '  color: var(--dsw-alias-label-primary);',
    '  cursor: pointer;',
    '}',
    '.dsh-sidebar-dock-workspace-button[data-open] { background-color: var(--dsw-alias-interactive-bg-hover); }',
    '.dsh-sidebar-dock-workspace-button:focus-visible, .dsh-sidebar-dock-workspace-item:focus-visible {',
    '  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));',
    '  outline-offset: -2px;',
    '}',
    '.dsh-sidebar-dock-workspace-menu {',
    '  position: fixed;',
    '  z-index: 100;',
    '  display: flex;',
    '  flex-direction: column;',
    '  width: 280px;',
    '  max-width: calc(100vw - 24px);',
    '  box-sizing: border-box;',
    '  overflow: hidden;',
    '  padding: 6px;',
    '  border: 0.5px solid var(--dsw-alias-border-l1);',
    '  border-radius: 12px;',
    '  background: var(--dsw-alias-bg-overlay);',
    '  box-shadow: var(--dsw-elevation-prominent);',
    '  color: var(--dsw-alias-label-primary);',
    '  font-size: 13px;',
    '  line-height: 18px;',
    '  -webkit-app-region: no-drag;',
    '}',
    '.dsh-sidebar-dock-workspace-title { flex: none; padding: 8px 10px 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 500; }',
    '.dsh-sidebar-dock-workspace-list { display: flex; flex-direction: column; gap: 2px; min-height: 0; overflow-y: auto; }',
    '.dsh-sidebar-dock-workspace-item {',
    '  display: flex;',
    '  flex-direction: column;',
    '  align-items: flex-start;',
    '  gap: 1px;',
    '  width: 100%;',
    '  box-sizing: border-box;',
    '  padding: 8px 10px;',
    '  border: none;',
    '  border-radius: 8px;',
    '  background: transparent;',
    '  color: inherit;',
    '  font: inherit;',
    '  text-align: left;',
    '  cursor: pointer;',
    '}',
    '.dsh-sidebar-dock-workspace-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: var(--dsw-alias-label-primary); }',
    '.dsh-sidebar-dock-workspace-path { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }',
    '.dsh-sidebar-dock-workspace-empty { padding: 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
    '',
    '/* The account footer is the positioning context for the moved New chat button. */',
    'html[data-windows-titlebar] div:has(> div > [data-slot="sidebar.settings"]) {',
    '  position: relative;',
    '}',
    '',
    '/* Reserve room beside the account launcher without changing its menu or behaviour. */',
    'html[data-windows-titlebar]:not([data-windows-sidebar-collapsed]) div:has(> [data-slot="settings.launcher"]) {',
    '  box-sizing: border-box;',
    '  padding-right: 116px;',
    '}',
    '',
    '.dsh-sidebar-dock-new-chat { display: none; }',
    '',
    'html[data-windows-titlebar] .dsh-sidebar-dock-new-chat {',
    '  position: absolute;',
    '  right: 10px;',
    '  bottom: 9px;',
    '  z-index: 2;',
    '  display: inline-flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  gap: 6px;',
    '  height: 36px;',
    '  box-sizing: border-box;',
    '  padding: 0 10px;',
    '  border: 0.5px solid var(--dsw-alias-border-l3);',
    '  border-radius: var(--dsw-radius-md);',
    '  background: var(--dsw-alias-button-elevated-fill);',
    '  color: var(--dsw-alias-label-primary);',
    '  font: inherit;',
    '  font-size: 13px;',
    '  font-weight: 500;',
    '  line-height: 20px;',
    '  white-space: nowrap;',
    '  cursor: pointer;',
    '  -webkit-app-region: no-drag;',
    '}',
    '',
    '/* Collapsed rail: New chat is an icon-only 36px control directly above the account. */',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] .dsh-sidebar-dock-new-chat {',
    '  position: static;',
    '  inset: auto;',
    '  z-index: 1;',
    '  order: 2;',
    '  width: 36px;',
    '  height: 36px;',
    '  padding: 0;',
    '  gap: 0;',
    '  border-color: transparent;',
    '  border-radius: var(--dsw-radius-md);',
    '  background: transparent;',
    '  color: var(--dsw-alias-label-primary);',
    '}',
    'html[data-windows-titlebar][data-windows-sidebar-collapsed] .dsh-sidebar-dock-new-chat > svg {',
    '  width: 18px;',
    '  height: 18px;',
    '}',
    '',
    '@media (hover: hover) {',
    '  html[data-windows-titlebar] .dsh-sidebar-dock-new-chat:hover {',
    '    background: var(--dsw-alias-button-floating-hover);',
    '  }',
    '  html[data-windows-titlebar][data-windows-sidebar-collapsed] .dsh-sidebar-dock-new-chat:hover {',
    '    background-color: var(--dsw-alias-interactive-bg-hover);',
    '  }',
    '  html[data-windows-titlebar][data-windows-sidebar-collapsed] .dsh-sidebar-dock-workspace-button:hover {',
    '    background-color: var(--dsw-alias-interactive-bg-hover);',
    '  }',
    '  .dsh-sidebar-dock-workspace-item:hover { background-color: var(--dsw-alias-interactive-bg-hover); }',
    '}',
    '',
    'html[data-windows-titlebar] .dsh-sidebar-dock-new-chat:focus-visible {',
    '  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));',
    '  outline-offset: -2px;',
    '}',
  ].join('\n');

  function NewChatIcon() {
    return h(
      'svg',
      {
        width: 16,
        height: 16,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { flex: 'none', display: 'block' },
      },
      h('path', {
        d: 'M2.25 3.75C2.25 2.92 2.92 2.25 3.75 2.25h8.5c.83 0 1.5.67 1.5 1.5v6c0 .83-.67 1.5-1.5 1.5H7.1L4 13.8c-.55.36-1.28-.04-1.28-.69v-2.38c-.3-.24-.47-.6-.47-.98v-6Z',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M8 5v4M6 7h4',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
      }),
    );
  }

  function DeepSeekMark() {
    return h(
      'svg',
      {
        width: 27,
        height: 20,
        viewBox: '0 0 23.16 17.04',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('path', { d: FISH_LOGO_PATH, fill: 'currentColor' }),
    );
  }

  function WorkspaceRailIcon() {
    return h(
      'svg',
      {
        width: 18,
        height: 18,
        viewBox: '0 0 18 18',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { flex: 'none', display: 'block' },
      },
      h('path', {
        d: 'M2.5 5.5c0-.83.67-1.5 1.5-1.5h3l1.5 1.75h5.5c.83 0 1.5.67 1.5 1.5v5.25c0 .83-.67 1.5-1.5 1.5H4c-.83 0-1.5-.67-1.5-1.5V5.5Z',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinejoin: 'round',
      }),
    );
  }

  /** DeepSeek whale only; no third-party marks or wordmark text in the brand row. */
  function BrandMarks() {
    return h(
      'span',
      { className: 'dsh-sidebar-dock-brands', 'aria-hidden': 'true' },
      h(DeepSeekMark),
    );
  }

  /** Hide the shipped brand wordmark while the Windows Desktop row is active. */
  function BrandName() {
    return null;
  }

  function workspaceLabel(workspace) {
    const title = typeof workspace.title === 'string' ? workspace.title.trim() : '';
    if (title !== '') return title;
    const leaf = workspace.path.split(/[\\/]/).filter(Boolean).pop();
    return leaf || workspace.path;
  }

  function WorkspaceRailControl({ useWorkspaces, startSession, t, wide }) {
    const workspaces = useWorkspaces(state => state.items);
    const phase = useWorkspaces(state => state.phase);
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 12, left: 12 });
    const buttonRef = useRef(null);
    const menuRef = useRef(null);

    const placeMenu = useCallback(() => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (rect === undefined) return;
      const menuWidth = 280;
      const gap = 10;
      const margin = 12;
      const left = Math.max(margin, Math.min(rect.right + gap, window.innerWidth - menuWidth - margin));
      const top = Math.max(margin, Math.min(rect.top - 4, window.innerHeight - 320));
      setPosition({ top, left });
    }, []);

    useEffect(() => {
      if (wide) setOpen(false);
    }, [wide]);

    useEffect(() => {
      if (!open) return undefined;
      placeMenu();
      const onPointerDown = (event) => {
        if (menuRef.current?.contains(event.target)) return;
        if (buttonRef.current?.contains(event.target)) return;
        setOpen(false);
      };
      const onKeyDown = (event) => {
        if (event.key !== 'Escape') return;
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      };
      const onResize = () => { placeMenu(); };
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('keydown', onKeyDown);
      window.addEventListener('resize', onResize);
      const first = menuRef.current?.querySelector('button') ?? menuRef.current;
      first?.focus({ preventScroll: true });
      return () => {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
      };
    }, [open, placeMenu]);

    const choose = (workspaceId) => {
      setOpen(false);
      startSession(workspaceId, { clearPreviousDraft: false });
    };

    return h(
      React.Fragment,
      null,
      h(
        'button',
        {
          ref: buttonRef,
          type: 'button',
          className: 'dsh-sidebar-dock-workspace-button',
          'aria-label': t('selectWorkspace'),
          title: t('selectWorkspace'),
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'data-open': open || undefined,
          onClick: () => {
            if (!open) placeMenu();
            setOpen(value => !value);
          },
        },
        h(WorkspaceRailIcon),
      ),
      open
        ? h(
          'div',
          {
            ref: menuRef,
            tabIndex: -1,
            className: 'dsh-sidebar-dock-workspace-menu',
            role: 'menu',
            'aria-label': t('workspaces'),
            style: {
              top: position.top,
              left: position.left,
              maxHeight: Math.max(140, window.innerHeight - position.top - 12),
            },
            onBlur: (event) => {
              const next = event.relatedTarget;
              if (next !== null && menuRef.current?.contains(next)) return;
              if (next !== null && buttonRef.current?.contains(next)) return;
              setOpen(false);
            },
            onKeyDown: (event) => {
              const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? []);
              if (items.length === 0) return;
              const current = items.indexOf(event.target);
              let next;
              if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length;
              else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1;
              else if (event.key === 'Home') next = 0;
              else if (event.key === 'End') next = items.length - 1;
              else return;
              event.preventDefault();
              items[next]?.focus();
            },
          },
          h('div', { className: 'dsh-sidebar-dock-workspace-title' }, t('workspaces')),
          workspaces.length === 0
            ? h(
              'div',
              { className: 'dsh-sidebar-dock-workspace-empty', role: 'status' },
              phase === 'ready' ? t('noWorkspaces') : t('loadingWorkspaces'),
            )
            : h(
              'div',
              { className: 'dsh-sidebar-dock-workspace-list' },
              workspaces.map(workspace => h(
                'button',
                {
                  key: String(workspace.workspaceId),
                  type: 'button',
                  role: 'menuitem',
                  className: 'dsh-sidebar-dock-workspace-item',
                  title: workspace.path,
                  onClick: () => { choose(workspace.workspaceId); },
                },
                h('span', { className: 'dsh-sidebar-dock-workspace-name' }, workspaceLabel(workspace)),
                h('span', { className: 'dsh-sidebar-dock-workspace-path' }, workspace.path),
              )),
            ),
        )
        : null,
    );
  }

  /** Mounts the workspace selector inside the shipped sidebar workspace rail. */
  function WorkspaceRailSelector(props) {
    const [host, setHost] = useState(null);

    useEffect(() => {
      let hostElement = null;
      const attach = () => {
        if (hostElement?.isConnected) return;
        const header = document.querySelector('[data-sidebar-workspace-header]');
        const root = header?.parentElement;
        if (root == null) return;
        hostElement = document.createElement('div');
        hostElement.className = 'dsh-sidebar-dock-workspace-host';
        hostElement.setAttribute('data-dsh-sidebar-dock', 'workspace');
        root.appendChild(hostElement);
        setHost(hostElement);
      };
      attach();
      const observer = new MutationObserver(attach);
      observer.observe(document.body, { childList: true, subtree: true });
      return () => {
        observer.disconnect();
        hostElement?.remove();
        setHost(null);
      };
    }, []);

    if (host == null) return null;
    return ReactDOM.createPortal(h(WorkspaceRailControl, props), host);
  }

  function NewChatButton({ useRemoteAccess, startSession, t, wide }) {
    const canStartSession = useRemoteAccess('session/create');
    if (!canStartSession) return null;
    const label = t('newChat');
    return h(
      'button',
      {
        type: 'button',
        className: 'dsh-sidebar-dock-new-chat',
        'data-dsh-sidebar-dock': 'new-chat',
        'aria-label': label,
        title: label,
        'data-collapsed': !wide || undefined,
        onClick: () => { startSession(); },
      },
      h(NewChatIcon),
      wide ? h('span', { className: 'dsh-sidebar-dock-new-chat-label' }, label) : null,
    );
  }

  function SidebarDockAction(props) {
    return h(
      React.Fragment,
      null,
      h('style', { 'data-dsh-sidebar-dock-style': '' }, STYLES),
      h(NewChatButton, props),
      h(WorkspaceRailSelector, props),
    );
  }

  /** Innermost HOC layer: replace only the shipped button, leaving outer plugin controls. */
  function HideShippedNewSession() {
    return null;
  }

  ctx.effect(
    () => ctx.locale.register(NS, { en, zh, 'zh-TW': zhTW }),
    'zh-tw-locale: sidebar dock dictionaries',
  )
  const startSession = (workspaceId, options) => {
    ctx.get('uiWorkspace')?.startSession(workspaceId, options)
  }
  const mount = () => {
    const disposers = [
      ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
        name: 'sidebar.session.action',
        id: 'hide-shipped-new-session',
        priority: Number.MAX_SAFE_INTEGER,
        order: Number.MAX_SAFE_INTEGER,
      }, HideShippedNewSession)),
      ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({
        name: 'sidebar.brand.mark',
        priority: -2,
      }, BrandMarks)),
      ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
        name: 'sidebar.brand.name',
        priority: -2,
      }, BrandName)),
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'new-chat-near-account',
        order: 20,
        priority: -1,
        locale: NS,
        inject: () => ({ startSession }),
      }, SidebarDockAction)),
    ]
    return () => {
      for (const dispose of disposers) {
        if (typeof dispose === 'function') dispose()
      }
    }
  }
  let disposeUi = null
  const syncLocale = () => {
    const active = ctx.locale.getSnapshot()?.active === 'zh-TW'
    if (active) {
      if (disposeUi === null) disposeUi = mount()
    } else if (disposeUi !== null) {
      const dispose = disposeUi
      disposeUi = null
      dispose()
    }
  }
  ctx.effect(() => {
    const unsubscribe = typeof ctx.locale.subscribe === 'function' ? ctx.locale.subscribe(syncLocale) : null
    syncLocale()
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe()
      if (disposeUi !== null) {
        const dispose = disposeUi
        disposeUi = null
        dispose()
      }
    }
  }, 'zh-tw-locale: sidebar dock')
}
