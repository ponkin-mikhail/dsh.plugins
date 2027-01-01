window.__ModuleLoader__.load({
  id: '@local/session-panel-hero',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useId, useRef, useState } = React;

    const NS = 'sessionPanelHero';
    // Same key the built-in Session panel uses for its docking preference.
    const PINNED_STORAGE_KEY = 'dsh.sessionPanel.pinned';
    // The built-in default page's automatic workspace title.
    const DEFAULT_WORKSPACE_TITLE = 'default-workspace';

    const STRINGS = {
      en: {
        'panel.name': 'Session panel',
        'section.environment': 'Environment',
        'environment.label': 'Workspace environment',
        'project.label': 'Main folder',
        'project.edit': 'Edit workspace',
        'workspace.defaultName': 'Default workspace'
      },
      ru: {
        'panel.name': 'Панель сессии',
        'section.environment': 'Среда',
        'environment.label': 'Среда рабочего пространства',
        'project.label': 'Основная папка',
        'project.edit': 'Изменить рабочее пространство',
        'workspace.defaultName': 'Рабочее пространство по умолчанию'
      }
    };

    const CSS = `
.sph-panel {
  position: absolute;
  top: 12px;
  right: 8px;
  z-index: 2;
  box-sizing: border-box;
  width: clamp(
    var(--panel-min-width, 300px),
    calc((100% - var(--dsh-chat-content-width, 880px)) / 2 - var(--panel-clear, 40px) - var(--panel-edge, 8px)),
    360px
  );
  max-height: calc(100% - 24px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: var(--dsw-elevation-panel);
}
.sph-panel-overlay {
  width: min(280px, calc(100% - 2 * var(--panel-edge, 8px)));
  box-shadow: var(--dsw-elevation-prominent);
}
.sph-section { padding: 4px 0 6px; }
.sph-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  padding: 0 6px;
  border-radius: var(--dsw-radius-sm);
}
.sph-head:has(.sph-title-toggle:focus-visible) {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}
.sph-heading { display: flex; flex: 0 1 auto; align-items: center; min-width: 0; margin: 0; }
.sph-title-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.sph-title-toggle:focus-visible {
  outline: none;
}
.sph-title-toggle::after {
  position: absolute;
  inset: 0;
  border-radius: var(--dsw-radius-sm);
  content: '';
}
.sph-title {
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxs-12);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sph-fold {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-tertiary);
}
.sph-body { display: flex; flex-direction: column; }
.sph-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  min-width: 0;
  min-height: 28px;
  padding: 0 6px;
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13);
}
.sph-row-body { display: flex; flex: 1 1 auto; align-items: center; gap: 8px; min-width: 0; height: 28px; }
.sph-row-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 16px; height: 16px; }
.sph-row-icon svg { width: 16px; height: 16px; }
.sph-row-content { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sph-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sph-row-content:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
  border-radius: var(--dsw-radius-xs);
}
.sph-folder {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  min-width: 0;
  height: 1lh;
  overflow: hidden;
  white-space: nowrap;
}
.sph-folder-name { flex: 0 1 auto; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.sph-folder-parent {
  flex: 1 1 0;
  min-width: 5em;
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  text-overflow: ellipsis;
}
.sph-folder-parent::before { padding: 0 4px; content: '·' / ''; }
.sph-row-menu {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
}
.sph-icon-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: -4px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}
.sph-icon-button:hover { color: var(--dsw-alias-label-primary); }
.sph-icon-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: -2px;
}
@media (hover: hover) {
  .sph-row:has(.sph-icon-button):hover { background: var(--dsw-alias-interactive-bg-hover); }
}
[data-conversation-content]:has([data-sph-hero-room]) {
  --dsh-chat-end-reserve: calc(var(--panel-clear, 40px) + var(--panel-edge, 8px) + var(--panel-min-width, 300px));
}
`;

    function readPinned() {
      try {
        return window.localStorage.getItem(PINNED_STORAGE_KEY) !== 'false';
      } catch (error) {
        return true;
      }
    }

    function splitFolder(path) {
      const text = String(path || '');
      if (text === '') return { name: '', parent: '' };
      if (/^[A-Za-z]:[\\/]?$/.test(text) || /^[\\/]$/.test(text)) return { name: text, parent: '' };
      const trimmed = text.replace(/[\\/]+$/, '');
      const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
      if (index < 0) return { name: trimmed, parent: '' };
      const parent = trimmed.slice(0, index + 1);
      return {
        name: trimmed.slice(index + 1) || trimmed,
        parent: /^[A-Za-z]:[\\/]$/.test(parent) || /^[\\/]$/.test(parent) ? parent : parent.replace(/[\\/]+$/, '')
      };
    }

    function icon(children, filled) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: filled ? 'currentColor' : 'none',
        stroke: filled ? 'none' : 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false'
      }, children);
    }

    function CubeIcon() {
      return icon([
        h('path', { key: 'outline', d: 'M8 1.8 13.2 4.7v6.6L8 14.2 2.8 11.3V4.7L8 1.8Z' }),
        h('path', { key: 'edges', d: 'M2.8 4.7 8 7.6l5.2-2.9M8 7.6v6.6' })
      ]);
    }

    function FolderIcon() {
      return icon(h('path', {
        d: 'M2 4.4c0-.7.6-1.3 1.3-1.3h2.9l1.4 1.6h4.8c.8 0 1.4.6 1.4 1.4v5.4c0 .8-.6 1.4-1.4 1.4H3.3c-.8 0-1.4-.6-1.4-1.4V4.4Z'
      }));
    }

    function GearIcon() {
      return icon([
        h('path', { key: 'gear', d: 'M6.8 1.9h2.4l.4 1.5 1.1.6 1.5-.4 1.2 2-1.1 1.1v1.3l1.1 1.1-1.2 2-1.5-.4-1.1.6-.4 1.5H6.8l-.4-1.5-1.1-.6-1.5.4-1.2-2 1.1-1.1V6.7L2.6 5.6l1.2-2 1.5.4 1.1-.6.4-1.5Z' }),
        h('circle', { key: 'hub', cx: 8, cy: 8, r: 2.1 })
      ]);
    }

    function Chevron({ down }) {
      return icon(h('path', { d: down ? 'M4.2 6.2 8 10l3.8-3.8' : 'M6.2 4.2 10 8l-3.8 3.8' }));
    }

    function WorkspaceRow({ workspaceId, title, useWorkspaceAccess, editProject, t }) {
      if (typeof useWorkspaceAccess !== 'function') {
        return h(WorkspaceRowBody, { title, t, editable: false, edit: null });
      }
      return h(WorkspaceRowEditable, { workspaceId, title, editProject, t, useWorkspaceAccess });
    }

    function WorkspaceRowEditable({ workspaceId, title, editProject, t, useWorkspaceAccess }) {
      const editable = useWorkspaceAccess(workspaceId, 'workspace/rename');
      return h(WorkspaceRowBody, {
        title,
        t,
        editable,
        edit: () => { editProject(workspaceId); }
      });
    }

    function WorkspaceRowBody({ title, editable, edit, t }) {
      const name = title === DEFAULT_WORKSPACE_TITLE ? t('workspace.defaultName') : title;
      return h('div', { className: 'sph-row', 'data-sph-row': 'environment' },
        h('span', { className: 'sph-row-body' },
          h('span', { className: 'sph-row-icon', 'aria-hidden': 'true' }, h(CubeIcon)),
          h('span', { className: 'sph-row-content', title: t('environment.label') + '\n' + name },
            h('span', { className: 'sph-text' }, name))),
        editable ? h('span', { className: 'sph-row-menu' },
          h('button', {
            type: 'button',
            className: 'sph-icon-button',
            'aria-label': t('project.edit'),
            title: t('project.edit'),
            onClick: edit
          }, h(GearIcon))) : null);
    }

    function FolderRow({ path }) {
      const parts = splitFolder(path);
      return h('div', { className: 'sph-row', 'data-sph-row': 'folder', title: path },
        h('span', { className: 'sph-row-body' },
          h('span', { className: 'sph-row-icon', 'aria-hidden': 'true' }, h(FolderIcon)),
          h('span', { className: 'sph-row-content', tabIndex: 0 },
            h('span', { className: 'sph-folder' },
              h('span', { className: 'sph-folder-name' }, parts.name),
              parts.parent ? h('span', { className: 'sph-folder-parent' }, parts.parent) : null))));
    }

    function HeroSessionPanelLayer(props) {
      const { hero, children, useCurrent, useSessions, useWorkspaces, useWorkspaceAccess, editProject, t } = props;
      const sessionId = useCurrent(binding => binding.key);
      const cwd = useSessions(state => sessionId === undefined ? undefined : state.byId[sessionId]?.cwd);
      const workspace = useWorkspaces(state => sessionId === undefined
        ? undefined
        : state.items.find(item => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId)));
      const [collapsed, setCollapsed] = useState(false);
      const [room, setRoom] = useState(false);
      const [pinned, setPinned] = useState(readPinned);
      const anchorRef = useRef(null);
      const headingId = useId();
      const show = hero && sessionId !== undefined && workspace !== undefined && pinned;
      const workspaceId = workspace === undefined ? undefined : workspace.workspaceId;

      useEffect(() => {
        setCollapsed(false);
      }, [sessionId]);

      useEffect(() => {
        if (hero) setPinned(readPinned());
      }, [hero, sessionId]);

      useEffect(() => {
        const onStorage = (event) => {
          if (event.key === PINNED_STORAGE_KEY || event.key === null) setPinned(readPinned());
        };
        window.addEventListener('storage', onStorage);
        return () => { window.removeEventListener('storage', onStorage); };
      }, []);

      useLayoutEffect(() => {
        if (!show) {
          setRoom(value => value ? false : value);
          return undefined;
        }
        const anchor = anchorRef.current;
        const body = anchor !== null && typeof anchor.closest === 'function'
          ? anchor.closest('[data-conversation-content]')
          : null;
        if (body === null) {
          setRoom(false);
          return undefined;
        }
        const measure = () => {
          const scroller = body.querySelector('[data-conversation-scroll]');
          const column = body.offsetWidth;
          const viewport = scroller === null ? body.clientWidth : scroller.clientWidth;
          let reserve = 348;
          let clearance = 16;
          try {
            const rootStyle = window.getComputedStyle(document.documentElement);
            const bodyStyle = window.getComputedStyle(body);
            const readPx = (style, name, fallback) => {
              const value = parseFloat(style.getPropertyValue(name));
              return Number.isFinite(value) && value >= 0 ? value : fallback;
            };
            reserve = readPx(rootStyle, '--panel-clear', 40)
              + readPx(rootStyle, '--panel-edge', 8)
              + readPx(rootStyle, '--panel-min-width', 300);
            clearance = readPx(bodyStyle, '--dsh-composer-side-clearance', 16);
          } catch (error) {
            // Fall back to the built-in defaults.
          }
          let content = Math.min(880, Math.max(680, column * 0.64));
          let preference = NaN;
          try {
            const raw = body.style.getPropertyValue('--dsh-chat-user-width')
              || window.getComputedStyle(body).getPropertyValue('--dsh-chat-user-width');
            preference = parseFloat(raw);
          } catch (error) {
            preference = NaN;
          }
          if (Number.isFinite(preference) && preference > 0) content = preference;
          // Mirrors the built-in body's largest end reserve: the docked panel fits only then.
          const fits = viewport - content - clearance - 16 >= reserve;
          setRoom(value => value === fits ? value : fits);
        };
        measure();
        let observer = null;
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(measure);
          observer.observe(body);
          const scroller = body.querySelector('[data-conversation-scroll]');
          if (scroller !== null) observer.observe(scroller);
        }
        window.addEventListener('resize', measure);
        return () => {
          if (observer !== null) observer.disconnect();
          window.removeEventListener('resize', measure);
        };
      }, [show, workspaceId, sessionId]);

      if (!show) return h(React.Fragment, null, children);

      const folder = cwd || workspace.path || '';
      const section = h('section', { className: 'sph-section', 'aria-labelledby': headingId },
        h('div', { className: 'sph-head' },
          h('h2', { id: headingId, className: 'sph-heading' },
            h('button', {
              type: 'button',
              className: 'sph-title-toggle',
              'aria-expanded': !collapsed,
              onClick: () => { setCollapsed(value => !value); }
            },
              h('span', { className: 'sph-title' }, t('section.environment')),
              h('span', { className: 'sph-fold', 'aria-hidden': 'true' }, h(Chevron, { down: !collapsed }))
            )
          )
        ),
        collapsed ? null : h('div', { className: 'sph-body' },
          h(WorkspaceRow, {
            workspaceId: workspace.workspaceId,
            title: workspace.title || '',
            useWorkspaceAccess,
            editProject,
            t
          }),
          folder !== '' ? h(FolderRow, { path: folder, t }) : null
        )
      );
      const aside = h('aside', {
        className: room ? 'sph-panel' : 'sph-panel sph-panel-overlay',
        'data-session-panel': room ? 'docked' : 'overlay',
        'data-sph-hero-panel': '',
        'aria-label': t('panel.name')
      }, h('style', null, CSS), section);
      return h(React.Fragment, null, children,
        h('div', {
          ref: anchorRef,
          'data-sph-hero-anchor': '',
          'data-sph-hero-room': room ? '' : undefined,
          style: { display: 'contents' }
        }, aside)
      );
    }

    return {
      inject: ['slots', 'locale', 'uiSession'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, 'en', STRINGS.en),
          'session-panel-hero: English dictionary'
        );
        ctx.effect(
          () => ctx.locale.register(NS, 'ru', STRINGS.ru),
          'session-panel-hero: Russian dictionary'
        );
        const editProject = (workspaceId) => {
          const uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined;
          if (uiWorkspace && typeof uiWorkspace.editProject === 'function') uiWorkspace.editProject(workspaceId);
        };
        ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
          name: 'conversation.hero.frame',
          id: 'session-panel-hero',
          order: 100,
          locale: NS,
          inject: () => ({
            hooks: { current: ctx.uiSession.adapter.current },
            editProject
          })
        }, HeroSessionPanelLayer));
      }
    };
  }
});
