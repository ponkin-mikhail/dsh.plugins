'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const packageRoot = path.join(__dirname, '..');
const clientPath = path.join(packageRoot, 'client.js');

let definition;
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(value) {
        definition = value;
      }
    }
  }
};
vm.runInNewContext(fs.readFileSync(clientPath, 'utf8'), sandbox, { filename: clientPath });

const ReactStub = {
  createElement() {
    return null;
  },
  useState() {
    return [undefined, () => {}];
  },
  useEffect() {}
};

const plugin = definition.factory((name) => {
  if (name === 'react') return ReactStub;
  throw new Error('Unexpected Client module: ' + name);
});

const {
  BEIJING_OFFSET_MS,
  HOLIDAY_DAYS,
  COVERED_YEARS,
  getPricingState,
  formatCountdown,
  getLocalTimeZone,
  getLocalOffsetMinutes,
  formatUtcOffset,
  buildLocalSchedule,
  buildLocalScheduleForWeek,
  formatClock,
  formatRange,
  formatDayRange,
  VISIBILITY_STORAGE_KEY,
  SIDEBAR_FRAME_INSET,
  createVisibilityStore,
  createSidebarWidthStore
} = plugin.__testing;

/** UTC instant for a Beijing wall-clock date and time. */
function bj(year, month, day, hour, minute, second = 0, millisecond = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second, millisecond) - BEIJING_OFFSET_MS;
}

/** UTC instant for a wall-clock date and time at a fixed local offset. */
function localInstant(year, month, day, hour, minute, offsetMinutes) {
  return Date.UTC(year, month - 1, day, hour, minute) - offsetMinutes * 60000;
}

function summarizeSchedule(schedule) {
  return JSON.parse(JSON.stringify(schedule.groups.map((group) => ({
    startDay: group.startDay,
    endDay: group.endDay,
    peak: group.peak.map((interval) => [interval.start, interval.end]),
    cheap: group.cheap.map((interval) => [interval.start, interval.end])
  }))));
}

test('manifest declares the matching lazy Client factory and supported DSH range', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(definition.id, manifest.name);
  assert.equal(manifest.dsh.client.platform, 'web');
  assert.deepEqual(manifest.dsh.client.inject, [
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-sidebar',
    '@deepseek-ai/dsh-client-locale'
  ]);
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.2');
});

test('Client apply registers dictionaries, overlay card, and More-menu item', () => {
  const dictionaries = {};
  const effects = [];
  const registered = [];
  const fakeCtx = {
    effect(setup) {
      effects.push(setup());
    },
    locale: {
      register(namespace, locale, dictionary) {
        assert.equal(namespace, 'deepseek-pricing-widget');
        dictionaries[locale] = dictionary;
        return () => {
          delete dictionaries[locale];
        };
      },
      bind() {
        return (key) => dictionaries.ru[key] ?? dictionaries.en[key] ?? key;
      },
      subscribe() {
        return () => {};
      }
    },
    slots: {
      inject(name, callback) {
        return callback();
      },
      register(options, component) {
        registered.push({ options, component });
        return () => {};
      }
    }
  };

  plugin.apply(fakeCtx);

  assert.equal(dictionaries.en.statePeak, 'Peak');
  assert.equal(dictionaries.ru.statePeak, 'Дорого');
  assert.equal(dictionaries.ru.brand, 'График тарифов');
  assert.equal(dictionaries.en.brand, 'Tariff schedule');
  assert.equal(dictionaries.ru.untilOffPeak, 'До дешёвого');
  assert.equal(dictionaries.ru.scheduleTitle, 'Расписание');
  assert.equal(dictionaries.ru.localTime, 'Местное время');
  assert.equal(dictionaries.ru.day0, 'Пн');
  assert.equal(dictionaries.ru.day6, 'Вс');
  assert.equal(dictionaries.en.day0, 'Mon');
  assert.equal(dictionaries.ru.hideWidget, 'Скрыть график тарифов');
  assert.equal(dictionaries.ru.showWidget, 'Показать график тарифов');
  assert.equal(dictionaries.en.showWidget, 'Show tariff schedule');
  assert.equal(registered.length, 2);
  const byName = Object.fromEntries(registered.map((entry) => [entry.options.name, entry]));
  assert.deepEqual(Object.keys(byName).sort(), [
    'shell.overlay',
    'sidebar.panellist.actions'
  ]);
  assert.equal(byName['shell.overlay'].options.id, 'deepseek-pricing-widget');
  assert.equal(byName['shell.overlay'].options.order, -100);
  assert.equal(typeof byName['shell.overlay'].component, 'function');
  assert.equal(typeof byName['shell.overlay'].options.label(), 'string');
  assert.equal(byName['sidebar.panellist.actions'].options.id, 'deepseek-pricing-widget-visibility');
  assert.equal(byName['sidebar.panellist.actions'].options.order, 101);
  assert.equal(typeof byName['sidebar.panellist.actions'].component, 'function');

  for (const dispose of effects) dispose();
  assert.deepEqual(Object.keys(dictionaries), []);
});

