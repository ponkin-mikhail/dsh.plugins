window.__ModuleLoader__.load({
  id: '@local/deepseek-cost-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'deepseek-cost-widget';
    const COST_VISIBILITY_STORAGE_KEY = 'deepseek-pricing-widget.cost.visible';
    const COST_PROJECTION_KEY = 'deepseekPricingCost';
    const SIDEBAR_FRAME_INSET = 16;
    const BALANCE_ENDPOINT = '/api/deepseek-cost-widget/balance';
    const PANEL_GAP = 8;
    const COST_OFFSET_CSS_VAR = '--dsh-cost-widget-offset';

    function createVisibilityStore(storage, storageKey = COST_VISIBILITY_STORAGE_KEY) {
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

    /**
     * The Session panel is a single occupied aside layer, so the only way to
     * place content directly below it is to follow its rendered rectangle.
     */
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

    function resolveLocaleTag(localeId) {
      if (localeId === 'ru') return 'ru-RU';
      if (localeId === 'en') return 'en-US';
      return typeof localeId === 'string' && localeId.length > 0 ? localeId : 'en-US';
    }

    function currentLocaleId(ctx) {
      try {
        if (ctx.locale && typeof ctx.locale.getSnapshot === 'function') {
          return ctx.locale.getSnapshot().active;
        }
        if (ctx.locale && typeof ctx.locale.getLocale === 'function') {
          return ctx.locale.getLocale().active;
        }
      } catch {
        // Fall through to the default number format.
      }
      return 'en';
    }

    function formatDecimal(value, maxFractionDigits, localeTag) {
      try {
        return new Intl.NumberFormat(localeTag, {
          minimumFractionDigits: 0,
          maximumFractionDigits: maxFractionDigits
        }).format(value);
      } catch {
        return String(value);
      }
    }

    function formatCostNano(nano, symbol, localeTag) {
      if (typeof nano !== 'number' || !Number.isFinite(nano) || nano <= 0) return symbol + '0';
      const value = nano / 1e9;
      if (value < 0.0001) return '<' + symbol + formatDecimal(0.0001, 4, localeTag);
      const digits = value < 1 ? 4 : value < 100 ? 3 : 2;
      return symbol + formatDecimal(value, digits, localeTag);
    }

    function formatCompactTokens(tokens, localeTag) {
      if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens <= 0) return '0';
      try {
        return new Intl.NumberFormat(localeTag, {
          notation: 'compact',
          maximumFractionDigits: 1
        }).format(tokens);
      } catch {
        return String(Math.round(tokens));
      }
    }

    function formatEffectivePrice(cnyNano, tokens, localeTag) {
      if (typeof tokens !== 'number' || tokens <= 0 || typeof cnyNano !== 'number' || cnyNano <= 0) {
        return '—';
      }
      const rate = cnyNano / tokens / 1000;
      const digits = rate < 0.1 ? 4 : rate < 1 ? 3 : 2;
      return '≈ ¥' + formatDecimal(rate, digits, localeTag) + '/1M';
    }

    function formatFixed(value, fractionDigits, localeTag) {
      try {
        return new Intl.NumberFormat(localeTag, {
          minimumFractionDigits: fractionDigits,
          maximumFractionDigits: fractionDigits
        }).format(value);
      } catch {
        return value.toFixed(fractionDigits);
      }
    }

    /** Platform Web display rules: two decimals, sub-cent floor, negative minimum cent. */
    function formatBalanceAmount(amount, currency, localeTag) {
      const symbol = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : '';
      const value = Number(amount);
      if (!Number.isFinite(value)) return null;
      if (value === 0) return symbol + formatFixed(0, 2, localeTag);
      if (value < 0) {
        const magnitude = Math.abs(value);
        const shown = magnitude < 0.01 ? 0.01 : Math.round(magnitude * 100) / 100;
        return '-' + symbol + formatFixed(shown, 2, localeTag);
      }
      if (value < 0.01) return '<' + symbol + formatFixed(0.01, 2, localeTag);
      return symbol + formatFixed(Math.floor(value * 100) / 100, 2, localeTag);
    }

    function sumWalletTotals(wallets) {
      const totals = new Map();
      for (const wallet of Array.isArray(wallets) ? wallets : []) {
        if (!wallet || (wallet.currency !== 'CNY' && wallet.currency !== 'USD')) continue;
        const amount = Number(wallet.balance);
        if (!Number.isFinite(amount)) continue;
        totals.set(wallet.currency, (totals.get(wallet.currency) ?? 0) + amount);
      }
      return [...totals.entries()]
        .sort(([left], [right]) => (left === 'CNY' ? 0 : 1) - (right === 'CNY' ? 0 : 1))
        .map(([currency, amount]) => ({ currency, amount }));
    }

    function formatWalletTotals(wallets, localeTag) {
      const totals = sumWalletTotals(wallets);
      const nonzero = totals.filter(({ amount }) => amount !== 0);
      const shown = nonzero.length > 0 ? nonzero : totals.slice(0, 1);
      return shown
        .map(({ currency, amount }) => formatBalanceAmount(amount, currency, localeTag))
        .filter((text) => text !== null);
    }

    function useAccountBalance(ctx) {
      const [state, setState] = React.useState({ status: 'loading', wallets: [] });

      React.useEffect(() => {
        const accountUi = ctx.accountUi;
        const remote = ctx.remote;
        let disposed = false;
        let inFlight = false;

        const readApiKeyBalance = async () => {
          try {
            const response = await fetch(BALANCE_ENDPOINT, {
              credentials: 'same-origin',
              headers: { accept: 'application/json' }
            });
            if (!response.ok) return { status: 'unavailable' };
            const payload = await response.json();
            if (payload && payload.status === 'ready') {
              return {
                status: 'ready',
                wallets: [...(payload.value ?? []), ...(payload.bonusWallets ?? [])]
              };
            }
            return { status: 'unavailable' };
          } catch {
            return { status: 'unavailable' };
          }
        };

        const readAccountBalance = async () => {
          let view;
          try {
            view = accountUi.getSnapshot().view;
          } catch {
            view = undefined;
          }
          if (!view) return { status: 'loading' };
          if (view.status !== 'credential-stored') return { status: 'signedOut' };
          if (!remote || !remote.account || typeof remote.account.getBalance !== 'function') {
            return { status: 'unavailable' };
          }
          try {
            const result = await remote.account.getBalance(accountUi.clientMetadata(currentLocaleId(ctx)));
            if (!result || !result.ok) return { status: 'unavailable' };
            const value = result.value;
            if (value === null) return { status: 'signedOut' };
            if (value.status === 'ready') {
              return {
                status: 'ready',
                wallets: [...(value.value ?? []), ...(value.bonusWallets ?? [])]
              };
            }
            return { status: 'unavailable' };
          } catch {
            return { status: 'unavailable' };
          }
        };

        const load = async () => {
          if (inFlight) return;
          inFlight = true;
          try {
            const apiBalance = await readApiKeyBalance();
            if (disposed) return;
            if (apiBalance.status === 'ready' && apiBalance.wallets.length > 0) {
              setState(apiBalance);
              return;
            }
            const accountBalance = await readAccountBalance();
            if (disposed) return;
            if (accountBalance.status === 'ready') {
              setState(accountBalance);
            } else if (accountBalance.status === 'signedOut') {
              setState({ status: 'signedOut', wallets: [] });
            } else if (accountBalance.status === 'loading') {
              setState((previous) => previous.status === 'ready'
                ? previous
                : { status: 'loading', wallets: [] });
            } else {
              setState({ status: 'unavailable', wallets: [] });
            }
          } finally {
            inFlight = false;
          }
        };

        void load();
        const interval = window.setInterval(() => {
          void load();
        }, 60_000);
        const onVisibility = () => {
          if (document.visibilityState === 'visible') void load();
        };
        const onFocus = () => {
          void load();
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', onFocus);
        const offAccount = typeof ctx.on === 'function'
          ? ctx.on('account-ui/change', () => { void load(); })
          : undefined;
        return () => {
          disposed = true;
          window.clearInterval(interval);
          document.removeEventListener('visibilitychange', onVisibility);
          window.removeEventListener('focus', onFocus);
          if (typeof offAccount === 'function') offAccount();
        };
      }, [ctx]);

      return state;
    }

    function findMainSessionId(listState) {
      if (!listState || typeof listState !== 'object' || !listState.byId) return undefined;
      for (const row of Object.values(listState.byId)) {
        if (row && row.retainedBy && (row.retainedBy.mainView ?? 0) > 0) return row.id;
      }
      return undefined;
    }

    function normalizeCostView(value) {
      if (!value || typeof value !== 'object') return undefined;
      const fields = ['cnyNano', 'usdNano', 'tokens', 'pricedAttempts', 'unpricedAttempts'];
      for (const field of fields) {
        if (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field] < 0) {
          return undefined;
        }
      }
      const breakdown = value.breakdown;
      if (!breakdown || typeof breakdown !== 'object') return undefined;
      const normalized = {};
      for (const key of ['input', 'cacheRead', 'cacheWrite', 'output']) {
        const line = breakdown[key];
        if (!line || typeof line !== 'object') return undefined;
        for (const field of ['tokens', 'cnyNano', 'usdNano']) {
          if (typeof line[field] !== 'number' || !Number.isFinite(line[field]) || line[field] < 0) {
            return undefined;
          }
        }
        normalized[key] = {
          tokens: line.tokens,
          cnyNano: line.cnyNano,
          usdNano: line.usdNano
        };
      }
      return {
        cnyNano: value.cnyNano,
        usdNano: value.usdNano,
        tokens: value.tokens,
        pricedAttempts: value.pricedAttempts,
        unpricedAttempts: value.unpricedAttempts,
        breakdown: normalized
      };
    }

    function readSessionCost(listState, sessionId) {
      if (!listState || sessionId === undefined) return undefined;
      const snapshot = listState.projectionsBySession && listState.projectionsBySession[sessionId];
      const projected = snapshot && snapshot.values ? snapshot.values[COST_PROJECTION_KEY] : undefined;
      if (projected !== undefined) return normalizeCostView(projected);
      const row = listState.byId && listState.byId[sessionId];
      return normalizeCostView(row && row.projectionValues ? row.projectionValues[COST_PROJECTION_KEY] : undefined);
    }

    function useSessionsList(ctx) {
      const list = ctx.sessions && ctx.sessions.list ? ctx.sessions.list : null;
      const [state, setState] = React.useState(() => list ? list.getSnapshot() : null);
      React.useEffect(() => {
        if (!list) {
          setState(null);
          return undefined;
        }
        const sync = () => setState(list.getSnapshot());
        sync();
        return list.subscribe(sync);
      }, [list]);
      return state;
    }

    const STRINGS = {
      en: {
        costBrand: 'Current cost',
        costPerChat: 'this chat',
        costNoChat: 'No active chat',
        costNoData: 'No usage data',
        costNoUsage: 'No usage yet',
        costNoPrice: 'No price for this model',
        costSomeUnpriced: 'Some calls have no price',
        costTokens: 'tokens',
        costTokensShort: 'tok',
        costDetailsTitle: 'Cost breakdown',
        costDetailInput: 'Uncached input',
        costDetailCacheRead: 'Cache read',
        costDetailCacheWrite: 'Cache write',
        costDetailOutput: 'Output',
        expandCostDetails: 'Show cost details',
        collapseCostDetails: 'Hide cost details',
        costDetailUnpricedNote: 'Unpriced calls are not included in the breakdown',
        costBalanceLabel: 'Balance',
        costBalanceLoading: 'loading…',
        costBalanceSignedOut: 'sign in to view',
        costBalanceUnavailable: 'unavailable',
        hideCost: 'Hide current cost',
        showCost: 'Show current cost'
      },
      ru: {
        costBrand: 'Текущая стоимость',
        costPerChat: 'за чат',
        costNoChat: 'Нет активного чата',
        costNoData: 'Нет данных о расходе',
        costNoUsage: 'Пока нет расходов',
        costNoPrice: 'Нет тарифа для модели',
        costSomeUnpriced: 'Часть вызовов без тарифа',
        costTokens: 'токенов',
        costTokensShort: 'ток',
        costDetailsTitle: 'Детализация расчёта',
        costDetailInput: 'Некэшированный ввод',
        costDetailCacheRead: 'Чтение кэша',
        costDetailCacheWrite: 'Запись кэша',
        costDetailOutput: 'Вывод',
        expandCostDetails: 'Показать детализацию',
        collapseCostDetails: 'Скрыть детализацию',
        costDetailUnpricedNote: 'Вызовы без тарифа не входят в детализацию',
        costBalanceLabel: 'Остаток',
        costBalanceLoading: 'загрузка…',
        costBalanceSignedOut: 'войдите в аккаунт',
        costBalanceUnavailable: 'недоступен',
        hideCost: 'Скрыть текущую стоимость',
        showCost: 'Показать текущую стоимость'
      }
    };

    const WIDGET_CSS = `
.dpc-stack {
  position: fixed;
  left: 0;
  top: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  pointer-events: none;
  user-select: none;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.2;
  text-align: left;
}
.dpw-card {
  --dpw-accent: var(--dsw-alias-label-secondary);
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
.dpw-cost-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 5px;
  white-space: nowrap;
}
.dpw-cost-value {
  color: var(--dsw-alias-label-primary);
  font-size: 17px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
  letter-spacing: 0.01em;
  line-height: 20px;
}
.dpw-cost-usd {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
  line-height: 15px;
}
.dpw-cost-meta {
  margin-top: 3px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10.5px;
  line-height: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dpw-cost-balance {
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10.5px;
  line-height: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dpw-cost-detail + .dpw-cost-detail {
  margin-top: 5px;
}
.dpw-cost-detail-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  line-height: 15px;
  white-space: nowrap;
}
.dpw-cost-detail-label {
  color: var(--dsw-alias-label-primary);
}
.dpw-cost-detail-cost {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
}
.dpw-cost-detail-formula {
  margin-top: 1px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 13px;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dpw-cost-detail-note {
  margin-top: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 13px;
  white-space: normal;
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

    function CoinMark() {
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
        d: 'M8.8 7.6l3.2 4.2 3.2-4.2M12 11.8v4.9M9.2 13.2h5.6M9.2 15.6h5.6',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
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
      return function DeepSeekCostWidgetMenuItem({ onDismiss }) {
        const visible = useStoreValue(visibility);
        return [
          h('style', { key: 'dpc-menu-style' }, MENU_CSS),
          h('div', { key: 'dpc-menu-row', className: 'dpw-menu-wrap' },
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
            h('span', { className: 'dpw-menu-label' }, visible ? t('hideCost') : t('showCost'))))
        ];
      };
    }

    function createWidget(ctx, t, visibility) {
      return function DeepSeekCostWidget(props) {
        const [, setLocaleRevision] = React.useState(0);
        const [costOpen, setCostOpen] = React.useState(false);
        const visible = useStoreValue(visibility);
        const sessions = useSessionsList(ctx);
        const account = useAccountBalance(ctx);
        const panel = useSessionPanelGeometry();
        const stackRef = React.useRef(null);

        React.useEffect(() => ctx.locale.subscribe(() => {
          setLocaleRevision((revision) => revision + 1);
        }), []);

        React.useEffect(() => {
          const root = document.documentElement;
          const publish = () => {
            const node = stackRef.current;
            const offset = visible && panel.open && node
              ? Math.round(node.getBoundingClientRect().height) + PANEL_GAP
              : 0;
            root.style.setProperty(COST_OFFSET_CSS_VAR, offset + 'px');
          };
          publish();
          const node = stackRef.current;
          const observer = node && typeof ResizeObserver === 'function'
            ? new ResizeObserver(publish)
            : null;
          if (observer) observer.observe(node);
          window.addEventListener('resize', publish);
          return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', publish);
            root.style.removeProperty(COST_OFFSET_CSS_VAR);
          };
        }, [visible, panel.open, panel.bottom, panel.width, costOpen]);

        if (!visible || !panel.open) return null;

        const localeTag = resolveLocaleTag(currentLocaleId(ctx));
        const sessionId = props && props.sessionId !== undefined
          ? props.sessionId
          : findMainSessionId(sessions);
        const cost = readSessionCost(sessions, sessionId);
        let mainValue = '—';
        let secondaryValue = '';
        let metaValue = t('costNoChat');
        if (sessionId !== undefined) {
          if (cost === undefined) {
            metaValue = t('costNoData');
          } else if (cost.pricedAttempts > 0) {
            mainValue = formatCostNano(cost.cnyNano, '¥', localeTag);
            secondaryValue = '≈ ' + formatCostNano(cost.usdNano, '$', localeTag);
            metaValue = formatCompactTokens(cost.tokens, localeTag) + ' ' + t('costTokens');
            if (cost.unpricedAttempts > 0) metaValue += ' · ' + t('costSomeUnpriced');
          } else if (cost.unpricedAttempts > 0) {
            metaValue = t('costNoPrice');
            if (cost.tokens > 0) {
              metaValue += ' · ' + formatCompactTokens(cost.tokens, localeTag) + ' ' + t('costTokens');
            }
          } else {
            metaValue = t('costNoUsage');
          }
        }
        const balanceParts = account.status === 'ready'
          ? formatWalletTotals(account.wallets, localeTag)
          : [];
        let balanceValue = t('costBalanceLoading');
        if (account.status === 'ready') {
          balanceValue = balanceParts.length > 0 ? balanceParts.join(' · ') : '—';
        } else if (account.status === 'signedOut') {
          balanceValue = t('costBalanceSignedOut');
        } else if (account.status === 'unavailable') {
          balanceValue = t('costBalanceUnavailable');
        }
        const balanceLine = t('costBalanceLabel') + ': ' + balanceValue;
        const costAria = t('costBrand') + ': ' + mainValue
          + (secondaryValue ? ' (' + secondaryValue + ')' : '') + '. ' + metaValue + '. ' + balanceLine;
        const hasDetails = cost !== undefined && cost.breakdown !== undefined;
        const costToggleLabel = costOpen ? t('collapseCostDetails') : t('expandCostDetails');
        let detailRows = null;
        if (hasDetails) {
          detailRows = [
            { key: 'input', labelKey: 'costDetailInput' },
            { key: 'cacheRead', labelKey: 'costDetailCacheRead' },
            { key: 'cacheWrite', labelKey: 'costDetailCacheWrite' },
            { key: 'output', labelKey: 'costDetailOutput' }
          ].map((row) => {
            const line = cost.breakdown[row.key];
            const formula = formatCompactTokens(line.tokens, localeTag) + ' ' + t('costTokensShort')
              + ' × ' + formatEffectivePrice(line.cnyNano, line.tokens, localeTag);
            return h('div', { className: 'dpw-cost-detail', key: row.key },
              h('div', { className: 'dpw-cost-detail-head' },
                h('span', { className: 'dpw-cost-detail-label' }, t(row.labelKey)),
                h('span', { className: 'dpw-cost-detail-cost' }, formatCostNano(line.cnyNano, '¥', localeTag))),
              h('div', { className: 'dpw-cost-detail-formula' }, formula));
          });
        }

        return h('div', {
          ref: stackRef,
          className: 'dpc-stack',
          style: {
            left: panel.left + 'px',
            top: (panel.bottom + PANEL_GAP) + 'px',
            width: panel.width + 'px'
          }
        },
        h('style', { key: 'dpc-style' }, WIDGET_CSS),
        h('div', {
          key: 'dpw-cost-card',
          className: 'dpw-card dpw-cost',
          role: 'group',
          'aria-label': costAria
        },
        h('div', { className: 'dpw-head' },
          h(CoinMark),
          h('span', { className: 'dpw-brand' }, t('costBrand')),
          h('span', { className: 'dpw-badge' }, t('costPerChat')),
          hasDetails ? h('button', {
            type: 'button',
            className: 'dpw-toggle',
            'aria-expanded': costOpen,
            'aria-label': costToggleLabel,
            title: costToggleLabel,
            onClick: () => setCostOpen((open) => !open)
          },
          h('svg', {
            viewBox: '0 0 24 24',
            width: 14,
            height: 14,
            'aria-hidden': true,
            focusable: 'false'
          },
          h('path', {
            d: disclosureChevronPath(costOpen),
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round'
          }))) : null),
        h('div', { className: 'dpw-cost-main' },
          h('span', { className: 'dpw-cost-value' }, mainValue),
          secondaryValue === '' ? null : h('span', { className: 'dpw-cost-usd' }, secondaryValue)),
        h('div', { className: 'dpw-cost-meta' }, metaValue),
        h('div', { className: 'dpw-cost-balance' }, balanceLine),
        costOpen && hasDetails ? h('div', {
          className: 'dpw-cost-details',
          role: 'region',
          'aria-label': t('costDetailsTitle')
        },
        h('div', { className: 'dpw-divider', 'aria-hidden': true }),
        detailRows,
        cost.unpricedAttempts > 0
          ? h('div', { className: 'dpw-cost-detail-note' }, t('costDetailUnpricedNote'))
          : null) : null));
      };
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'remote:account', 'accountUi'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, 'en', STRINGS.en),
          'deepseek-cost-widget: English dictionary'
        );
        ctx.effect(
          () => ctx.locale.register(NS, 'ru', STRINGS.ru),
          'deepseek-cost-widget: Russian dictionary'
        );

        const t = ctx.locale.bind(NS);
        const visibility = createVisibilityStore(getBrowserStorage());
        const Widget = createWidget(ctx, t, visibility);
        const WidgetMenuItem = createWidgetMenuToggle(t, visibility);
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'deepseek-cost-widget',
          order: -101,
          label: () => t('costBrand')
        }, Widget));
        ctx.slots.inject('sidebar.panellist.actions', () => ctx.slots.register({
          name: 'sidebar.panellist.actions',
          id: 'deepseek-cost-widget-visibility',
          order: 100
        }, WidgetMenuItem));
      },
      __testing: Object.freeze({
        COST_VISIBILITY_STORAGE_KEY,
        COST_PROJECTION_KEY,
        SIDEBAR_FRAME_INSET,
        resolveLocaleTag,
        formatCostNano,
        formatCompactTokens,
        formatEffectivePrice,
        formatBalanceAmount,
        sumWalletTotals,
        formatWalletTotals,
        disclosureChevronPath,
        findMainSessionId,
        readSessionCost,
        createVisibilityStore,
        createSidebarWidthStore
      })
    };
  }
});
