import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import * as host from '../index.js';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientPath = path.join(packageRoot, 'client.js');

let clientDefinition;
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(value) {
        clientDefinition = value;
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

const clientPlugin = clientDefinition.factory((name) => {
  if (name === 'react') return ReactStub;
  throw new Error('Unexpected Client module: ' + name);
});
const client = clientPlugin.__testing;

const {
  applyCostEvent,
  createInitialCostState,
  HOLIDAY_DAYS,
  BEIJING_OFFSET_MS
} = host.__testing;

function bj(year, month, day, hour, minute, second = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second) - BEIJING_OFFSET_MS;
}

function usage(input, output, cacheRead = 0, cacheWrite = 0) {
  return {
    inputTokens: input,
    outputTokens: output,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    totalTokens: input + output + cacheRead + cacheWrite
  };
}

function messageEvent({ time, usage: sample, model = 'deepseek-flash', provider = 'deepseek-official', turn = 1, step = 1 }) {
  return {
    type: 'assistant/message',
    time,
    data: {
      turn,
      step,
      usage: sample,
      message: { source: { provider, model } },
      stream: []
    }
  };
}

function attemptEvent({ time, usage: sample, turn = 1, step = 1, finish = false }) {
  const stream = sample === undefined ? [] : [{ type: 'chunk', time, chunk: { type: 'usage', usage: sample } }];
  if (finish) stream.push({ type: 'chunk', time, chunk: { type: 'finish', reason: { kind: 'completed' } } });
  return { type: 'assistant/attempt', time, data: { turn, step, stream } };
}

function fold(events) {
  let state = createInitialCostState();
  for (const event of events) state = applyCostEvent(state, event);
  return state;
}

test('Host module registers one dependency-free session projection', async () => {
  assert.deepEqual(host.inject, ['sessionProjections']);
  assert.equal(host.sessionCostProjectionDefinition.key, 'deepseekPricingCost');
  assert.equal(host.sessionCostProjectionDefinition.stateVersion, 2);
  const calls = [];
  await host.apply({
    sessionProjections: {
      async register(definition) {
        calls.push(definition);
      }
    }
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].key, 'deepseekPricingCost');
});

test('Client injects services for sessions and the DeepSeek account balance', () => {
  assert.deepEqual([...clientPlugin.inject], [
    'slots',
    'locale',
    'sessions',
    'remote',
    'remote:account',
    'accountUi'
  ]);
});

test('API-key balance projection maps topped-up and bonus wallets', () => {
  const result = host.projectBalance({
    balance_infos: [
      { currency: 'CNY', total_balance: '12.50', granted_balance: '2.50', topped_up_balance: '10.00' },
      { currency: 'USD', total_balance: '3.25' }
    ]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    status: 'ready',
    value: [
      { currency: 'CNY', balance: '10.00' },
      { currency: 'USD', balance: '3.25' }
    ],
    bonusWallets: [{ currency: 'CNY', balance: '2.50' }]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(host.projectBalance({ balance_infos: [] }))), {
    status: 'unavailable',
    reason: 'empty'
  });
});

test('Client apply registers cost session-panel row and independent menu item', () => {
  const dictionaries = {};
  const registered = [];
  const fakeCtx = {
    effect(setup) {
      return setup();
    },
    locale: {
      register(namespace, locale, dictionary) {
        assert.equal(namespace, 'deepseek-cost-widget');
        dictionaries[locale] = dictionary;
        return () => {
          delete dictionaries[locale];
        };
      },
      bind() {
        return (key) => key;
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
  clientPlugin.apply(fakeCtx);
  assert.equal(dictionaries.ru.costBrand, 'Текущая стоимость');
  assert.equal(dictionaries.en.costBrand, 'Current cost');
  assert.equal(dictionaries.ru.hideCost, 'Скрыть текущую стоимость');
  assert.equal(dictionaries.en.showCost, 'Show current cost');
  assert.equal(registered.length, 2);
  const byName = Object.fromEntries(registered.map((entry) => [entry.options.name, entry]));
  assert.deepEqual(Object.keys(byName).sort(), [
    'shell.overlay',
    'sidebar.panellist.actions'
  ]);
  assert.equal(byName['shell.overlay'].options.id, 'deepseek-cost-widget');
  assert.equal(byName['shell.overlay'].options.order, -101);
  assert.equal(typeof byName['shell.overlay'].component, 'function');
  assert.equal(byName['sidebar.panellist.actions'].options.id, 'deepseek-cost-widget-visibility');
  assert.equal(byName['sidebar.panellist.actions'].options.order, 100);
});

test('deepseek-flash prices use peak and half-price off-peak list rates', () => {
  const sample = usage(1_000_000, 1_000_000, 1_000_000);
  const peak = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample })]).view;
  assert.equal(peak.pricedAttempts, 1);
  assert.equal(peak.unpricedAttempts, 0);
  assert.equal(peak.tokens, 3_000_000);
  // 2 CNY cache miss + 0.04 CNY cache hit + 8 CNY output = 10.04 CNY.
  assert.equal(peak.cnyNano, 10_040_000_000);
  // 0.30 + 0.006 + 1.20 = 1.506 USD.
  assert.equal(peak.usdNano, 1_506_000_000);

  const offPeak = fold([messageEvent({ time: bj(2026, 12, 30, 8, 0), usage: sample })]).view;
  assert.equal(offPeak.cnyNano, parentHalf(peak.cnyNano));
  assert.equal(offPeak.usdNano, parentHalf(peak.usdNano));
  assert.equal(offPeak.tokens, peak.tokens);
});

