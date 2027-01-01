<a id="english"></a>

# Markdown in your messages

[English](#english) · [Русский](#russian)

A DeepSeek Harness client bundle that renders Markdown in the user's own chat message bubbles.

## What it does

By default DSH renders only assistant messages as Markdown; user messages are shown as plain text. This bundle shadows the `text` renderer of the `conversation.user.text.node` slot (priority 50 instead of the shipped priority 100) and renders the original text as Markdown:

- fenced code blocks (```` ``` ```` and `~~~`, optional language info string, unclosed fences run to the end),
- inline code spans, bold, italic, strikethrough, links and autolinks,
- headings, unordered and ordered lists (nested lists included), blockquotes, horizontal rules and GFM tables.

The Markdown is parsed into React elements; raw HTML is never injected. Only `http:`, `https:` and `mailto:` link targets become links. Recognized references (file, folder, session, skill, quote, secret masks) still flow through their own nodes.

## Limitations

- Message formatting only. Stored session events and model input are unchanged.
- Plain paragraphs stay inline so reference chips keep flowing inside a sentence. A message that mixes block Markdown (for example a code fence) with a recognized reference chip can place the chip on its own line.
- Reference tokens are detected before Markdown rendering, so a reference-looking token inside a code fence may still split that fence.
- Queued-message previews use the same text renderer, so their Markdown is rendered too.

## Installation

The bundle lives in the [dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) repository under `user-markdown/`. It requires DeepSeek Harness `^0.4.0-rc.2` and has no extra npm dependencies.

1. Open **Plugins → Add plugin** in DeepSeek Harness.
2. Paste the Git address of the package (the repository holds several plugins, so the subdirectory is required):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/user-markdown
   ```

3. Select **Install**. DSH downloads the package and enables the bundle; if it stays off, turn it on on the **Plugins** page.

For a reproducible install, replace `master` with a full commit SHA. DSH keeps an installed copy in the profile, so to update, remove the plugin on the **Plugins** page and install it again with the new spec.

## Turning it off

Disable the **Markdown in your messages** row (or this bundle) in **Plugins**. The shipped plain-text user renderer returns immediately.

---

<a id="russian"></a>

# Markdown в ваших сообщениях

[English](#english) · [Русский](#russian)

Клиентский бандл DeepSeek Harness, который отображает Markdown в пузырях собственных сообщений пользователя в чате.

## Что он делает

По умолчанию DSH отображает как Markdown только сообщения ассистента, а сообщения пользователя показываются как обычный текст. Этот бандл перекрывает рендерер `text` слота `conversation.user.text.node` (приоритет 50 вместо штатного 100) и отображает исходный текст как Markdown:

- блоки кода в тройных обратных кавычках (```` ``` ```` и `~~~`, необязательная строка языка; незакрытый блок тянется до конца),
- встроенный код, полужирный, курсив, зачёркивание, ссылки и автоссылки,
- заголовки, маркированные и нумерованные списки (включая вложенные), цитаты, горизонтальные линии и таблицы GFM.

Markdown разбирается в React-элементы; необработанный HTML никогда не внедряется. Ссылками становятся только цели ссылок `http:`, `https:` и `mailto:`. Распознанные ссылки (файл, папка, сессия, скилл, цитата, маски секретов) по-прежнему проходят через собственные узлы.

## Ограничения

- Только оформление сообщений. Сохранённые события сессии и вход модели не меняются.
- Обычные абзацы остаются строковыми (inline), чтобы чипы-ссылки продолжали встраиваться в предложение. В сообщении, где блочный Markdown (например, блок кода) соседствует с распознанным чипом-ссылкой, чип может оказаться на отдельной строке.
- Токены-ссылки распознаются до рендеринга Markdown, поэтому токен, похожий на ссылку, внутри блока кода всё равно может разорвать этот блок.
- Превью сообщений в очереди используют тот же текстовый рендерер, поэтому Markdown отображается и в них.

## Установка

Бандл находится в репозитории [dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) в каталоге `user-markdown/`. Требуется DeepSeek Harness `^0.4.0-rc.2`; дополнительных npm-зависимостей нет.

1. Откройте **Плагины → Добавить плагин** в DeepSeek Harness.
2. Вставьте Git-адрес пакета (в репозитории несколько плагинов, поэтому нужен подкаталог):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/user-markdown
   ```

3. Нажмите **Установить**. DSH загрузит пакет и включит бандл; если он остался выключен, включите его на странице **Плагины**.

Для воспроизводимой установки замените `master` на полный SHA коммита. DSH сохраняет копию установленного пакета в профиле, поэтому для обновления удалите плагин на странице **Плагины** и установите его заново по новой спецификации.

## Отключение

Выключите строку **Markdown в ваших сообщениях** (или этот бандл) в разделе **Плагины**. Штатный рендерер сообщений пользователя, показывающий обычный текст, вернётся сразу.
