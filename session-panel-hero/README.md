# Session panel on new chats

A small DeepSeek Harness bundle that shows the **Session panel** (панель сессии) on the blank
new-session screen, before the first message is sent.

## Why

The built-in Session panel is an occupant of the Chat View's aside. A blank new session shows the
hero screen and does not mount the Chat View, so the built-in panel, its header toggle, and anything
positioned from it (for example the cost and pricing widgets) disappear until the conversation starts.

This bundle adds a thin `conversation.hero.frame` layer. While the hero of a standalone Conversation
is shown and the selected blank Session belongs to a Workspace, it renders the **Environment** section
of the Session panel at the same place and with the same geometry as the built-in docked panel:

- the Workspace row, with its Edit workspace button when the current user may rename it;
- the Session's main folder, shown as `name · parent`.

The element carries `data-session-panel="docked"`, so widgets that follow the built-in panel's
rectangle keep working on the hero screen. The hero transcript column reserves the same end gutter
the built-in panel reserves when it docks. On a centre column too narrow for that gutter, the panel
shows as a 280px overlay at the top-right instead of reserving room, matching the built-in panel's
overlay presentation.

## Behaviour and limits

- Shown only when the Session panel's own preference is on (`localStorage`
  `dsh.sessionPanel.pinned` is not `false`), matching the built-in panel.
- Shown docked when the Conversation has room for the dock gutter, otherwise as an overlay without
  reserving room.
- The section title collapses and expands its rows; the collapsed state resets for every Session, so
  a later new-session screen starts expanded again.
- It renders the Environment data (Workspace and main folder) that the built-in panel shows for a
  blank Session. It does not render activity sections (there is no running work in a blank Session)
  or custom sections other plugins add to the built-in panel. Compared with the built-in Environment
  section, it also leaves out home-path abbreviation, the Workspace's other folders, unavailable
  badges, directory context menus, and other Environment rows contributed by plugins.
- After the first message the hero disappears, this layer unmounts, and the built-in Session panel
  takes over with its full section list.
- The panel is component-rendered through the slot system and uses only host theme tokens, no
  imported Harness Client modules.

## Installation

The bundle lives in the [dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) repository under `session-panel-hero/`. It requires DeepSeek Harness `^0.4.0-rc.2` and has no extra npm dependencies.

1. Open **Plugins → Add plugin** in DeepSeek Harness.
2. Paste the Git address of the package (the repository holds several plugins, so the subdirectory is required):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/session-panel-hero
   ```

3. Select **Install**. DSH downloads the package and enables the bundle; if it stays off, turn it on on the **Plugins** page.

For a reproducible install, replace `master` with a full commit SHA. DSH keeps an installed copy in the profile, so to update, remove the plugin on the **Plugins** page and install it again with the new spec.

## Files

| File | Role |
|---|---|
| `client.js` | Client half: dictionary, `conversation.hero.frame` HOC layer, hero panel component. |
| `index.js` | Host half: empty `apply` (the bundle is browser-only). |
| `cordis.patch.yml` | Inserts the bundle row into the profile. |
| `locale/*.json` | Plugin Manager title, description, and icon metadata. |
| `icon.svg` | Original bundle icon. |