test('cost breakdown separates the four billed buckets and adds up to the total', () => {
  const sample = usage(1_000_000, 1_000_000, 1_000_000, 500_000);
  const peak = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample })]).view;
  assert.equal(peak.breakdown.input.tokens, 1_000_000);
  assert.equal(peak.breakdown.cacheRead.tokens, 1_000_000);
  assert.equal(peak.breakdown.cacheWrite.tokens, 500_000);
  assert.equal(peak.breakdown.output.tokens, 1_000_000);
  // Uncached input: 2 CNY; cache read: 0.04 CNY; cache write at cache-miss
  // price: 1 CNY; output: 8 CNY.
  assert.equal(peak.breakdown.input.cnyNano, 2_000_000_000);
  assert.equal(peak.breakdown.cacheRead.cnyNano, 40_000_000);
  assert.equal(peak.breakdown.cacheWrite.cnyNano, 1_000_000_000);
  assert.equal(peak.breakdown.output.cnyNano, 8_000_000_000);
  assert.equal(peak.cnyNano, 11_040_000_000);
  const cnySum = Object.values(peak.breakdown).reduce((sum, line) => sum + line.cnyNano, 0);
  const usdSum = Object.values(peak.breakdown).reduce((sum, line) => sum + line.usdNano, 0);
  const tokenSum = Object.values(peak.breakdown).reduce((sum, line) => sum + line.tokens, 0);
  assert.equal(cnySum, peak.cnyNano);
  assert.equal(usdSum, peak.usdNano);
  assert.equal(tokenSum, peak.tokens);

  const offPeak = fold([messageEvent({ time: bj(2026, 12, 30, 8, 0), usage: sample })]).view;
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output']) {
    assert.equal(offPeak.breakdown[key].cnyNano, peak.breakdown[key].cnyNano / 2, key);
    assert.equal(offPeak.breakdown[key].usdNano, peak.breakdown[key].usdNano / 2, key);
  }
});

function parentHalf(value) {
  return value / 2;
}

function zeroBreakdown() {
  return {
    input: { tokens: 0, cnyNano: 0, usdNano: 0 },
    cacheRead: { tokens: 0, cnyNano: 0, usdNano: 0 },
    cacheWrite: { tokens: 0, cnyNano: 0, usdNano: 0 },
    output: { tokens: 0, cnyNano: 0, usdNano: 0 }
  };
}

test('deepseek-v4-pro prices and legacy flash aliases resolve to their tariffs', () => {
  const sample = usage(1_000_000, 1_000_000, 1_000_000);
  const pro = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample, model: 'deepseek-v4-pro' })]).view;
  assert.equal(pro.cnyNano, 36_300_000_000); // 9 + 0.30 + 27
  assert.equal(pro.usdNano, 5_324_000_000); // 1.32 + 0.044 + 3.96

  for (const alias of ['deepseek-v4-flash', 'deepseek-v4-flash-vision-exp']) {
    const aliasView = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample, model: alias })]).view;
    const flashView = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample, model: 'deepseek-flash' })]).view;
    assert.deepEqual(aliasView, flashView, alias);
  }
});

test('cache writes are charged as cache-miss input and unknown models stay unpriced', () => {
  const write = fold([messageEvent({
    time: bj(2026, 12, 30, 10, 0),
    usage: usage(0, 0, 0, 1_000_000)
  })]).view;
  assert.equal(write.cnyNano, 2_000_000_000);
  assert.equal(write.usdNano, 300_000_000);
  assert.equal(write.tokens, 1_000_000);

  const unknown = fold([messageEvent({
    time: bj(2026, 12, 30, 10, 0),
    usage: usage(100, 200),
    model: 'some-other-model'
  })]).view;
  assert.equal(unknown.pricedAttempts, 0);
  assert.equal(unknown.unpricedAttempts, 1);
  assert.equal(unknown.tokens, 300);
  assert.equal(unknown.cnyNano, 0);
  assert.equal(unknown.usdNano, 0);
});

