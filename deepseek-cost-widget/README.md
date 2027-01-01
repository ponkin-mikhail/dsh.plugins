<a id="english"></a>

# Current cost for DeepSeek Harness

[English](#english) · [Русский](#russian)

A standalone plugin with a compact **Current cost** card placed **below the Session panel** — outside it, right under its bottom edge, at the same width and with the same right edge. It shows an estimate of the current chat's cost according to the DeepSeek price list, taking into account the model and time of each request. If the Tariff schedule plugin is installed, its card appears directly below this one.

## What you see

- The **Current cost** heading with a "this chat" label.
- The main amount in yuan (¥) and a reference amount in US dollars (≈ $), with the chat's token count below.
- Further below, in the same small font, the **Balance** line with the money remaining in the account. It is visible both collapsed and expanded.
- The cost is recalculated as model responses arrive. Each counted request is priced using its own model and the tariff that was in effect when it was recorded (peak or off-peak).
- While the chat has no costs, "No usage yet" is shown; if the model has no price in the plugin, "No price for this model" with the token count; if no active chat is open, "No active chat".
- The card appears under the open Session panel; if the panel is closed, the card is hidden. The card follows the panel's bottom edge when the panel changes height.
- The card's width adapts to the Session panel's width.

## Collapsing and breakdown

The **Current cost** card is collapsible:

- **Collapsed** (the default) shows the heading, the total cost in ¥/$, the token count, the **Balance** line, and the arrow button. When collapsed, the arrow points up.
- **Expanded** (arrow pointing down) adds the **Cost breakdown** block below the total:
  - **Uncached input** — tokens × input price;
  - **Cache read** — tokens × cache-hit price;
  - **Cache write** — tokens × cache-write price (for DeepSeek it is charged at the cache-miss price);
  - **Output** — tokens × output price.
- On the right of each row is that item's contribution to the total in yuan, and under its name are the token count and the effective average price per 1M tokens (`≈ ¥…/1M`). The average price is token-weighted: if the chat's requests used different models or different tariff windows, one row combines them at different rates, but the contributions still add up to the total for the priced requests.
- The breakdown and contributions are shown in yuan; the dollar total at the top is computed from the official USD price list. Tokens from calls with no known price are excluded from the breakdown — a separate note says so.
- The collapsed state is not preserved across reloads. The expand button appears only when there is cost data.

## Hide and restore the card

In the **More** menu in the left panel there is a separate **Hide current cost** / **Show current cost** item. It controls only this card. The choice is saved in the current Harness UI's `localStorage` under the key `deepseek-pricing-widget.cost.visible` and survives a page reload. If the left panel is collapsed to a narrow strip, the More menu is unavailable: expand the panel first.

## Cost calculation

Prices come from the official DeepSeek price lists (checked on December 31, 2026): [Chinese page](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) and [English page](https://api-docs.deepseek.com/quick_start/pricing). The plugin hard-codes peak prices per 1M tokens; the off-peak price is exactly half the peak price. Peak windows: Monday–Friday 09:00–12:00 and 14:00–18:00 Beijing time (UTC+8), except PRC public holidays; all other times, weekends, and PRC holidays are off-peak.

| Model | Currency | Input, cache hit | Input, cache miss | Output |
| --- | --- | --- | --- | --- |
| `deepseek-flash` | CNY | 0.04 | 2 | 8 |
| `deepseek-flash` | USD | 0.006 | 0.30 | 1.20 |
| `deepseek-v4-pro` | CNY | 0.30 | 9 | 27 |
| `deepseek-v4-pro` | USD | 0.044 | 1.32 | 3.96 |

Peak values; during off-peak windows they are half as much. The legacy names `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` are priced at the `deepseek-flash` rate, as stated in DeepSeek's documentation. For DeepSeek, cache writing is not a separate line item: if the provider reports `cacheWriteTokens`, those tokens are charged at the cache-miss price. Reasoning tokens are already included in output and are not charged again.

The calculation is performed by the plugin's Host half: the `deepseekPricingCost` session projection folds the session log and, for each counted `assistant/message` / `assistant/attempt` record with `usage`, applies the response model and the tariff based on the record's time. Its rules for replacing the streaming placeholder and closing an attempt (retries, `assistant/attempt` with `finish`) mirror the stock `tokenUsage` projection, so duplicates are not summed. The client receives the finished total and does not read the log itself.

The PRC holiday calendar in this plugin covers 2026–2027 and matches the calendar of the Tariff schedule plugin. From 2028 onward, only the regular weekday schedule is used, without future holidays. To add a new year, add the periods to `HOLIDAY_RANGES` and extend `COVERED_YEARS` in `index.js` (and, if installed, in the Tariff schedule plugin).

**What the estimate does not cover:**

- This is an estimate based on the public price list, not an official DeepSeek invoice: discounts, bonus balances, gift coupons, and future price changes are not included.
- The card shows the cost of the current chat's tokens. Service calls outside the chat's response stream (for example, automatic title generation) may not appear in its usage and are therefore not included in the total.
- For models missing from the price table, only the token count is shown without a monetary estimate. The ¥ and $ amounts are computed from their respective official price lists, not from the current exchange rate.
- The billing time is the time the usage record is written to the log; a request at a window boundary may cross a tariff change.

## Account balance

The balance line shows the funds available in the DeepSeek account:

- When a DeepSeek API key is configured, the plugin's Host half obtains the balance through `ctx.deepseekAuth` and the official `GET /user/balance` request to the DeepSeek API. The key stays on the Host; only the ready list of wallets is passed to the browser. For the web client the plugin exposes a protected owner-only route `GET /api/deepseek-cost-widget/balance` (a live Peer is required) and caches the result for 30 seconds.
- If no API key is available but the user is signed in to a DeepSeek account, the client takes the balance through the stock account service (`remote.account.getBalance`).
- For each wallet, the topped-up and bonus balance amounts are taken. If there are several currencies, both are shown (CNY and USD); zero wallets are hidden when non-zero wallets exist. If all wallets are zero, a single zero balance is shown.
- Amounts are formatted with two decimal places; positive values are truncated to cents, positive amounts less than 0.01 are shown as `<¥0.01`, and negative amounts are shown with a minimum of `0.01`.
- The balance refreshes when the widget starts, when window focus/visibility returns, when the account state changes, and once a minute. It may lag behind DeepSeek billing by up to a minute.
- If there is neither an API key nor a signed-in account, or the request fails, "Balance: unavailable" is shown.

The balance request is the plugin's only network operation; the chat cost calculation remains entirely local to the session log.

## Relationship to the Tariff schedule plugin

Current cost and Tariff schedule are two independent plugins. They can be enabled, disabled, and updated separately.

Both cards are placed on a separate layer below the Session panel. Current cost measures the bottom edge and width of the panel, positions itself directly below it, and publishes its height in the CSS variable `--dsh-cost-widget-offset`. Tariff schedule uses that variable to position itself below the cost card; if the cost plugin is disabled or hidden, the schedule moves up directly below the panel. When the panel is closed, both cards are hidden.

## Installation and management

Source code: [deepseek-cost-widget](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/deepseek-cost-widget) in the [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) repository.

To install the plugin in DeepSeek Harness:

1. Open **Plugins → Add plugin**.
2. Paste the Git address of the package (the repository contains several plugins, so the subdirectory is required):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-cost-widget
   ```

3. Select **Install** — the package enables itself automatically; if it stays off, turn it on on the **Plugins** page.

For a reproducible install, replace `master` with a full commit SHA. DSH keeps a copy of the package in the profile, so to update, remove the plugin on the **Plugins** page and install it again using the spec with the current commit.

The plugin has no extra package dependencies. Cost calculation uses only `usage` records, the model, and request times from the current session log; the conversation and message content are not used in the calculation. The account balance is requested from DeepSeek using the configured API key or through the signed-in account; without network access or credentials, the balance line shows "unavailable".

## Compatibility and verification

- Harness: `^0.4.0-rc.2` (verified on `0.4.0-rc.2`).
- Client: stock slots `shell.overlay` and `sidebar.panellist.actions`; services `slots`, `locale`, `sessions`, `remote`, `remote:account`, `accountUi`; React is provided by Harness. Positioning below the Session panel is determined from its DOM boundary `[data-session-panel]`.
- Host: the `deepseekPricingCost` projection on the `sessionProjections` service, the owner-only balance route, and optional `webServer` and `deepseekAuth` services; state is plain JSON, with no external dependencies.
- Styles: colors are set only through the `--dsw-alias-*` theme tokens, so the card follows Harness's light and dark themes.
- Automated tests: `node --test test/` (15 tests for cost calculation, breakdown, balance, and client registration). If `node` is not in PATH, use the Node-compatible `DSH_NODE_EXECUTABLE` from the installed Harness.

Package layout: `index.js` — Host cost projection; `client.js` — localization, React card, and menu item; `cordis.patch.yml` — plugin row; `locale/` — title and description for the Plugin Manager; `icon.svg` — icon; `test/` — automated tests.

---

<a id="russian"></a>

# Текущая стоимость для DeepSeek Harness

[English](#english) · [Русский](#russian)

Отдельный плагин с компактной карточкой **«Текущая стоимость»**, которая располагается **под панелью сессии** — вне её, сразу под нижней границей, на той же ширине и с тем же правым краем. Показывает оценку стоимости текущего чата по прайс-листу DeepSeek с учётом модели и времени каждого запроса. Если установлен плагин «График тарифов», его карточка идёт сразу под ней.

## Что видно на экране

- Заголовок **«Текущая стоимость»** с пометкой «за чат».
- Основная сумма в юанях (¥) и справочная сумма в долларах (≈ $), ниже — число токенов чата.
- Ещё ниже, тем же мелким шрифтом, — строка **«Остаток»** с оставшимися деньгами на счету. Она видна и в свёрнутом, и в развёрнутом виде.
- Стоимость пересчитывается по мере поступления ответов модели. Каждый учтённый запрос оценивается по своей модели и по тарифу, который действовал в момент его фиксации (дорого или дёшево).
- Пока в чате нет расходов, показывается «Пока нет расходов»; если для модели нет тарифа в плагине — «Нет тарифа для модели» с числом токенов; если активный чат не открыт — «Нет активного чата».
- Карточка показывается под открытой панелью сессии; если панель закрыта, она скрыта. Карточка следует за нижней границей панели при изменении её высоты.
- Ширина карточки подстраивается под ширину панели сессии.

## Сворачивание и детализация

Карточка **«Текущая стоимость»** сворачиваемая:

- **В свёрнутом виде** (по умолчанию) видны заголовок, итоговая стоимость в ¥/$, число токенов, строка «Остаток» и кнопка-стрелка. Стрелка в свёрнутом состоянии направлена вверх.
- **В развёрнутом виде** (стрелка вниз) под итогом появляется блок **«Детализация расчёта»**:
  - **Некэшированный ввод** — токены × цена входа;
  - **Чтение кэша** — токены × цена cache-hit;
  - **Запись кэша** — токены × цена cache-write (для DeepSeek считается по цене промаха кэша);
  - **Вывод** — токены × цена вывода.
- Справа в каждой строке показан вклад статьи в итоговую стоимость в юанях, а под названием — токены и эффективная средняя цена за 1 млн токенов (`≈ ¥…/1M`). Средняя цена взвешена по токенам: если запросы чата шли по разным моделям или по разным тарифным окнам, одна строка объединяет их с разными ставками, но сумма вкладов равна итоговой сумме по оценённым запросам.
- Детализация и вклады показаны в юанях; долларовый итог вверху рассчитан по официальному USD-прайсу. Токены вызовов без известного тарифа в детализацию не входят — об этом выводится отдельное примечание.
- Состояние сворачивания не сохраняется между перезагрузками. Кнопка раскрытия есть только при наличии данных о расходе.

## Скрыть и вернуть карточку

В меню **«Ещё»** в левой панели есть отдельный пункт **«Скрыть текущую стоимость» / «Показать текущую стоимость»**. Он управляет только этой карточкой. Выбор сохраняется в `localStorage` текущего интерфейса Harness под ключом `deepseek-pricing-widget.cost.visible` и переживает перезагрузку страницы. Если левая панель свёрнута в узкую полосу, меню «Ещё» недоступно: сначала разверните панель.

## Расчёт стоимости

Цены взяты из официальных прайс-листов DeepSeek (проверено 31 декабря 2026 года): [китайская страница](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) и [английская страница](https://api-docs.deepseek.com/quick_start/pricing). В плагине зашиты пиковые цены за 1 млн токенов; непиковая цена — ровно половина пиковой. Пиковые окна: понедельник–пятница 09:00–12:00 и 14:00–18:00 по пекинскому времени (UTC+8), кроме праздников КНР; остальное время, выходные и праздники КНР — дёшево.

| Модель | Валюта | Вход, кэш-попадание | Вход, кэш-промах | Выход |
| --- | --- | --- | --- | --- |
| `deepseek-flash` | CNY | 0,04 | 2 | 8 |
| `deepseek-flash` | USD | 0,006 | 0,30 | 1,20 |
| `deepseek-v4-pro` | CNY | 0,30 | 9 | 27 |
| `deepseek-v4-pro` | USD | 0,044 | 1,32 | 3,96 |

Пиковые значения; в дешёвое окно они вдвое меньше. Старые имена `deepseek-v4-flash` и `deepseek-v4-flash-vision-exp` считаются по тарифу `deepseek-flash`, как указано в документации DeepSeek. Для DeepSeek запись кэша не является отдельной статьёй: если провайдер сообщил `cacheWriteTokens`, такие токены считаются по цене промаха кэша. Reasoning-токены уже входят в output и повторно не начисляются.

Расчёт ведёт Host-половина плагина: проекция сессии `deepseekPricingCost` сворачивает журнал сессии и на каждой учтённой записи `assistant/message` / `assistant/attempt` с `usage` применяет модель ответа и тариф по времени записи. Правила замены потокового образца и закрытия попытки (повторы, `assistant/attempt` с `finish`) повторяют штатную проекцию `tokenUsage`, поэтому дубли не суммируются. Клиент получает уже готовый итог и не читает журнал сам.

Календарь праздников КНР в этом плагине содержит 2026–2027 годы и совпадает с календарём плагина «График тарифов». Начиная с 2028 года учитывается обычное расписание будней без будущих праздников. Для нового года нужно добавить периоды в `HOLIDAY_RANGES` и расширить `COVERED_YEARS` в `index.js` (и, если установлен, в плагине графика тарифов).

**Что не входит в оценку:**

- Это оценка по публичному прайс-листу, а не официальный счёт DeepSeek: скидки, бонусные балансы, подарочные купоны и изменения цен в будущем в ней не учитываются.
- В карточке — стоимость токенов текущего чата. Служебные вызовы вне потока ответов чата (например, автоматическая генерация заголовка) могут не отражаться в его usage и потому не входят в сумму.
- Для моделей, которых нет в таблице цен, показывается число токенов без денежной оценки. Суммы в ¥ и $ рассчитаны по соответствующим официальным прайс-листам, а не по текущему курсу обмена.
- Время тарификации берётся как время фиксации записи usage в журнале; запрос на границе окна может пересекать смену тарифа.

## Остаток на счету

Строка остатка показывает доступные деньги на счету DeepSeek:

- Если настроен DeepSeek API-ключ, Host-половина плагина получает баланс через `ctx.deepseekAuth` и официальный запрос `GET /user/balance` к API DeepSeek. Ключ остаётся на Host, в браузер передаётся только готовый список кошельков. Для веб-клиента плагин публикует защищённый owner-only маршрут `GET /api/deepseek-cost-widget/balance` (требуется живой Peer) и кэширует результат на 30 секунд.
- Если API-ключ недоступен, но выполнен вход в аккаунт DeepSeek, клиент берёт баланс через штатный сервис аккаунта (`remote.account.getBalance`).
- Для каждого кошелька берутся суммы пополненного и бонусного баланса. Если валют несколько, показываются обе (CNY и USD); нулевые кошельки скрываются, если есть ненулевые. Если все кошельки нулевые, показывается один нулевой остаток.
- Суммы форматируются с двумя знаками после запятой; положительные значения усекаются до копеек, положительные суммы меньше 0,01 показываются как `<¥0.01`, отрицательные — с минимальным показом `0.01`.
- Баланс обновляется при запуске виджета, при возврате фокуса/видимости окна, при изменении состояния аккаунта и раз в минуту. Он может отставать от биллинга DeepSeek до минуты.
- Если нет ни API-ключа, ни входа в аккаунт либо запрос не удался, показывается «Остаток: недоступен».

Запрос баланса — единственная сетевая операция плагина; расчёт стоимости чата остаётся полностью локальным по журналу сессии.

## Связь с плагином «График тарифов»

«Текущая стоимость» и «График тарифов» — два независимых плагина. Их можно включать, отключать и обновлять по отдельности.

Обе карточки размещаются на отдельном слое под панелью сессии. «Текущая стоимость» измеряет нижнюю границу и ширину панели, встаёт сразу под ней и публикует свою высоту в CSS-переменной `--dsh-cost-widget-offset`. «График тарифов» использует эту переменную, чтобы встать под карточкой стоимости; если плагин стоимости отключён или скрыт, график поднимается сразу под панель. При закрытии панели обе карточки скрываются.

## Установка и управление

Исходный код: [deepseek-cost-widget](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/deepseek-cost-widget) в репозитории [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins).

Чтобы установить плагин в DeepSeek Harness:

1. Откройте **Плагины → Добавить плагин**.
2. Вставьте Git-адрес пакета (репозиторий содержит несколько плагинов, поэтому нужен подкаталог):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-cost-widget
   ```

3. Нажмите **Установить** — пакет включится автоматически; если нет, включите его на странице **Плагины**.

Для воспроизводимой установки замените `master` на полный SHA коммита. DSH сохраняет копию пакета в профиле, поэтому для обновления удалите плагин на странице **Плагины** и установите его заново по спецификации с актуальным коммитом.

Плагин не требует дополнительных пакетов. Для расчёта стоимости используются только записи `usage`, модель и время запросов из журнала текущей сессии; переписка и содержимое сообщений в расчёте не используются. Остаток на счету запрашивается у DeepSeek по настроенному API-ключу или через вход в аккаунт; без сети или учётных данных строка остатка показывает «недоступен».

## Совместимость и проверка

- Harness: `^0.4.0-rc.2` (проверено на `0.4.0-rc.2`).
- Клиент: штатные слоты `shell.overlay` и `sidebar.panellist.actions`; сервисы `slots`, `locale`, `sessions`, `remote`, `remote:account`, `accountUi`; React поставляется Harness. Положение под панелью сессии определяется по её DOM-границе `[data-session-panel]`.
- Host: проекция `deepseekPricingCost` на сервисе `sessionProjections`, owner-only маршрут баланса и необязательные сервисы `webServer` и `deepseekAuth`; состояние — обычный JSON, без внешних зависимостей.
- Стили: цвета заданы только токенами темы `--dsw-alias-*`, поэтому карточка следует светлой и тёмной темам Harness.
- Автотесты: `node --test test/` (15 тестов расчёта стоимости, детализации, баланса и регистрации клиента). Если `node` не в PATH, используйте Node-совместимый `DSH_NODE_EXECUTABLE` из установленного Harness.

Структура пакета: `index.js` — Host-проекция стоимости; `client.js` — локализация, React-карточка и пункт меню; `cordis.patch.yml` — строка плагина; `locale/` — название и описание для менеджера плагинов; `icon.svg` — иконка; `test/` — автотесты.
