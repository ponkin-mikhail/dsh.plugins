<a id="english"></a>

# Tariff schedule for DeepSeek Harness

[English](#english) · [Русский](#russian)

A standalone plugin with a compact widget placed **below the Session panel** — outside it, right under its bottom edge. It shows whether DeepSeek currently has peak or off-peak pricing, counts down to the next tariff change, and displays the schedule in the local time zone.

The **Current cost** card comes from a separate plugin, `@local/deepseek-cost-widget`. If it is installed, its card comes first directly below the panel, and the tariff schedule sits right below it.

## What you see

- **Peak** (amber indicator) — the peak tariff is currently in effect. The **Until off-peak** line shows how long until the discounted window starts.
- **Off-peak** (green indicator) — the discounted tariff is currently in effect. The **Until peak** line shows how long the off-peak window will still last.
- The countdown runs to the second and updates automatically, even after the computer sleeps or the system time changes.
- When collapsed, the arrow button points up; when expanded, it points down.
- Intervals longer than a day include the number of days, for example `1 d 23:59:59`.
- Below the countdown is the schedule of peak and off-peak intervals in the computer's time zone. The arrow button collapses it to a compact card and expands it back.
- The card's width matches the width of the left panel and updates with it. When the panel is collapsed into a narrow strip, the widget is temporarily hidden and returns when the panel is expanded.
- The card does not intercept clicks and does not interfere with the interface underneath it; only the schedule collapse button is clickable.

The widget text is localized through Harness's stock localization service: Russian and English. When the interface language is switched, the card updates without a reload.

## Hide and restore the tariff schedule

In the **More** menu in the left panel there is a **Hide tariff schedule** item. After clicking it, the card disappears and the same item changes to **Show tariff schedule**, which brings the display back. The choice is saved in the current Harness UI's `localStorage` under the key `deepseek-pricing-widget.visible`, so it survives a page reload. If the left panel is collapsed into a narrow strip, the More menu is unavailable: expand the panel first, then restore the tariff schedule.

## DeepSeek schedule

The calculation uses Beijing time (UTC+8, no daylight saving time):

| When in Beijing | Tariff |
| --- | --- |
| Monday–Friday, 09:00–12:00 and 14:00–18:00, except PRC holidays | Peak |
| Monday–Friday before 09:00, 12:00–14:00, after 18:00 | Off-peak (half the peak price) |
| Saturday and Sunday, and PRC holidays | Off-peak all day |

Window boundaries are strict: at 09:00:00 it is already peak, at 12:00:00 it is already off-peak. Weekends designated as working days are still considered off-peak, because the tariff is tied to the day of the week, not to the work calendar.

### Schedule in local time

The card automatically converts Beijing windows into the system's time zone and shows the schedule for the current local week (Monday–Sunday) and the active UTC offset, for example **“Local time · UTC+03:00”**. For Moscow the schedule looks like this:

| Days | Peak | Off-peak |
| --- | --- | --- |
| Mon–Fri | 04:00–07:00, 09:00–13:00 | 00:00–04:00, 07:00–09:00, 13:00–24:00 |
| Sat–Sun | none | all day |

Fractional offsets (for example UTC+05:30 and UTC+05:45) and zones where Beijing windows fall on the neighbouring local day or cross local midnight are supported. For zones with daylight saving time, each day of the current week is calculated with the actual offset for that day: days before and after the clock change show the correct local windows, and the heading shows the offset currently in effect. PRC holidays, as in the main calculation, are off-peak all day.

### PRC holidays

The plugin includes the official holiday periods from State Council of the PRC decrees:

- [2026, 国办发明电〔2025〕7号](https://www.gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html);
- [2027, 国办发明电〔2026〕10号](https://www.gov.cn/zhengce/content/202611/content_7085101.htm).

Holiday periods: New Year, Spring Festival, Qingming, Labor Day, Dragon Boat Festival, Mid-Autumn Festival, and National Day.

**Limitation:** the holiday calendar contains only 2026 and 2027. Starting in 2028 the widget will continue to treat Friday as a working day and Saturday and Sunday as weekends, but will not guess future PRC holidays; this is also noted in the card's accessible description. To add a new year, add the official periods to `HOLIDAY_RANGES` in `client.js` (and in the cost plugin's `index.js`, if installed) and extend `COVERED_YEARS`.

Current pricing terms: [DeepSeek — models and prices](https://api-docs.deepseek.com/zh-cn/quick_start/pricing).

## Installation and management

Source code: [deepseek-pricing-widget](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/deepseek-pricing-widget) in the [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins) repository.

To install the plugin in DeepSeek Harness:

1. Open **Plugins → Add plugin**.
2. Paste the Git address of the package (the repository contains several plugins, so the subdirectory is required):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-pricing-widget
   ```

3. Select **Install** — the package enables itself automatically; if it stays off, turn it on on the **Plugins** page.

The second widget (Current cost) is installed separately from the same repository: `git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-cost-widget`. For a reproducible install, replace `master` with a full commit SHA. DSH keeps a copy of the package in the profile, so to update, remove the plugin on the **Plugins** page and install it again using the spec with the current commit.

The plugin requires no network, API keys, or extra packages. It makes no requests to DeepSeek and does not read conversations: the calculation uses only the local clock and the built-in calendar. The card appears below the Session panel; if the panel is closed, it is hidden with it and follows the panel's bottom edge when the panel changes height.

## Compatibility and verification

- Harness: `^0.4.0-rc.2` (verified on `0.4.0-rc.2`).
- Client: stock slots `shell.overlay` and `sidebar.panellist.actions`; services `slots` and `locale`; React is provided by Harness. Positioning below the Session panel is determined from its DOM boundary `[data-session-panel]`.
- Styles: colors are set only through the `--dsw-alias-*` theme tokens, so the card follows Harness's light and dark themes.
- Automated tests: `node --test test/` (25 tests: pricing windows, second boundaries, weekends, holidays, shifts, countdown format, local time zones, daylight-saving transition weeks, fractional offsets, slots, panel width, visibility persistence, and dictionaries). If `node` is not in PATH, use the Node-compatible `DSH_NODE_EXECUTABLE` from the installed Harness.

Package layout: `index.js` — empty Host half; `client.js` — tariff calculation, localization, React card; `cordis.patch.yml` — plugin row; `locale/` — title and description for the Plugin Manager; `icon.svg` — original icon; `test/` — automated tests.

---

<a id="russian"></a>

# График тарифов для DeepSeek Harness

[English](#english) · [Русский](#russian)

Отдельный плагин с компактным виджетом, который располагается **под панелью сессии** — вне её, сразу под нижней границей. Он показывает, действует ли сейчас у DeepSeek дорогой или дешёвый тариф, ведёт обратный отсчёт до следующей смены тарифа и выводит расписание в местном часовом поясе.

Карточка «Текущая стоимость» поставляется отдельным плагином `@local/deepseek-cost-widget`. Если он установлен, его карточка идёт первой сразу под панелью, а график тарифов — прямо под ней.

## Что видно на экране

- **Дорого** (янтарный индикатор) — сейчас действует пиковый тариф. Строка **«До дешёвого»** показывает, через сколько начнётся окно со скидкой.
- **Дёшево** (зелёный индикатор) — сейчас действует тариф со скидкой. Строка **«До дорогого»** показывает, сколько ещё продлится дешёвое окно.
- Отсчёт идёт до секунды и обновляется автоматически, даже после сна компьютера или смены системного времени.
- В свёрнутом состоянии кнопка-стрелка направлена вверх, в развёрнутом — вниз.
- Для интервалов длиннее суток добавляется количество дней, например `1 д 23:59:59`.
- Под отсчётом находится расписание дорогих и дешёвых интервалов в часовом поясе компьютера. Кнопка со стрелкой сворачивает его до компактной карточки и разворачивает обратно.
- Ширина карточки совпадает с шириной левой панели и обновляется вместе с ней. Когда панель свёрнута в узкую полосу, виджет временно скрывается и возвращается при разворачивании.
- Карточка не перехватывает клики и не мешает работе с интерфейсом под ней; нажимается только кнопка сворачивания расписания.

Текст виджета локализован через штатный сервис локализации Harness: русский и английский языки. При переключении языка интерфейса карточка обновляется без перезагрузки.

## Скрыть и вернуть график тарифов

В меню **«Ещё»** в левой панели есть пункт **«Скрыть график тарифов»**. После нажатия карточка исчезает, а этот же пункт меняется на **«Показать график тарифов»** — через него отображение возвращается. Выбор сохраняется в `localStorage` текущего интерфейса Harness под ключом `deepseek-pricing-widget.visible`, поэтому переживает перезагрузку страницы. Если левая панель свёрнута в узкую полосу, меню «Ещё» недоступно: сначала разверните панель, затем верните график тарифов.

## Расписание DeepSeek

Расчёт идёт по пекинскому времени (UTC+8, без перехода на летнее время):

| Когда в Пекине | Тариф |
| --- | --- |
| Понедельник–пятница, 09:00–12:00 и 14:00–18:00, кроме праздников КНР | Дорогой (пиковый) |
| Понедельник–пятница до 09:00, 12:00–14:00, после 18:00 | Дешёвый (вдвое ниже пикового) |
| Суббота и воскресенье, а также праздники КНР | Дешёвый весь день |

Границы окна учитываются строго: в 09:00:00 уже дорого, в 12:00:00 уже дёшево. Выходные дни, назначенные рабочими, всё равно считаются дешёвыми, потому что тариф привязан к дню недели, а не к рабочему графику.

### Расписание в местном времени

Карточка автоматически переводит пекинские окна в часовой пояс системы и показывает расписание на текущую местную неделю (понедельник–воскресенье) и действующее смещение UTC, например **«Местное время · UTC+03:00»**. Для Москвы расписание выглядит так:

| Дни | Дорого | Дёшево |
| --- | --- | --- |
| Пн–Пт | 04:00–07:00, 09:00–13:00 | 00:00–04:00, 07:00–09:00, 13:00–24:00 |
| Сб–Вс | нет | весь день |

Поддерживаются дробные смещения (например, UTC+05:30 и UTC+05:45) и пояса, где пекинские окна попадают на соседний местный день или пересекают местную полночь. Для поясов с переходом на летнее время каждый день текущей недели рассчитывается с фактическим смещением на этот день: дни до и после перевода часов показывают правильные местные окна, а в заголовке отображается смещение, действующее сейчас. Праздники КНР, как и в основном расчёте, считаются дешёвыми весь день.

### Праздники КНР

В плагин включены официальные периоды выходных дней из постановлений Госсовета КНР:

- [2026 год, 国办发明电〔2025〕7号](https://www.gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html);
- [2027 год, 国办发明电〔2026〕10号](https://www.gov.cn/zhengce/content/202611/content_7085101.htm).

Праздничные периоды: Новый год, Праздник весны, Цинмин, День труда, Дуаньу, Праздник середины осени и Национальный день.

**Ограничение:** календарь праздников содержит только 2026 и 2027 годы. Начиная с 2028 года виджет продолжит считать пятницу рабочим днём, субботу и воскресенье — выходными, но не будет угадывать будущие праздники КНР; это также отмечено в доступном описании карточки. Для нового года нужно добавить официальные периоды в `HOLIDAY_RANGES` в `client.js` (и в `index.js` плагина стоимости, если он установлен) и расширить `COVERED_YEARS`.

Актуальные условия тарификации: [DeepSeek — модели и цены](https://api-docs.deepseek.com/zh-cn/quick_start/pricing).

## Установка и управление

Исходный код: [deepseek-pricing-widget](https://github.com/ponkin-mikhail/dsh.plugins/tree/master/deepseek-pricing-widget) в репозитории [ponkin-mikhail/dsh.plugins](https://github.com/ponkin-mikhail/dsh.plugins).

Чтобы установить плагин в DeepSeek Harness:

1. Откройте **Плагины → Добавить плагин**.
2. Вставьте Git-адрес пакета (репозиторий содержит несколько плагинов, поэтому нужен подкаталог):

   ```
   git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-pricing-widget
   ```

3. Нажмите **Установить** — пакет включится автоматически; если нет, включите его на странице **Плагины**.

Второй виджет («Текущая стоимость») ставится отдельно из того же репозитория: `git+https://github.com/ponkin-mikhail/dsh.plugins.git#master&path:/deepseek-cost-widget`. Для воспроизводимой установки замените `master` на полный SHA коммита. DSH сохраняет копию пакета в профиле, поэтому для обновления удалите плагин на странице **Плагины** и установите его заново по спецификации с актуальным коммитом.

Плагин не требует сети, ключей API или дополнительных пакетов. Он не совершает запросов к DeepSeek и не читает переписку: для расчёта используются только локальные часы и встроенный календарь. Карточка показывается под панелью сессии; если панель закрыта, она скрыта вместе с ней и следует за нижней границей панели при изменении её высоты.

## Совместимость и проверка

- Harness: `^0.4.0-rc.2` (проверено на `0.4.0-rc.2`).
- Клиент: штатные слоты `shell.overlay` и `sidebar.panellist.actions`; сервисы `slots` и `locale`; React поставляется Harness. Положение под панелью сессии определяется по её DOM-границе `[data-session-panel]`.
- Стили: цвета заданы только токенами темы `--dsw-alias-*`, поэтому карточка следует светлой и тёмной темам Harness.
- Автотесты: `node --test test/` (25 тестов: окна тарификации, границы секунд, выходные, праздники, переносы, формат отсчёта, местные часовые пояса, недели перехода на летнее время, дробные смещения, слоты, ширина панели, сохранение видимости и словари). Если `node` не в PATH, используйте Node-совместимый `DSH_NODE_EXECUTABLE` из установленного Harness.

Структура пакета: `index.js` — пустая Host-половина; `client.js` — расчёт тарифа, локализация, React-карточка; `cordis.patch.yml` — строка плагина; `locale/` — название и описание для менеджера плагинов; `icon.svg` — оригинальная иконка; `test/` — автотесты.