test('visibility store restores the saved choice and publishes menu toggles', () => {
  assert.equal(VISIBILITY_STORAGE_KEY, 'deepseek-pricing-widget.visible');
  assert.equal(SIDEBAR_FRAME_INSET, 16);
  const storage = {
    data: { [VISIBILITY_STORAGE_KEY]: 'false' },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(this.data, key) ? this.data[key] : null;
    },
    setItem(key, value) {
      this.data[key] = String(value);
    }
  };
  const store = createVisibilityStore(storage);
  assert.equal(store.getSnapshot(), false);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });
  store.setVisible(false);
  assert.equal(notifications, 0);
  store.toggle();
  assert.equal(store.getSnapshot(), true);
  assert.equal(notifications, 1);
  assert.equal(storage.data[VISIBILITY_STORAGE_KEY], 'true');
  store.setVisible(true);
  assert.equal(notifications, 1);
  unsubscribe();
  store.toggle();
  assert.equal(notifications, 1);
  assert.equal(store.getSnapshot(), false);
});

test('visibility store defaults to visible and still toggles when storage is unavailable', () => {
  const noStorage = createVisibilityStore(null);
  assert.equal(noStorage.getSnapshot(), true);
  noStorage.toggle();
  assert.equal(noStorage.getSnapshot(), false);

  const throwingStorage = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('denied');
    }
  };
  const guarded = createVisibilityStore(throwingStorage);
  assert.equal(guarded.getSnapshot(), true);
  guarded.toggle();
  assert.equal(guarded.getSnapshot(), false);
});

test('sidebar width store rounds measurements, ignores duplicates, and cleans subscriptions', () => {
  const store = createSidebarWidthStore();
  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });
  assert.equal(store.getSnapshot(), 0);
  store.setWidth(248.4);
  assert.equal(store.getSnapshot(), 248);
  assert.equal(notifications, 1);
  store.setWidth(248.2);
  assert.equal(notifications, 1);
  store.setWidth(-10);
  assert.equal(store.getSnapshot(), 0);
  assert.equal(notifications, 2);
  store.setWidth(Number.NaN);
  assert.equal(notifications, 2);
  store.setWidth(420);
  assert.equal(store.getSnapshot(), 420);
  assert.equal(notifications, 3);
  unsubscribe();
  store.setWidth(300);
  assert.equal(store.getSnapshot(), 300);
  assert.equal(notifications, 3);
});

test('official 2026 and 2027 holiday periods produce 62 covered dates', () => {
  assert.deepEqual([...COVERED_YEARS], [2026, 2027]);
  assert.equal(HOLIDAY_DAYS.size, 33 + 29);
  assert.equal(BEIJING_OFFSET_MS, 8 * 60 * 60 * 1000);
});

test('current-time case: Wednesday 06:16 Beijing is off-peak until 09:00', () => {
  const state = getPricingState(bj(2026, 12, 30, 6, 16, 0));
  assert.equal(state.phase, 'offPeak');
  assert.equal(state.reason, 'offHours');
  assert.equal(state.nextChangeTo, 'peak');
  assert.equal(state.nextChangeAt, bj(2026, 12, 30, 9, 0, 0));
  assert.equal(state.coverage, true);
  assert.equal(state.beijingTime, '06:16');
});

