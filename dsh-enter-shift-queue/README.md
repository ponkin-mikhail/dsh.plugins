# Enter — перенос строки, Ctrl+Enter — направить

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

## English

Remaps the DSH message composer:

| Keys | While the agent is busy | While the agent is idle |
| --- | --- | --- |
| Enter | line break | line break |
| Ctrl+Enter (Cmd+Enter on Mac) | send with Steer | send |
| Shift+Enter | send with Queue | send |

- Any open suggestion or command menu (`/`, `@`, or the `+` launcher) is closed first; pick a menu item with Tab or the mouse.
- With an empty draft, Ctrl+Enter steers the queued messages when available and Shift+Enter does nothing.
- When steering is unavailable, Ctrl+Enter falls back to Queue as DSH does.
- The built-in "Send behavior while busy" setting is only read, never changed. The Send button and its label still follow that setting, so DSH's stock description of Cmd/Ctrl+Enter may become stale while this plugin is enabled.
- IME composition, Alt/AltGraph combinations, and Ctrl/Cmd+Shift+Enter stay with DSH.
- Turn the plugin off on the Plugins page to restore stock keys.

Install from **Plugins → Add plugin** with:

```
git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/dsh-enter-shift-queue
```
