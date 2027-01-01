window.__ModuleLoader__.load({
  id: '@local/deepseek-pricing-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'deepseek-pricing-widget';
    const DAY_MS = 24 * 60 * 60 * 1000;
    const HOUR_MS = 60 * 60 * 1000;
    const BEIJING_OFFSET_MS = 8 * HOUR_MS;
    const PEAK_WINDOWS = [[9, 12], [14, 18]];
    const DAY_MINUTES = 24 * 60;
    const WEEK_MINUTES = 7 * DAY_MINUTES;
    const ZONED_FORMATTERS = new Map();

    // DeepSeek bills by Beijing time (UTC+8, no daylight saving).
    // These are the official public-holiday periods from the State Council
    // notices for 2026 (国办发明电〔2025〕7号) and 2027 (国办发明电〔2026〕10号).
    const COVERED_YEARS = new Set([2026, 2027]);
    const HOLIDAY_RANGES = [
      { from: '2026-01-01', to: '2026-01-03' }, // New Year
      { from: '2026-02-15', to: '2026-02-23' }, // Spring Festival
      { from: '2026-04-04', to: '2026-04-06' }, // Qingming
      { from: '2026-05-01', to: '2026-05-05' }, // Labour Day
      { from: '2026-06-19', to: '2026-06-21' }, // Dragon Boat
      { from: '2026-09-25', to: '2026-09-27' }, // Mid-Autumn
      { from: '2026-10-01', to: '2026-10-07' }, // National Day
      { from: '2027-01-01', to: '2027-01-03' }, // New Year
      { from: '2027-02-05', to: '2027-02-13' }, // Spring Festival
      { from: '2027-04-03', to: '2027-04-05' }, // Qingming
      { from: '2027-05-01', to: '2027-05-05' }, // Labour Day
      { from: '2027-06-09', to: '2027-06-09' }, // Dragon Boat
      { from: '2027-09-15', to: '2027-09-15' }, // Mid-Autumn
      { from: '2027-10-01', to: '2027-10-07' } // National Day
    ];

    function pad(value) {
      return String(value).padStart(2, '0');
    }

    function dateKeyToUtcMs(key) {
      const [year, month, day] = key.split('-').map(Number);
      return Date.UTC(year, month - 1, day);
    }

    const HOLIDAY_DAYS = new Set();
    for (const range of HOLIDAY_RANGES) {
      const end = dateKeyToUtcMs(range.to);
      for (let day = dateKeyToUtcMs(range.from); day <= end; day += DAY_MS) {
        HOLIDAY_DAYS.add(day);
      }
    }

    function beijingParts(nowMs) {
      const date = new Date(nowMs + BEIJING_OFFSET_MS);
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth();
      const dayOfMonth = date.getUTCDate();
      const hours = date.getUTCHours();
      const minutes = date.getUTCMinutes();
      const seconds = date.getUTCSeconds();
      return {
        year,
        month,
        dayOfMonth,
        dayKey: Date.UTC(year, month, dayOfMonth),
        weekday: date.getUTCDay(),
        hours,
        minutes,
        seconds,
        minutesOfDay: hours * 60 + minutes
      };
    }

    function isHoliday(dayKey) {
      return HOLIDAY_DAYS.has(dayKey);
    }

    function isPeakDay(dayKey) {
      const weekday = new Date(dayKey).getUTCDay();
      return weekday >= 1 && weekday <= 5 && !isHoliday(dayKey);
    }

    function isPeakMinute(minutesOfDay) {
      for (const [startHour, endHour] of PEAK_WINDOWS) {
        if (minutesOfDay >= startHour * 60 && minutesOfDay < endHour * 60) return true;
      }
      return false;
    }

    /** First 09:00 or 14:00 Beijing peak window strictly after nowMs. */
    function findNextPeakStart(nowMs) {
      let dayKey = beijingParts(nowMs).dayKey;
      for (let offset = 0; offset < 3700; offset += 1, dayKey += DAY_MS) {
        if (!isPeakDay(dayKey)) continue;
        const beijingMidnightMs = dayKey - BEIJING_OFFSET_MS;
        for (const [startHour] of PEAK_WINDOWS) {
          const startMs = beijingMidnightMs + startHour * HOUR_MS;
          if (startMs > nowMs) return startMs;
        }
      }
      // A year-long search cannot fail for this weekly schedule.
      return nowMs + DAY_MS;
    }

    function getPricingState(nowMs) {
      const parts = beijingParts(nowMs);
      const holiday = isHoliday(parts.dayKey);
      const weekend = parts.weekday === 0 || parts.weekday === 6;
      const peak = isPeakDay(parts.dayKey) && isPeakMinute(parts.minutesOfDay);

      let nextChangeAt;
      if (peak) {
        const beijingMidnightMs = parts.dayKey - BEIJING_OFFSET_MS;
        nextChangeAt = beijingMidnightMs + (parts.minutesOfDay < 12 * 60 ? 12 : 18) * HOUR_MS;
      } else {
        nextChangeAt = findNextPeakStart(nowMs);
      }
      const nextChangeYear = beijingParts(nextChangeAt).year;

      let reason;
      if (peak) reason = 'peakHours';
      else if (holiday) reason = 'holiday';
      else if (weekend) reason = 'weekend';
      else reason = 'offHours';

      return {
        phase: peak ? 'peak' : 'offPeak',
        reason,
        nextChangeAt,
        nextChangeTo: peak ? 'offPeak' : 'peak',
        coverage: COVERED_YEARS.has(parts.year) && COVERED_YEARS.has(nextChangeYear),
        beijingYear: parts.year,
        beijingTime: pad(parts.hours) + ':' + pad(parts.minutes)
      };
    }

    function formatCountdown(remainingMs, dayUnit) {
      let totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
      const days = Math.floor(totalSeconds / 86400);
      totalSeconds -= days * 86400;
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const clock = pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
      return days > 0 ? days + ' ' + dayUnit + ' ' + clock : clock;
    }

    function getLocalTimeZone() {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      } catch {
        return 'UTC';
      }
    }

    function getZonedParts(instantMs, timeZone) {
      const zone = timeZone || getLocalTimeZone();
      let formatter = ZONED_FORMATTERS.get(zone);
      if (!formatter) {
        try {
          formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: zone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
          });
        } catch {
          return null;
        }
        ZONED_FORMATTERS.set(zone, formatter);
      }
      const raw = {};
      for (const part of formatter.formatToParts(new Date(instantMs))) {
        if (part.type !== 'literal') raw[part.type] = Number(part.value);
      }
      const dayKey = Date.UTC(raw.year, raw.month - 1, raw.day);
      return {
        year: raw.year,
        month: raw.month,
        day: raw.day,
        hour: raw.hour,
        minute: raw.minute,
        second: raw.second,
        dayKey,
        weekday: new Date(dayKey).getUTCDay()
      };
    }

    /** Current offset of an IANA time zone, in minutes east of UTC. */
    function getLocalOffsetMinutes(nowMs, timeZone) {
      const parts = getZonedParts(nowMs, timeZone);
      if (!parts) return 0;
      const localAsUtc = Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
        parts.second
      );
      return Math.round((localAsUtc - Math.floor(nowMs / 1000) * 1000) / 60000);
    }

    function formatUtcOffset(offsetMinutes) {
      const sign = offsetMinutes >= 0 ? '+' : '−';
      const absolute = Math.abs(offsetMinutes);
      return 'UTC' + sign + pad(Math.floor(absolute / 60)) + ':' + pad(absolute % 60);
    }

    function mergeIntervals(intervals) {
      const sorted = intervals
        .map((interval) => ({ start: interval.start, end: interval.end }))
        .sort((left, right) => left.start - right.start);
      const merged = [];
      for (const interval of sorted) {
        const previous = merged[merged.length - 1];
        if (previous && interval.start <= previous.end) {
          previous.end = Math.max(previous.end, interval.end);
        } else {
          merged.push(interval);
        }
      }
      return merged;
    }

    function complementIntervals(peakIntervals) {
      const cheap = [];
      let cursor = 0;
      for (const interval of peakIntervals) {
        if (interval.start > cursor) cheap.push({ start: cursor, end: interval.start });
        cursor = Math.max(cursor, interval.end);
      }
      if (cursor < DAY_MINUTES) cheap.push({ start: cursor, end: DAY_MINUTES });
      return cheap;
    }

    function finalizeLocalSchedule(peakByDay, offsetMinutes) {
      const groups = [];
      for (let day = 0; day < 7; day += 1) {
        const peak = mergeIntervals(peakByDay[day]);
        const signature = peak.map((interval) => interval.start + '-' + interval.end).join(',');
        const previous = groups[groups.length - 1];
        if (previous && previous.signature === signature && previous.endDay === day - 1) {
          previous.endDay = day;
        } else {
          groups.push({
            startDay: day,
            endDay: day,
            peak,
            cheap: complementIntervals(peak),
            signature
          });
        }
      }

      return {
        offsetMinutes,
        offsetLabel: formatUtcOffset(offsetMinutes),
        groups: groups.map((group) => ({
          startDay: group.startDay,
          endDay: group.endDay,
          peak: group.peak,
          cheap: group.cheap
        }))
      };
    }

    /**
     * Recurring local timetable for a fixed UTC offset. Used for fixed-offset
     * zones and as the documented fallback when a zone cannot be resolved.
     */
    function buildLocalSchedule(offsetMinutes) {
      const shiftMinutes = offsetMinutes - 8 * 60;
      const peakByDay = Array.from({ length: 7 }, () => []);

      for (let beijingDay = 0; beijingDay < 5; beijingDay += 1) {
        for (const [startHour, endHour] of PEAK_WINDOWS) {
          const length = (endHour - startHour) * 60;
          let start = beijingDay * DAY_MINUTES + startHour * 60 + shiftMinutes;
          start = ((start % WEEK_MINUTES) + WEEK_MINUTES) % WEEK_MINUTES;
          const day = Math.floor(start / DAY_MINUTES);
          const startMinute = start - day * DAY_MINUTES;
          const end = start + length;
          const dayEnd = (day + 1) * DAY_MINUTES;
          if (end <= dayEnd) {
            peakByDay[day].push({ start: startMinute, end: startMinute + length });
          } else {
            peakByDay[day].push({ start: startMinute, end: DAY_MINUTES });
            peakByDay[(day + 1) % 7].push({ start: 0, end: end - dayEnd });
          }
        }
      }

      return finalizeLocalSchedule(peakByDay, offsetMinutes);
    }

    function addZonedPeakInterval(startMs, endMs, zone, weekStartKey, peakByDay) {
      const start = getZonedParts(startMs, zone);
      const end = getZonedParts(endMs, zone);
      if (!start || !end) return;
      const startDay = Math.round((start.dayKey - weekStartKey) / DAY_MS);
      const startMinute = start.hour * 60 + start.minute + start.second / 60;
      const endMinute = end.hour * 60 + end.minute + end.second / 60;

      if (start.dayKey === end.dayKey) {
        if (startDay >= 0 && startDay < 7 && endMinute > startMinute) {
          peakByDay[startDay].push({ start: startMinute, end: endMinute });
        }
        return;
      }
      if (startDay >= 0 && startDay < 7 && startMinute < DAY_MINUTES) {
        peakByDay[startDay].push({ start: startMinute, end: DAY_MINUTES });
      }
      const endDay = Math.round((end.dayKey - weekStartKey) / DAY_MS);
      if (endDay >= 0 && endDay < 7 && endMinute > 0) {
        peakByDay[endDay].push({ start: 0, end: endMinute });
      }
    }

    /**
     * Accurate local timetable for the current local Monday–Sunday week.
     * Each window is converted with the IANA offset in force at that instant,
     * so days before and after a DST transition keep their real local times.
     */
    function buildLocalScheduleForWeek(nowMs, timeZone) {
      const zone = timeZone || getLocalTimeZone();
      const now = getZonedParts(nowMs, zone);
      if (!now) return buildLocalSchedule(0);
      const currentOffset = getLocalOffsetMinutes(nowMs, zone);
      const mondayIndex = (now.weekday + 6) % 7;
      const weekStartKey = now.dayKey - mondayIndex * DAY_MS;
      const weekEndKey = weekStartKey + 7 * DAY_MS;
      const peakByDay = Array.from({ length: 7 }, () => []);

      // Adjacent Beijing days can land inside this local week for far-east and
      // far-west zones; a one-day margin on each side covers every UTC offset.
      for (let beijingDay = weekStartKey - DAY_MS; beijingDay <= weekEndKey + DAY_MS; beijingDay += DAY_MS) {
        const weekday = new Date(beijingDay).getUTCDay();
        if (weekday === 0 || weekday === 6) continue;
        for (const [startHour, endHour] of PEAK_WINDOWS) {
          const startMs = beijingDay + startHour * HOUR_MS - BEIJING_OFFSET_MS;
          const endMs = beijingDay + endHour * HOUR_MS - BEIJING_OFFSET_MS;
          addZonedPeakInterval(startMs, endMs, zone, weekStartKey, peakByDay);
        }
      }

      return finalizeLocalSchedule(peakByDay, currentOffset);
    }

    function formatClock(minutes) {
      const bounded = Math.min(DAY_MINUTES, Math.max(0, minutes));
      if (bounded === DAY_MINUTES) return '24:00';
      return pad(Math.floor(bounded / 60)) + ':' + pad(bounded % 60);
    }

    function formatRange(interval) {
      return formatClock(interval.start) + '–' + formatClock(interval.end);
    }

    function formatDayRange(startDay, endDay, t) {
      return startDay === endDay
        ? t('day' + startDay)
        : t('day' + startDay) + '–' + t('day' + endDay);
    }

    const VISIBILITY_STORAGE_KEY = 'deepseek-pricing-widget.visible';
    const SIDEBAR_FRAME_INSET = 16;
    const PANEL_GAP = 8;
    const COST_OFFSET_CSS_VAR = '--dsh-cost-widget-offset';

    function createVisibilityStore(storage, storageKey = VISIBILITY_STORAGE_KEY) {
      let visible = true;
      try {
        const stored = storage ? storage.getItem(storageKey) : null;
        if (stored === 'false') visible = false;
        else if (stored === 'true') visible = true;
      } catch {
        // Storage is optional; the toggle still works for this window.
      }
      const listeners = new Set();
      const emit = () => {
        for (const listener of [...listeners]) listener();
      };
      const setVisible = (next) => {
        const value = Boolean(next);
        if (value === visible) return;
        visible = value;
        try {
          if (storage) storage.setItem(storageKey, String(value));
        } catch {
          // A denied or full storage must not break the toggle.
        }
        emit();
      };
      return {
        getSnapshot() {
          return visible;
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        setVisible,
        toggle() {
          setVisible(!visible);
        }
      };
    }

    function getBrowserStorage() {
      try {
        return window.localStorage || null;
      } catch {
        return null;
      }
    }

    function createSidebarWidthStore() {
      let width = 0;
      const listeners = new Set();
      return {
        getSnapshot() {
          return width;
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        setWidth(next) {
          const value = Number.isFinite(next) ? Math.max(0, Math.round(next)) : 0;
          if (value === width) return;
          width = value;
          for (const listener of [...listeners]) listener();
        }
      };
    }

    function useStoreValue(store) {
      const [value, setValue] = React.useState(() => store.getSnapshot());
      React.useEffect(() => {
        const sync = () => setValue(store.getSnapshot());
        // Catch updates that landed between render and this subscription.
        sync();
        return store.subscribe(sync);
      }, [store]);
      return value;
    }

    function readSessionPanelGeometry() {
      const panel = typeof document === 'undefined' ? null : document.querySelector('[data-session-panel]');
      if (!panel) return { open: false };
      const rect = panel.getBoundingClientRect();
      return {
        open: true,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        bottom: rect.bottom,
        height: rect.height
      };
    }

    /** Follow the rendered Session panel so this card can sit below it. */
    function useSessionPanelGeometry() {
      const [geometry, setGeometry] = React.useState(() => readSessionPanelGeometry());

      React.useEffect(() => {
        let disposed = false;
        let observed = null;
        let observer = null;
        const measure = () => {
          if (disposed) return;
          const next = readSessionPanelGeometry();
          if (next.open) {
            const panel = document.querySelector('[data-session-panel]');
            if (panel !== observed) {
              observer?.disconnect();
              observed = panel;
              if (typeof ResizeObserver === 'function' && panel) {
                observer = new ResizeObserver(measure);
                observer.observe(panel);
              }
            }
          } else if (observed !== null) {
            observer?.disconnect();
            observer = null;
            observed = null;
          }
          setGeometry((previous) => {
            if (!next.open || !previous.open) return previous.open === next.open ? previous : next;
            return previous.left === next.left
              && previous.top === next.top
              && previous.width === next.width
              && previous.bottom === next.bottom
              && previous.height === next.height
              ? previous
              : next;
          });
        };
        measure();
        const timer = window.setInterval(measure, 300);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', measure, true);
        return () => {
          disposed = true;
          window.clearInterval(timer);
          window.removeEventListener('resize', measure);
          window.removeEventListener('scroll', measure, true);
          observer?.disconnect();
        };
      }, []);

      return geometry;
    }

    const STRINGS = {
      en: {
        brand: 'Tariff schedule',
        statePeak: 'Peak',
        stateOffPeak: 'Off-peak',
        untilOffPeak: 'Until off-peak',
        untilPeak: 'Until peak',
        dayShort: 'd',
        timezoneNote: 'Beijing time (UTC+8).',
        coverageNote: 'The Chinese holiday calendar covers 2026–2027 only; other years use the regular weekday schedule.',
        scheduleTitle: 'Schedule',
        localTime: 'Local time',
        allDay: 'all day',
        noPeak: 'none',
        holidayNote: 'Chinese public holidays — off-peak all day',
        collapseSchedule: 'Hide schedule',
        expandSchedule: 'Show schedule',
        hideWidget: 'Hide tariff schedule',
        showWidget: 'Show tariff schedule',
        day0: 'Mon',
        day1: 'Tue',
        day2: 'Wed',
        day3: 'Thu',
        day4: 'Fri',
        day5: 'Sat',
        day6: 'Sun'
      },
      ru: {
        brand: 'График тарифов',
        statePeak: 'Дорого',
        stateOffPeak: 'Дёшево',
        untilOffPeak: 'До дешёвого',
        untilPeak: 'До дорогого',
        dayShort: 'д',
        timezoneNote: 'Время пекинское (UTC+8).',
        coverageNote: 'Календарь праздников КНР содержит только 2026–2027 годы; в остальные годы учитывается обычное расписание будней.',
        scheduleTitle: 'Расписание',
        localTime: 'Местное время',
        allDay: 'весь день',
        noPeak: 'нет',
        holidayNote: 'Праздники КНР — дёшево весь день',
        collapseSchedule: 'Свернуть расписание',
        expandSchedule: 'Показать расписание',
        hideWidget: 'Скрыть график тарифов',
        showWidget: 'Показать график тарифов',
        day0: 'Пн',
        day1: 'Вт',
        day2: 'Ср',
        day3: 'Чт',
        day4: 'Пт',
        day5: 'Сб',
        day6: 'Вс'
      }
    };

    const WIDGET_CSS = `
.dpw-stack {
  position: fixed;
  left: 0;
  top: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  user-select: none;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.2;
  text-align: left;
}
.dpw-card {
  --dpw-accent: var(--dsw-alias-state-success-primary);
  box-sizing: border-box;
  width: 100%;
  padding: 8px 11px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 6px 20px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
  pointer-events: none;
  user-select: none;
}
.dpw-card[data-phase="peak"] {
  --dpw-accent: var(--dsw-alias-state-warn-primary);
}
.dpw-head {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.dpw-mark {
  display: block;
  flex: none;
  color: var(--dsw-alias-label-secondary);
}
.dpw-brand {
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.01em;
}
.dpw-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: auto;
  padding: 2px 7px 2px 6px;
  border: 1px solid color-mix(in srgb, var(--dpw-accent) 32%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dpw-accent) 22%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 14px;
}
.dpw-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dpw-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dpw-accent) 18%, transparent);
}
.dpw-timer {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
  margin-top: 5px;
  white-space: nowrap;
}
.dpw-label {
  color: var(--dsw-alias-label-primary);
  font-size: 11px;
  font-weight: 400;
}
.dpw-value {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
  letter-spacing: 0.01em;
  line-height: 16px;
}
.dpw-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 24px;
  height: 24px;
  margin: -2px -4px -2px 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  pointer-events: auto;
}
.dpw-toggle:hover {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
}
.dpw-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dpw-toggle svg {
  display: block;
}
.dpw-divider {
  height: 1px;
  margin: 8px 0 7px;
  background: var(--dsw-alias-border-l1);
}
.dpw-schedule-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 11px;
  line-height: 15px;
}
.dpw-schedule-title {
  font-weight: 600;
}
.dpw-zone {
  font-weight: 400;
  text-align: right;
}
.dpw-group + .dpw-group {
  margin-top: 6px;
}
.dpw-days {
  font-size: 11px;
  font-weight: 600;
  line-height: 15px;
}
.dpw-slot {
  font-size: 11px;
  line-height: 15px;
  overflow-wrap: anywhere;
}
.dpw-slot-key {
  font-weight: 600;
}
.dpw-holiday-note {
  margin-top: 6px;
  font-size: 11px;
  line-height: 15px;
}
`;

    const MENU_CSS = `
.dpw-menu-wrap {
  position: relative;
}
.dpw-menu-separator {
  height: 0.5px;
  margin: 3px 8px;
  background: var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
}
.dpw-menu-wrap + .dpw-menu-wrap .dpw-menu-separator {
  display: none;
}
.dpw-menu-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  cursor: pointer;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  text-align: left;
}
@media (hover: hover) {
  .dpw-menu-item:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }
}
.dpw-menu-item:focus-visible {
  background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  outline: none;
}
.dpw-menu-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-secondary));
}
.dpw-menu-icon svg {
  display: block;
  width: 14px;
  height: 14px;
}
.dpw-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
`;

    function ClockMark() {
      return h('svg', {
        className: 'dpw-mark',
        viewBox: '0 0 24 24',
        width: 15,
        height: 15,
        'aria-hidden': true,
        focusable: 'false'
      },
      h('circle', { cx: 12, cy: 12, r: 8.25, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7 }),
      h('path', {
        d: 'M12 7.4V12l3.1 1.9',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round'
      }));
    }

    function EyeIcon({ hidden }) {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 16,
        height: 16,
        'aria-hidden': true,
        focusable: 'false'
      },
      h('path', {
        d: 'M2.5 12C4.7 8.2 8 6 12 6s7.3 2.2 9.5 6c-2.2 3.8-5.5 6-9.5 6s-7.3-2.2-9.5-6Z',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinejoin: 'round'
      }),
      h('circle', { cx: 12, cy: 12, r: 2.6, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
      hidden && h('path', {
        d: 'M4 4l16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round'
      }));
    }

    /**
     * Disclosure chevron geometry: an expanded card points up (to collapse);
     * a collapsed card points down (to expand).
     */
    function disclosureChevronPath(open) {
      return open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6';
    }

    function createSidebarWidthProbe(store) {
      return function SidebarWidthProbe({ wide }) {
        const ref = React.useRef(null);

        React.useEffect(() => {
          const node = ref.current;
          if (!wide || !node) {
            store.setWidth(0);
            return undefined;
          }
          const measure = () => {
            const contentWidth = node.getBoundingClientRect().width;
            store.setWidth(contentWidth > 0 ? contentWidth + SIDEBAR_FRAME_INSET : 0);
          };
          measure();
          const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
          if (observer) observer.observe(node);
          window.addEventListener('resize', measure);
          return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', measure);
            store.setWidth(0);
          };
        }, [wide, store]);

        return h('div', {
          ref,
          'aria-hidden': 'true',
          style: { width: '100%', height: 0, flex: 'none', pointerEvents: 'none' }
        });
      };
    }

    function createWidgetMenuToggle(t, visibility) {
      return function DeepSeekWidgetMenuItem({ onDismiss }) {
        const visible = useStoreValue(visibility);
        return [
          h('style', { key: 'dpw-menu-style' }, MENU_CSS),
          h('div', { key: 'dpw-menu-row', className: 'dpw-menu-wrap' },
            h('div', { className: 'dpw-menu-separator', role: 'separator' }),
            h('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dpw-menu-item',
              onClick: () => {
                visibility.toggle();
                if (typeof onDismiss === 'function') onDismiss();
              }
            },
            h('span', { className: 'dpw-menu-icon', 'aria-hidden': 'true' },
              h(EyeIcon, { hidden: visible })),
            h('span', { className: 'dpw-menu-label' }, visible ? t('hideWidget') : t('showWidget'))))
        ];
      };
    }

    function createWidget(ctx, t, visibility) {
      return function DeepSeekPricingWidget() {
        const [now, setNow] = React.useState(() => Date.now());
        const [, setLocaleRevision] = React.useState(0);
        const [scheduleOpen, setScheduleOpen] = React.useState(true);
        const visible = useStoreValue(visibility);
        const panel = useSessionPanelGeometry();

        React.useEffect(() => {
          let timeoutId;
          const tick = () => {
            const current = Date.now();
            setNow(current);
            timeoutId = window.setTimeout(tick, 1000 - (current % 1000) + 20);
          };
          timeoutId = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
          return () => window.clearTimeout(timeoutId);
        }, []);

        React.useEffect(() => ctx.locale.subscribe(() => {
          setLocaleRevision((revision) => revision + 1);
        }), []);

        if (!visible || !panel.open) return null;

        const pricing = getPricingState(now);
        const countdown = formatCountdown(pricing.nextChangeAt - now, t('dayShort'));
        const stateText = t(pricing.phase === 'peak' ? 'statePeak' : 'stateOffPeak');
        const timerLabel = t(pricing.phase === 'peak' ? 'untilOffPeak' : 'untilPeak');
        const coverageNote = pricing.coverage ? '' : ' ' + t('coverageNote');
        const ariaLabel = t('brand') + ': ' + stateText + '. ' + timerLabel + ': ' + countdown
          + '. ' + t('timezoneNote') + coverageNote;
        const localSchedule = buildLocalScheduleForWeek(now, getLocalTimeZone());
        const scheduleRows = localSchedule.groups.map((group) => {
          const peakText = group.peak.length === 0
            ? t('noPeak')
            : group.peak.map(formatRange).join(', ');
          const cheapAllDay = group.cheap.length === 1
            && group.cheap[0].start === 0
            && group.cheap[0].end === DAY_MINUTES;
          const cheapText = cheapAllDay
            ? t('allDay')
            : group.cheap.map(formatRange).join(', ');
          return h('div', {
            className: 'dpw-group',
            key: group.startDay + '-' + group.endDay
          },
          h('div', { className: 'dpw-days' }, formatDayRange(group.startDay, group.endDay, t)),
          h('div', { className: 'dpw-slot' },
            h('span', { className: 'dpw-slot-key' }, t('statePeak') + ': '),
            peakText),
          h('div', { className: 'dpw-slot' },
            h('span', { className: 'dpw-slot-key' }, t('stateOffPeak') + ': '),
            cheapText));
        });
        const toggleLabel = scheduleOpen ? t('collapseSchedule') : t('expandSchedule');

        const scheduleCard = h('div', {
          key: 'dpw-schedule-card',
          className: 'dpw-card',
          'data-phase': pricing.phase,
          role: 'group',
          'aria-label': ariaLabel
        },
        h('div', { className: 'dpw-head' },
          h(ClockMark),
          h('span', { className: 'dpw-brand' }, t('brand')),
          h('span', { className: 'dpw-badge' },
            h('span', { className: 'dpw-dot', 'aria-hidden': true }),
            stateText),
          h('button', {
            type: 'button',
            className: 'dpw-toggle',
            'aria-expanded': scheduleOpen,
            'aria-label': toggleLabel,
            title: toggleLabel,
            onClick: () => setScheduleOpen((open) => !open)
          },
          h('svg', {
            viewBox: '0 0 24 24',
            width: 14,
            height: 14,
            'aria-hidden': true,
            focusable: 'false'
          },
            h('path', {
              d: disclosureChevronPath(scheduleOpen),
              fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round'
          })))),
        h('div', { className: 'dpw-timer' },
          h('span', { className: 'dpw-label' }, timerLabel),
          h('span', { className: 'dpw-value' }, countdown)),
        scheduleOpen && h('div', {
          className: 'dpw-schedule',
          role: 'region',
          'aria-label': t('scheduleTitle')
        },
        h('div', { className: 'dpw-divider', 'aria-hidden': true }),
        h('div', { className: 'dpw-schedule-head' },
          h('span', { className: 'dpw-schedule-title' }, t('scheduleTitle')),
          h('span', { className: 'dpw-zone' }, t('localTime') + ' · ' + localSchedule.offsetLabel)),
        scheduleRows,
        h('div', { className: 'dpw-holiday-note' }, t('holidayNote'))));

        return h('div', {
          className: 'dpw-stack',
          style: {
            left: panel.left + 'px',
            top: 'calc(' + (panel.bottom + PANEL_GAP) + 'px + var(' + COST_OFFSET_CSS_VAR + ', 0px))',
            width: panel.width + 'px'
          }
        },
        h('style', { key: 'dpw-style' }, WIDGET_CSS),
        scheduleCard);
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, 'en', STRINGS.en),
          'deepseek-pricing-widget: English dictionary'
        );
        ctx.effect(
          () => ctx.locale.register(NS, 'ru', STRINGS.ru),
          'deepseek-pricing-widget: Russian dictionary'
        );

        const t = ctx.locale.bind(NS);
        const visibility = createVisibilityStore(getBrowserStorage());
        const Widget = createWidget(ctx, t, visibility);
        const WidgetMenuItem = createWidgetMenuToggle(t, visibility);
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'deepseek-pricing-widget',
          order: -100,
          label: () => t('brand')
        }, Widget));
        ctx.slots.inject('sidebar.panellist.actions', () => ctx.slots.register({
          name: 'sidebar.panellist.actions',
          id: 'deepseek-pricing-widget-visibility',
          order: 101
        }, WidgetMenuItem));
      },
      __testing: Object.freeze({
        BEIJING_OFFSET_MS,
        HOLIDAY_DAYS,
        COVERED_YEARS,
        getPricingState,
        formatCountdown,
        getLocalTimeZone,
        getLocalOffsetMinutes,
        getZonedParts,
        formatUtcOffset,
        buildLocalSchedule,
        buildLocalScheduleForWeek,
        formatClock,
        formatRange,
        formatDayRange,
        VISIBILITY_STORAGE_KEY,
        SIDEBAR_FRAME_INSET,
        disclosureChevronPath,
        createVisibilityStore,
        createSidebarWidthStore
      })
    };
  }
});