test('morning and afternoon peak transitions are exact at the second boundary', () => {
  const beforeMorning = getPricingState(bj(2026, 12, 30, 8, 59, 59, 999));
  assert.equal(beforeMorning.phase, 'offPeak');
  assert.equal(beforeMorning.nextChangeAt, bj(2026, 12, 30, 9, 0, 0));

  const atMorning = getPricingState(bj(2026, 12, 30, 9, 0, 0));
  assert.equal(atMorning.phase, 'peak');
  assert.equal(atMorning.reason, 'peakHours');
  assert.equal(atMorning.nextChangeTo, 'offPeak');
  assert.equal(atMorning.nextChangeAt, bj(2026, 12, 30, 12, 0, 0));

  const beforeLunch = getPricingState(bj(2026, 12, 30, 11, 59, 59, 999));
  assert.equal(beforeLunch.phase, 'peak');
  assert.equal(beforeLunch.nextChangeAt, bj(2026, 12, 30, 12, 0, 0));

  const atLunch = getPricingState(bj(2026, 12, 30, 12, 0, 0));
  assert.equal(atLunch.phase, 'offPeak');
  assert.equal(atLunch.reason, 'offHours');
  assert.equal(atLunch.nextChangeAt, bj(2026, 12, 30, 14, 0, 0));

  const beforeAfternoonPeak = getPricingState(bj(2026, 12, 30, 13, 59, 59, 999));
  assert.equal(beforeAfternoonPeak.phase, 'offPeak');
  assert.equal(beforeAfternoonPeak.nextChangeAt, bj(2026, 12, 30, 14, 0, 0));

  const atAfternoonPeak = getPricingState(bj(2026, 12, 30, 14, 0, 0));
  assert.equal(atAfternoonPeak.phase, 'peak');
  assert.equal(atAfternoonPeak.nextChangeAt, bj(2026, 12, 30, 18, 0, 0));

  const beforeEvening = getPricingState(bj(2026, 12, 30, 17, 59, 59, 999));
  assert.equal(beforeEvening.phase, 'peak');
  assert.equal(beforeEvening.nextChangeAt, bj(2026, 12, 30, 18, 0, 0));

  const atEvening = getPricingState(bj(2026, 12, 30, 18, 0, 0));
  assert.equal(atEvening.phase, 'offPeak');
  assert.equal(atEvening.nextChangeAt, bj(2026, 12, 31, 9, 0, 0));
});

test('a normal weekday is peak only from 09:00–12:00 and 14:00–18:00 Beijing time', () => {
  for (let minute = 0; minute < 24 * 60; minute += 1) {
    const hour = Math.floor(minute / 60);
    const state = getPricingState(bj(2026, 12, 30, hour, minute % 60));
    const expectedPeak = (minute >= 9 * 60 && minute < 12 * 60) || (minute >= 14 * 60 && minute < 18 * 60);
    assert.equal(state.phase === 'peak', expectedPeak, 'minute ' + minute);
  }
});

test('Friday evening and the whole weekend count down to Monday 09:00', () => {
  const cases = [
    bj(2026, 12, 25, 18, 0, 1),
    bj(2026, 12, 26, 10, 0, 0),
    bj(2026, 12, 27, 23, 59, 59)
  ];
  for (const instant of cases) {
    const state = getPricingState(instant);
    assert.equal(state.phase, 'offPeak');
    assert.equal(state.nextChangeAt, bj(2026, 12, 28, 9, 0, 0));
    assert.equal(state.nextChangeTo, 'peak');
  }
  assert.equal(getPricingState(bj(2026, 12, 26, 10, 0, 0)).reason, 'weekend');
});

test('a designated weekend workday stays off-peak because DeepSeek bills by weekday', () => {
  const state = getPricingState(bj(2026, 1, 4, 10, 0, 0));
  assert.equal(state.phase, 'offPeak');
  assert.equal(state.reason, 'weekend');
  assert.equal(state.nextChangeAt, bj(2026, 1, 5, 9, 0, 0));
});

