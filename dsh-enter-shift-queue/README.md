<a id="english"></a>

# Enter inserts a line break, Ctrl+Enter steers

[English](#english) · [Русский](#russian)

A plugin for DeepSeek Harness that changes only the keys of the message composer in a conversation:

| Keys | While the agent is busy | While the agent is idle |
| --- | --- | --- |
| Enter | line break | line break |
| Ctrl+Enter (Cmd+Enter on Mac) | send with Steer | send the message |
| Shift+Enter | send with Queue | send the message |

## How it works

The plugin intercepts key presses in the conversation composer before the stock handling and substitutes the stock DSH gesture: Shift+Enter for a line break and plain or accelerated Enter for the required delivery mode.

DSH's built-in "Send behavior while busy" setting is not changed — the plugin reads it and chooses the appropriate gesture itself. The Send button and its label continue to follow that setting ("Queue" or "Steer"). Therefore, DSH's stock description of the setting mentioning Cmd/Ctrl+Enter may not match the behavior while the plugin is enabled.

## Important notes

- **Suggestion menu.** If a suggestion or command menu is open (`/`, `@`, or the `+` button), Enter, Ctrl+Enter, and Shift+Enter close it first. Enter no longer selects a menu item; an item can be selected with the mouse or the Tab key.
- **Empty draft.** Ctrl+Enter steers messages waiting in the queue into the current turn (when available), and Shift+Enter does nothing. If the queue is empty, Ctrl+Enter also does nothing.
- **When steering is unavailable.** DSH cannot steer messages in every session (for example, in some child subagents). In that case Ctrl+Enter sends the message to the queue, as stock DSH does.
- **What is not affected.** Input via IME (composition), combinations with Alt or AltGraph, and Ctrl+Shift+Enter, Cmd+Shift+Enter, and Ctrl+Cmd+Enter stay with stock DSH.
- **Scope.** The plugin works only in the conversation composer and does not change the application's global hotkeys. There are no network requests or extra packages.
- **Disabling.** To restore DSH's standard keys, turn the plugin off on the **Plugins** page.

## Installation

Source code: [dsh-enter-shift-queue](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/dsh-enter-shift-queue) in the [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) repository.

1. Open **Plugins → Add plugin**.
2. Paste the Git address of the package (the repository contains several plugins, so the subdirectory is required):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/dsh-enter-shift-queue
   ```

3. Select **Install** — the package enables itself automatically; if it stays off, turn it on on the **Plugins** page.

For a reproducible install, replace `master` with a full commit SHA. DSH keeps a copy of the package in the profile, so to update, remove the plugin on the **Plugins** page and install it again using the spec with the current commit.

The plugin requires no extra packages and does not access the network.

## Compatibility and verification

- Harness: `^0.4.0-rc.2` (verified on `0.4.0-rc.2`, Windows Desktop).
- Client: intercepts `keydown` in the capture phase before the stock composer keyboard map; stock services `configForms` (read-only access to the setting), `sessions`, `inputTriggers`, `conversation` (draft state). The plugin does not import React or other Harness packages.
- Verified in the live application: Enter inserts a line break and does not send the message; Ctrl+Enter while the agent is busy creates a steer message; Shift+Enter while the agent is busy queues the message.
- Package layout: `index.js` — Host half (no logic); `client.js` — key remapping; `cordis.patch.yml` — plugin row; `locale/` — title and description for the Plugin Manager; `icon.svg` — icon.

---

<a id="russian"></a>

# Enter — перенос строки, Ctrl+Enter — направить

[English](#english) · [Русский](#russian)

Плагин для DeepSeek Harness меняет только клавиши поля ввода сообщения в диалоге:

| Клавиши | Пока агент занят | Пока агент свободен |
| --- | --- | --- |
| Enter | перенос строки | перенос строки |
| Ctrl+Enter (Cmd+Enter на Mac) | направить сообщение (steer) | отправить сообщение |
| Shift+Enter | поставить сообщение в очередь (queue) | отправить сообщение |

## Как это работает

Плагин перехватывает нажатия в поле ввода диалога до штатной обработки и подставляет штатный жест DSH: Shift+Enter для переноса строки и обычный или ускоренный Enter для нужного режима доставки.

Штатная настройка DSH «Поведение отправки, пока агент занят» не изменяется — плагин читает её и сам выбирает подходящий жест. Кнопка отправки и её подпись продолжают работать по этой настройке («Поставить в очередь» или «Направить»). Поэтому штатное описание настройки про Cmd/Ctrl+Enter может не совпадать с поведением при включённом плагине.

## Что важно знать

- **Меню подсказок.** Если открыто меню подсказок или команд (`/`, `@` или кнопка `+`), то Enter, Ctrl+Enter и Shift+Enter сначала закрывают его. Enter больше не выбирает пункт меню; пункт можно выбрать мышью или клавишей Tab.
- **Пустое поле.** Ctrl+Enter направляет в текущий ход сообщения, ожидающие в очереди (если это доступно), а Shift+Enter ничего не делает. Если очередь пуста, Ctrl+Enter тоже ничего не делает.
- **Когда направить нельзя.** DSH умеет направлять сообщения не во всех сессиях (например, в некоторых дочерних субагентах). В таком случае Ctrl+Enter отправит сообщение в очередь, как это делает штатный DSH.
- **Что не затрагивается.** Ввод через IME (composition), сочетания с Alt или AltGraph, а также Ctrl+Shift+Enter, Cmd+Shift+Enter и Ctrl+Cmd+Enter остаются за штатным DSH.
- **Область действия.** Плагин работает только в поле ввода диалога и не меняет глобальные горячие клавиши приложения. Сетевых запросов и дополнительных пакетов нет.
- **Отключение.** Чтобы вернуть стандартные клавиши DSH, выключите плагин на странице «Плагины».

## Установка

Исходный код: [dsh-enter-shift-queue](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/dsh-enter-shift-queue) в репозитории [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins).

1. Откройте **Плагины → Добавить плагин**.
2. Вставьте Git-адрес пакета (репозиторий содержит несколько плагинов, поэтому нужен подкаталог):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/dsh-enter-shift-queue
   ```

3. Нажмите **Установить** — пакет включится автоматически; если нет, включите его на странице **Плагины**.

Для воспроизводимой установки замените `master` на полный SHA коммита. DSH сохраняет копию пакета в профиле, поэтому для обновления удалите плагин на странице **Плагины** и установите его заново по спецификации с актуальным коммитом.

Плагин не требует дополнительных пакетов и не обращается к сети.

## Совместимость и проверка

- Harness: `^0.4.0-rc.2` (проверено на `0.4.0-rc.2`, Windows Desktop).
- Клиент: перехват `keydown` в фазе capture до штатной клавиатурной карты композера; штатные сервисы `configForms` (только чтение настройки), `sessions`, `inputTriggers`, `conversation` (состояние черновика). React и другие пакеты Harness плагин не импортирует.
- В живом приложении проверено: Enter вставляет перенос строки и не отправляет сообщение; Ctrl+Enter при работающем агенте создаёт steer-сообщение; Shift+Enter при работающем агенте ставит сообщение в очередь.
- Структура пакета: `index.js` — Host-половина (без логики); `client.js` — переназначение клавиш; `cordis.patch.yml` — строка плагина; `locale/` — название и описание для менеджера плагинов; `icon.svg` — иконка.