test('weekends and covered Chinese holidays are off-peak, uncovered weekdays fall back to the weekly schedule', () => {
  const sample = usage(1_000_000, 0);
  const holiday = fold([messageEvent({ time: bj(2026, 10, 1, 10, 0), usage: sample })]).view;
  const weekend = fold([messageEvent({ time: bj(2026, 12, 26, 10, 0), usage: sample })]).view;
  const weekdayPeak = fold([messageEvent({ time: bj(2026, 12, 30, 10, 0), usage: sample })]).view;
  const uncoveredPeak = fold([messageEvent({ time: bj(2028, 1, 3, 10, 0), usage: sample })]).view;
  assert.equal(holiday.cnyNano, 1_000_000_000);
  assert.equal(weekend.cnyNano, 1_000_000_000);
  assert.equal(weekdayPeak.cnyNano, 2_000_000_000);
  assert.equal(uncoveredPeak.cnyNano, 2_000_000_000);
});

test('duplicate message samples and retry attempts never double-count', () => {
  const time = bj(2026, 12, 30, 10, 0);
  const first = messageEvent({ time, usage: usage(1000, 100) });
  let state = fold([first]);
  const firstView = state.view;
  state = applyCostEvent(state, first);
  assert.equal(state.view, firstView, 'identical replacement keeps the stored view');

  state = applyCostEvent(state, { type: 'llm/retry-started', time, data: { turn: 1, step: 1 } });
  assert.equal(state.view, firstView);
  state = applyCostEvent(state, attemptEvent({ time, usage: usage(2000, 200), finish: true }));
  state = applyCostEvent(state, messageEvent({ time, usage: usage(3000, 300) }));
  const expected = fold([
    messageEvent({ time, usage: usage(1000, 100), step: 1 }),
    messageEvent({ time, usage: usage(2000, 200), step: 2 }),
    messageEvent({ time, usage: usage(3000, 300), step: 3 })
  ]).view;
  assert.deepEqual(state.view, expected);
  assert.equal(state.view.pricedAttempts, 3);

  const withoutFinish = fold([
    attemptEvent({ time, usage: usage(500, 50) }),
    messageEvent({ time, usage: usage(500, 50) })
  ]).view;
  const once = fold([messageEvent({ time, usage: usage(500, 50) })]).view;
  assert.deepEqual(withoutFinish, once);
});

test('request headers attribute attempt usage without a committed message source', () => {
  const time = bj(2026, 12, 30, 10, 0);
  const view = fold([
    {
      type: 'request/header',
      time,
      data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } } }
    },
    attemptEvent({ time, usage: usage(1_000_000, 0), finish: true })
  ]).view;
  assert.equal(view.cnyNano, 9_000_000_000);
  assert.equal(view.usdNano, 1_320_000_000);
});

test('projection state survives JSON round-trip and rejects corrupt persisted values', () => {
  const time = bj(2026, 12, 30, 10, 0);
  const state = fold([
    messageEvent({ time, usage: usage(1234, 567, 89, 0) }),
    {
      type: 'request/header',
      time,
      data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } } }
    }
  ]);
  const restored = host.sessionCostProjectionDefinition.stateSchema.parse(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored, state);
  assert.deepEqual(host.sessionCostProjectionDefinition.wire.view(restored), state.view);

  const corrupt = JSON.parse(JSON.stringify(state));
  corrupt.view.cnyNano = -1;
  assert.throws(() => host.sessionCostProjectionDefinition.stateSchema.parse(corrupt));
});

test('Host holiday calendar keeps the covered 2026-2027 periods', () => {
  assert.deepEqual([...host.__testing.COVERED_YEARS], [2026, 2027]);
  assert.equal(HOLIDAY_DAYS.size, 62);
});