test('Chinese public holidays are off-peak all day and are distinguished from weekends', () => {
  const cases = [
    { instant: bj(2026, 9, 25, 10, 0, 0), expectedNextPeak: bj(2026, 9, 28, 9, 0, 0) }, // Mid-Autumn, Friday
    { instant: bj(2027, 1, 1, 10, 0, 0), expectedNextPeak: bj(2027, 1, 4, 9, 0, 0) }, // New Year, Friday
    { instant: bj(2027, 2, 5, 10, 0, 0), expectedNextPeak: bj(2027, 2, 15, 9, 0, 0) }, // Spring Festival, Friday
    { instant: bj(2027, 5, 4, 15, 0, 0), expectedNextPeak: bj(2027, 5, 6, 9, 0, 0) }, // Labour Day, Tuesday
    { instant: bj(2027, 10, 7, 16, 0, 0), expectedNextPeak: bj(2027, 10, 8, 9, 0, 0) } // National Day, Thursday
  ];
  for (const { instant, expectedNextPeak } of cases) {
    const state = getPricingState(instant);
    assert.equal(state.phase, 'offPeak');
    assert.equal(state.reason, 'holiday');
    assert.equal(state.nextChangeAt, expectedNextPeak);
  }
});

test('holiday coverage is explicit for dates outside the packaged 2026–2027 calendar', () => {
  assert.equal(getPricingState(bj(2026, 12, 31, 10, 0, 0)).coverage, true);
  assert.equal(getPricingState(bj(2027, 12, 31, 10, 0, 0)).coverage, true);
  // The countdown target is already in an uncovered year.
  const yearBoundary = getPricingState(bj(2027, 12, 31, 18, 0, 0));
  assert.equal(yearBoundary.phase, 'offPeak');
  assert.equal(yearBoundary.nextChangeAt, bj(2028, 1, 3, 9, 0, 0));
  assert.equal(yearBoundary.coverage, false);
  const outside = getPricingState(bj(2028, 1, 3, 10, 0, 0));
  assert.equal(outside.coverage, false);
  assert.equal(outside.beijingYear, 2028);
  // Deliberate documented fallback: no holidays are guessed for uncovered years.
  assert.equal(outside.phase, 'peak');
});

test('countdown formatting rounds up partial seconds and includes days when needed', () => {
  assert.equal(formatCountdown(0, 'д'), '00:00:00');
  assert.equal(formatCountdown(1, 'д'), '00:00:01');
  assert.equal(formatCountdown(999, 'д'), '00:00:01');
  assert.equal(formatCountdown(1000, 'д'), '00:00:01');
  assert.equal(formatCountdown(61000, 'д'), '00:01:01');
  assert.equal(formatCountdown(3600000, 'д'), '01:00:00');
  assert.equal(formatCountdown(86400000, 'д'), '1 д 00:00:00');
  assert.equal(formatCountdown(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000, 'д'), '2 д 03:04:05');
  assert.equal(formatCountdown(86400000, 'd'), '1 d 00:00:00');
});

test('a peak countdown is at most four hours and ends at the next off-peak boundary', () => {
  for (const [hour, minute] of [[9, 0], [10, 30], [11, 59], [14, 0], [16, 45], [17, 59]]) {
    const now = bj(2026, 12, 30, hour, minute);
    const state = getPricingState(now);
    assert.equal(state.phase, 'peak');
    const remaining = state.nextChangeAt - now;
    assert.ok(remaining > 0 && remaining <= 4 * 60 * 60 * 1000);
    assert.equal(getPricingState(state.nextChangeAt).phase, 'offPeak');
  }
});

test('UTC offsets are formatted with sign, hours, and minutes', () => {
  assert.equal(formatUtcOffset(0), 'UTC+00:00');
  assert.equal(formatUtcOffset(180), 'UTC+03:00');
  assert.equal(formatUtcOffset(330), 'UTC+05:30');
  assert.equal(formatUtcOffset(345), 'UTC+05:45');
  assert.equal(formatUtcOffset(840), 'UTC+14:00');
  assert.equal(formatUtcOffset(-300), 'UTC\u221205:00');
  assert.equal(formatUtcOffset(-720), 'UTC\u221212:00');
});

test('IANA zones supply live UTC offsets, including daylight saving and fractional hours', () => {
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'Europe/Moscow'), 180);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-07-01T13:00:00Z'), 'Europe/Moscow'), 180);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'America/New_York'), -300);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-07-01T13:00:00Z'), 'America/New_York'), -240);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'Asia/Kolkata'), 330);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'Asia/Kathmandu'), 345);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'Pacific/Kiritimati'), 840);
  assert.equal(getLocalOffsetMinutes(Date.parse('2026-12-30T13:00:00Z'), 'Etc/GMT+12'), -720);
  const detected = getLocalTimeZone();
  assert.equal(typeof detected, 'string');
  assert.ok(detected.length > 0);
  assert.equal(Number.isInteger(getLocalOffsetMinutes(Date.now(), detected)), true);
});

