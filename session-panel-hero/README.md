<a id="english"></a>

# Session panel on new chats

[English](#english) · [Русский](#russian)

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

---

<a id="russian"></a>

# Панель сессии на новом чате

[English](#english) · [Русский](#russian)

Небольшой бандл DeepSeek Harness, который показывает **панель сессии** на пустом экране новой сессии, ещё до отправки первого сообщения.

## Зачем

Штатная панель сессии занимает правую боковую область Chat View. Пустая новая сессия показывает стартовый экран (hero) и не монтирует Chat View, поэтому штатная панель, её переключатель в заголовке и всё, что позиционируется от неё (например, виджеты стоимости и тарифов), исчезают до начала диалога.

Этот бандл добавляет тонкий слой `conversation.hero.frame`. Пока показан hero отдельной Conversation и выбранная пустая сессия принадлежит рабочему пространству, он отображает раздел **«Среда»** панели сессии в том же месте и с той же геометрией, что и штатная закреплённая панель:

- строку рабочего пространства с кнопкой редактирования рабочего пространства, когда текущий пользователь может его переименовать;
- основную папку сессии, показанную как `имя · родительская папка`.

Элемент несёт атрибут `data-session-panel="docked"`, поэтому виджеты, которые следуют за прямоугольником штатной панели, продолжают работать на стартовом экране. Колонка расшифровки hero резервирует тот же правый отступ, который штатная панель резервирует при закреплении. Если центральная колонка слишком узкая для такого отступа, панель показывается как наложение шириной 280px в правом верхнем углу вместо резервирования места — так же, как штатная панель в режиме наложения.

## Поведение и ограничения

- Показывается только тогда, когда включена собственная настройка панели сессии (`localStorage` `dsh.sessionPanel.pinned` не равен `false`), как и штатная панель.
- Показывается закреплённой, когда в Conversation достаточно места для отступа закрепления, иначе — наложением без резервирования места.
- Заголовок раздела сворачивает и разворачивает его строки; состояние сворачивания сбрасывается для каждой сессии, поэтому на следующем экране новой сессии раздел снова развёрнут.
- Он отображает данные раздела «Среда» (рабочее пространство и основную папку), которые штатная панель показывает для пустой сессии. Он не отображает разделы активности (в пустой сессии нет выполняющейся работы) и пользовательские разделы, которые другие плагины добавляют в штатную панель. По сравнению со штатным разделом «Среда» здесь также отсутствуют сокращение домашнего пути, другие папки рабочего пространства, значки недоступности, контекстные меню каталогов и другие строки «Среды», добавляемые плагинами.
- После первого сообщения hero исчезает, этот слой размонтируется, и штатная панель сессии берёт на себя работу со своим полным списком разделов.
- Панель отрисовывается компонентом через систему слотов и использует только токены темы хоста, без импорта клиентских модулей Harness.

## Установка

Бандл находится в репозитории [dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) в каталоге `session-panel-hero/`. Требуется DeepSeek Harness `^0.4.0-rc.2`; дополнительных npm-зависимостей нет.

1. Откройте **Плагины → Добавить плагин** в DeepSeek Harness.
2. Вставьте Git-адрес пакета (в репозитории несколько плагинов, поэтому нужен подкаталог):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/session-panel-hero
   ```

3. Нажмите **Установить**. DSH загрузит пакет и включит бандл; если он остался выключен, включите его на странице **Плагины**.

Для воспроизводимой установки замените `master` на полный SHA коммита. DSH сохраняет копию установленного пакета в профиле, поэтому для обновления удалите плагин на странице **Плагины** и установите его заново по новой спецификации.

## Файлы

| Файл | Назначение |
|---|---|
| `client.js` | Клиентская половина: словарь, HOC-слой `conversation.hero.frame`, компонент панели на стартовом экране. |
| `index.js` | Host-половина: пустой `apply` (бандл работает только в браузере). |
| `cordis.patch.yml` | Добавляет строку бандла в профиль. |
| `locale/*.json` | Название, описание и метаданные иконки для менеджера плагинов. |
| `icon.svg` | Оригинальная иконка бандла. |