test('Client cost formatting, session selection, and cost projection reading', () => {
  assert.equal(client.resolveLocaleTag('ru'), 'ru-RU');
  assert.equal(client.resolveLocaleTag('en'), 'en-US');
  assert.equal(client.formatCostNano(1_500_000_000, '¥', 'ru-RU'), '¥1,5');
  assert.equal(client.formatCostNano(40_000_000, '¥', 'en-US'), '¥0.04');
  assert.equal(client.formatCostNano(50_000, '$', 'en-US'), '<$0.0001');
  assert.equal(client.formatCostNano(0, '¥', 'en-US'), '¥0');
  assert.match(client.formatCompactTokens(1234, 'en-US'), /^1\.2K$/);
  assert.match(client.formatCompactTokens(1234, 'ru-RU'), /^1,2\s/);
  assert.equal(client.formatEffectivePrice(2_000_000_000, 1_000_000, 'en-US'), '≈ ¥2/1M');
  assert.equal(client.formatEffectivePrice(40_000_000, 1_000_000, 'en-US'), '≈ ¥0.04/1M');
  assert.equal(client.formatEffectivePrice(40_000_000, 1_000_000, 'ru-RU'), '≈ ¥0,04/1M');
  assert.equal(client.formatEffectivePrice(40_000_000, 0, 'en-US'), '—');
  assert.equal(client.formatBalanceAmount('1234.567', 'CNY', 'en-US'), '¥1,234.56');
  assert.equal(client.formatBalanceAmount('0.005', 'CNY', 'en-US'), '<¥0.01');
  assert.equal(client.formatBalanceAmount('0', 'USD', 'en-US'), '$0.00');
  assert.equal(client.formatBalanceAmount('-0.005', 'CNY', 'en-US'), '-¥0.01');
  assert.deepEqual(JSON.parse(JSON.stringify(client.sumWalletTotals([
    { currency: 'CNY', balance: '10.5' },
    { currency: 'CNY', balance: '2.25' },
    { currency: 'USD', balance: '1' }
  ]))), [
    { currency: 'CNY', amount: 12.75 },
    { currency: 'USD', amount: 1 }
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(client.formatWalletTotals([
    { currency: 'CNY', balance: '10.5' },
    { currency: 'CNY', balance: '2.25' },
    { currency: 'USD', balance: '1' }
  ], 'en-US'))), ['¥12.75', '$1.00']);
  assert.deepEqual(JSON.parse(JSON.stringify(client.formatWalletTotals([
    { currency: 'USD', balance: '0' },
    { currency: 'CNY', balance: '113.84' }
  ], 'en-US'))), ['¥113.84']);
  // Expanded points up (collapse); collapsed points down (expand).
  assert.equal(client.disclosureChevronPath(true), 'M6 15l6-6 6 6');
  assert.equal(client.disclosureChevronPath(false), 'M6 9l6 6 6-6');

  const listState = {
    byId: {
      other: { id: 'other', retainedBy: { mainView: 0 } },
      active: {
        id: 'active',
        retainedBy: { mainView: 1 },
        projectionValues: { deepseekPricingCost: { cnyNano: 1, usdNano: 2, tokens: 3, pricedAttempts: 1, unpricedAttempts: 0, breakdown: zeroBreakdown() } }
      }
    },
    projectionsBySession: {
      active: { values: { deepseekPricingCost: { cnyNano: 10, usdNano: 20, tokens: 30, pricedAttempts: 2, unpricedAttempts: 0, breakdown: zeroBreakdown() } } }
    }
  };
  assert.equal(client.findMainSessionId(listState), 'active');
  assert.deepEqual(JSON.parse(JSON.stringify(client.readSessionCost(listState, 'active'))), {
    cnyNano: 10, usdNano: 20, tokens: 30, pricedAttempts: 2, unpricedAttempts: 0, breakdown: zeroBreakdown()
  });
  const fallback = {
    byId: listState.byId,
    projectionsBySession: {}
  };
  assert.equal(client.readSessionCost(fallback, 'active').cnyNano, 1);
  assert.equal(client.readSessionCost({ byId: listState.byId, projectionsBySession: {} }, 'other'), undefined);
  assert.equal(client.findMainSessionId({ byId: { other: { id: 'other', retainedBy: {} } } }), undefined);
});

test('cost visibility has its own persisted key', () => {
  assert.equal(client.COST_VISIBILITY_STORAGE_KEY, 'deepseek-pricing-widget.cost.visible');
  assert.equal(client.COST_PROJECTION_KEY, 'deepseekPricingCost');
  const storage = {
    data: {},
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(this.data, key) ? this.data[key] : null;
    },
    setItem(key, value) {
      this.data[key] = String(value);
    }
  };
  const cost = client.createVisibilityStore(storage);
  assert.equal(cost.getSnapshot(), true);
  cost.toggle();
  assert.equal(cost.getSnapshot(), false);
  assert.equal(storage.data[client.COST_VISIBILITY_STORAGE_KEY], 'false');
  const restored = client.createVisibilityStore(storage);
  assert.equal(restored.getSnapshot(), false);
});