test('Moscow local schedule is peak 04:00–07:00 and 09:00–13:00 on weekdays', () => {
  const schedule = buildLocalSchedule(180);
  assert.equal(schedule.offsetMinutes, 180);
  assert.equal(schedule.offsetLabel, 'UTC+03:00');
  assert.deepEqual(summarizeSchedule(schedule), [
    {
      startDay: 0,
      endDay: 4,
      peak: [[240, 420], [540, 780]],
      cheap: [[0, 240], [420, 540], [780, 1440]]
    },
    {
      startDay: 5,
      endDay: 6,
      peak: [],
      cheap: [[0, 1440]]
    }
  ]);
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(390), '06:30');
  assert.equal(formatClock(405), '06:45');
  assert.equal(formatClock(1440), '24:00');
  assert.equal(formatRange({ start: 240, end: 420 }), '04:00–07:00');
  const words = {
    day0: 'Пн',
    day4: 'Пт',
    day5: 'Сб',
    day6: 'Вс'
  };
  const translate = (key) => words[key];
  assert.equal(formatDayRange(0, 4, translate), 'Пн–Пт');
  assert.equal(formatDayRange(5, 6, translate), 'Сб–Вс');
  assert.equal(formatDayRange(6, 6, translate), 'Вс');
});

test('half-hour and quarter-hour zones use exact local minute boundaries', () => {
  assert.deepEqual(summarizeSchedule(buildLocalSchedule(330)), [
    {
      startDay: 0,
      endDay: 4,
      peak: [[390, 570], [690, 930]],
      cheap: [[0, 390], [570, 690], [930, 1440]]
    },
    { startDay: 5, endDay: 6, peak: [], cheap: [[0, 1440]] }
  ]);
  assert.deepEqual(summarizeSchedule(buildLocalSchedule(345)), [
    {
      startDay: 0,
      endDay: 4,
      peak: [[405, 585], [705, 945]],
      cheap: [[0, 405], [585, 705], [945, 1440]]
    },
    { startDay: 5, endDay: 6, peak: [], cheap: [[0, 1440]] }
  ]);
  const india = buildLocalSchedule(330);
  assert.equal(formatRange(india.groups[0].peak[0]), '06:30–09:30');
  const nepal = buildLocalSchedule(345);
  assert.equal(formatRange(nepal.groups[0].peak[0]), '06:45–09:45');
});

test('western zones shift peak days and split windows that cross local midnight', () => {
  assert.deepEqual(summarizeSchedule(buildLocalSchedule(-300)), [
    {
      startDay: 0,
      endDay: 3,
      peak: [[60, 300], [1200, 1380]],
      cheap: [[0, 60], [300, 1200], [1380, 1440]]
    },
    { startDay: 4, endDay: 4, peak: [[60, 300]], cheap: [[0, 60], [300, 1440]] },
    { startDay: 5, endDay: 5, peak: [], cheap: [[0, 1440]] },
    { startDay: 6, endDay: 6, peak: [[1200, 1380]], cheap: [[0, 1200], [1380, 1440]] }
  ]);
  assert.deepEqual(summarizeSchedule(buildLocalSchedule(-720)), [
    {
      startDay: 0,
      endDay: 3,
      peak: [[780, 960], [1080, 1320]],
      cheap: [[0, 780], [960, 1080], [1320, 1440]]
    },
    { startDay: 4, endDay: 5, peak: [], cheap: [[0, 1440]] },
    {
      startDay: 6,
      endDay: 6,
      peak: [[780, 960], [1080, 1320]],
      cheap: [[0, 780], [960, 1080], [1320, 1440]]
    }
  ]);
});

test('eastern zones keep the weekday order and an afternoon window may end at 24:00', () => {
  assert.deepEqual(summarizeSchedule(buildLocalSchedule(840)), [
    {
      startDay: 0,
      endDay: 4,
      peak: [[900, 1080], [1200, 1440]],
      cheap: [[0, 900], [1080, 1200]]
    },
    { startDay: 5, endDay: 6, peak: [], cheap: [[0, 1440]] }
  ]);
  const kiritimati = buildLocalSchedule(840);
  assert.equal(formatRange(kiritimati.groups[0].peak[1]), '20:00–24:00');
});

test('the current local week uses the UTC offset in force on each day across DST', () => {
  // New York switches from EST (UTC−5) to EDT (UTC−4) on Sunday 2027-03-14.
  const beforeTransition = buildLocalScheduleForWeek(Date.parse('2027-03-10T17:00:00Z'), 'America/New_York');
  assert.equal(beforeTransition.offsetMinutes, -300);
  assert.equal(beforeTransition.offsetLabel, 'UTC\u221205:00');
  assert.deepEqual(summarizeSchedule(beforeTransition), [
    {
      startDay: 0,
      endDay: 3,
      peak: [[60, 300], [1200, 1380]],
      cheap: [[0, 60], [300, 1200], [1380, 1440]]
    },
    { startDay: 4, endDay: 4, peak: [[60, 300]], cheap: [[0, 60], [300, 1440]] },
    { startDay: 5, endDay: 5, peak: [], cheap: [[0, 1440]] },
    { startDay: 6, endDay: 6, peak: [[1260, 1440]], cheap: [[0, 1260]] }
  ]);

  // The following week is entirely on EDT.
  const afterTransition = buildLocalScheduleForWeek(Date.parse('2027-03-17T12:00:00Z'), 'America/New_York');
  assert.equal(afterTransition.offsetMinutes, -240);
  assert.equal(afterTransition.offsetLabel, 'UTC\u221204:00');
  assert.deepEqual(summarizeSchedule(afterTransition), [
    {
      startDay: 0,
      endDay: 3,
      peak: [[120, 360], [1260, 1440]],
      cheap: [[0, 120], [360, 1260]]
    },
    { startDay: 4, endDay: 4, peak: [[120, 360]], cheap: [[0, 120], [360, 1440]] },
    { startDay: 5, endDay: 5, peak: [], cheap: [[0, 1440]] },
    { startDay: 6, endDay: 6, peak: [[1260, 1440]], cheap: [[0, 1260]] }
  ]);
});

test('the timezone-aware week builder matches the fixed-offset Moscow schedule', () => {
  const now = localInstant(2026, 12, 30, 8, 1, 180);
  const zoned = buildLocalScheduleForWeek(now, 'Europe/Moscow');
  assert.equal(zoned.offsetMinutes, 180);
  assert.equal(zoned.offsetLabel, 'UTC+03:00');
  assert.deepEqual(summarizeSchedule(zoned), summarizeSchedule(buildLocalSchedule(180)));
});

test('Moscow schedule and live tariff agree at every sampled minute of a regular week', () => {
  const schedule = buildLocalSchedule(180);
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const localDay = 21 + dayOffset; // Monday 2026-12-21 through Sunday 2026-12-27
    for (let minute = 0; minute < 1440; minute += 15) {
      const hour = Math.floor(minute / 60);
      const instant = localInstant(2026, 12, localDay, hour, minute % 60, 180);
      const expectedPeak = schedule.groups
        .filter((group) => dayOffset >= group.startDay && dayOffset <= group.endDay)
        .some((group) => group.peak.some((interval) => minute >= interval.start && minute < interval.end));
      assert.equal(
        getPricingState(instant).phase === 'peak',
        expectedPeak,
        'local day offset ' + dayOffset + ', minute ' + minute
      );
    }
  }
});

test('Moscow lunch break counts down to the local 09:00 peak start', () => {
  const instant = localInstant(2026, 12, 30, 8, 1, 180);
  const state = getPricingState(instant);
  assert.equal(state.phase, 'offPeak');
  assert.equal(state.reason, 'offHours');
  assert.equal(new Date(state.nextChangeAt + 180 * 60000).toISOString().slice(11, 16), '09:00');
  const schedule = buildLocalSchedule(180);
  const wednesday = schedule.groups.find((group) => group.startDay <= 2 && group.endDay >= 2);
  const lunch = wednesday.cheap.find((interval) => 8 * 60 >= interval.start && 8 * 60 < interval.end);
  assert.equal(lunch.start, 420);
  assert.equal(lunch.end, 540);
});
