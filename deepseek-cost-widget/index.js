/**
 * Host half of the bundle.
 *
 * Registers the `deepseekPricingCost` session projection: the whole durable
 * session log folded into the list-price cost of the current chat. Provider
 * usage on each settled assistant attempt is priced by the request model and
 * by the DeepSeek peak/off-peak window in force at the settlement time.
 *
 * The projection is a plain JSON state so DSH can checkpoint and replay it.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BEIJING_OFFSET_MS = 8 * HOUR_MS;
const PEAK_WINDOWS = [[9, 12], [14, 18]];
const COVERED_YEARS = new Set([2026, 2027]);

// Same official 2026 and 2027 State Council holiday periods as the Client
// tariff card. Duplicated here because Host and Client modules are packaged
// separately; test/cost.test.cjs asserts both calendars stay identical.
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

function beijingParts(instantMs) {
  const date = new Date(instantMs + BEIJING_OFFSET_MS);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const dayOfMonth = date.getUTCDate();
  return {
    year,
    dayKey: Date.UTC(year, month, dayOfMonth),
    weekday: date.getUTCDay(),
    minutesOfDay: date.getUTCHours() * 60 + date.getUTCMinutes()
  };
}

/** Whether the DeepSeek list price for this instant is the peak price. */
function isPeakAt(instantMs) {
  if (typeof instantMs !== 'number' || !Number.isFinite(instantMs)) return false;
  const parts = beijingParts(instantMs);
  if (parts.weekday < 1 || parts.weekday > 5) return false;
  if (HOLIDAY_DAYS.has(parts.dayKey)) return false;
  return PEAK_WINDOWS.some(([startHour, endHour]) =>
    parts.minutesOfDay >= startHour * 60 && parts.minutesOfDay < endHour * 60);
}

/**
 * Peak list prices per one million tokens, converted to integer nano-currency
 * per token: pricePerMillion * 1000. Off-peak prices are exactly half.
 * Source: https://api-docs.deepseek.com/zh-cn/quick_start/pricing
 *         https://api-docs.deepseek.com/quick_start/pricing (checked 2026-12-31).
 */
const MODEL_PRICES = {
  'deepseek-flash': {
    cny: { cacheHit: 40, cacheMiss: 2000, output: 8000 }, // 0.04 / 2 / 8 CNY
    usd: { cacheHit: 6, cacheMiss: 300, output: 1200 } // 0.006 / 0.30 / 1.20 USD
  },
  'deepseek-v4-pro': {
    cny: { cacheHit: 300, cacheMiss: 9000, output: 27000 }, // 0.30 / 9 / 27 CNY
    usd: { cacheHit: 44, cacheMiss: 1320, output: 3960 } // 0.044 / 1.32 / 3.96 USD
  }
};

const MODEL_ALIASES = {
  'deepseek-v4-flash': 'deepseek-flash',
  'deepseek-v4-flash-vision-exp': 'deepseek-flash'
};

function pricesForModel(model) {
  if (typeof model !== 'string' || model.length === 0) return undefined;
  const key = MODEL_ALIASES[model] ?? model;
  return MODEL_PRICES[key];
}

function nonNegativeCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

function bucketsFromUsage(usage) {
  return {
    uncachedInputTokens: nonNegativeCount(usage.inputTokens),
    outputTokens: nonNegativeCount(usage.outputTokens),
    cacheReadTokens: nonNegativeCount(usage.cacheReadTokens),
    cacheWriteTokens: nonNegativeCount(usage.cacheWriteTokens)
  };
}

function bucketsEqual(left, right) {
  return left.uncachedInputTokens === right.uncachedInputTokens
    && left.outputTokens === right.outputTokens
    && left.cacheReadTokens === right.cacheReadTokens
    && left.cacheWriteTokens === right.cacheWriteTokens;
}

function streamChunkFrame(frame) {
  if (frame === null || typeof frame !== 'object') return undefined;
  if (frame.chunk !== null && typeof frame.chunk === 'object') return frame.chunk;
  return frame;
}

function lastStreamChunk(stream, type) {
  if (!Array.isArray(stream)) return undefined;
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const chunk = streamChunkFrame(stream[index]);
    if (chunk !== undefined && chunk.type === type) return chunk;
  }
  return undefined;
}

/** The usage one durable assistant settlement reports for its attempt. */
function usageOf(event) {
  if (event.type === 'assistant/message' && event.data.usage !== undefined) {
    return event.data.usage;
  }
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined;
  const chunk = lastStreamChunk(event.data.stream, 'usage');
  return chunk !== undefined ? chunk.usage : undefined;
}

function routeFromHeader(event) {
  const config = event.data && event.data.header && event.data.header.config;
  if (config === null || typeof config !== 'object') return undefined;
  if (typeof config.provider !== 'string' || typeof config.model !== 'string') return undefined;
  if (config.provider.length === 0 || config.model.length === 0) return undefined;
  return { provider: config.provider, model: config.model };
}

function routeFromMessage(event) {
  const source = event.data && event.data.message && event.data.message.source;
  if (source === null || typeof source !== 'object') return undefined;
  if (typeof source.provider !== 'string' || typeof source.model !== 'string') return undefined;
  if (source.provider.length === 0 || source.model.length === 0) return undefined;
  return { provider: source.provider, model: source.model };
}

function sameRoute(left, right) {
  return left !== null && right !== undefined
    && left.provider === right.provider
    && left.model === right.model;
}

/**
 * Price one attempt's usage. Returns `priced: false` when the model has no
 * tariff in this bundle, while still counting its tokens.
 */
function priceAttempt(usage, route, time) {
  const buckets = bucketsFromUsage(usage);
  const tokens = buckets.uncachedInputTokens + buckets.outputTokens
    + buckets.cacheReadTokens + buckets.cacheWriteTokens;
  const prices = route === null || route === undefined ? undefined : pricesForModel(route.model);
  if (prices === undefined) {
    return { priced: false, cnyNano: 0, usdNano: 0, tokens, buckets, breakdown: emptyBreakdown() };
  }
  const divisor = isPeakAt(time) ? 1 : 2;
  const line = (lineTokens, cnyRate, usdRate) => ({
    tokens: lineTokens,
    cnyNano: Math.floor(lineTokens * cnyRate / divisor),
    usdNano: Math.floor(lineTokens * usdRate / divisor)
  });
  const breakdown = {
    input: line(buckets.uncachedInputTokens, prices.cny.cacheMiss, prices.usd.cacheMiss),
    cacheRead: line(buckets.cacheReadTokens, prices.cny.cacheHit, prices.usd.cacheHit),
    cacheWrite: line(buckets.cacheWriteTokens, prices.cny.cacheMiss, prices.usd.cacheMiss),
    output: line(buckets.outputTokens, prices.cny.output, prices.usd.output)
  };
  const cnyNano = breakdown.input.cnyNano + breakdown.cacheRead.cnyNano
    + breakdown.cacheWrite.cnyNano + breakdown.output.cnyNano;
  const usdNano = breakdown.input.usdNano + breakdown.cacheRead.usdNano
    + breakdown.cacheWrite.usdNano + breakdown.output.usdNano;
  return {
    priced: true,
    cnyNano,
    usdNano,
    tokens,
    buckets,
    breakdown
  };
}

const BREAKDOWN_KEYS = ['input', 'cacheRead', 'cacheWrite', 'output'];

function emptyLine() {
  return { tokens: 0, cnyNano: 0, usdNano: 0 };
}

function emptyBreakdown() {
  return {
    input: emptyLine(),
    cacheRead: emptyLine(),
    cacheWrite: emptyLine(),
    output: emptyLine()
  };
}

function emptyView() {
  return {
    cnyNano: 0,
    usdNano: 0,
    tokens: 0,
    pricedAttempts: 0,
    unpricedAttempts: 0,
    breakdown: emptyBreakdown()
  };
}

export function createInitialCostState() {
  return { view: emptyView(), last: null, route: null };
}

function withRoute(state, route) {
  if (route === undefined || sameRoute(state.route, route)) return state;
  return { ...state, route };
}

function replaceAttempt(state, previous, next) {
  const view = state.view;
  const previousBreakdown = previous === undefined ? undefined : previous.breakdown;
  const breakdown = {};
  for (const key of BREAKDOWN_KEYS) {
    const base = view.breakdown[key];
    const old = previousBreakdown === undefined ? emptyLine() : previousBreakdown[key];
    const add = next.breakdown[key];
    breakdown[key] = {
      tokens: base.tokens - old.tokens + add.tokens,
      cnyNano: base.cnyNano - old.cnyNano + add.cnyNano,
      usdNano: base.usdNano - old.usdNano + add.usdNano
    };
  }
  const nextView = {
    cnyNano: view.cnyNano - (previous === undefined ? 0 : previous.cnyNano) + next.cnyNano,
    usdNano: view.usdNano - (previous === undefined ? 0 : previous.usdNano) + next.usdNano,
    tokens: view.tokens - (previous === undefined ? 0 : previous.tokens) + next.tokens,
    pricedAttempts: view.pricedAttempts - (previous === undefined ? 0 : Number(previous.priced)) + Number(next.priced),
    unpricedAttempts: view.unpricedAttempts - (previous === undefined ? 0 : Number(!previous.priced)) + Number(!next.priced),
    breakdown
  };
  return nextView;
}

/**
 * Fold one committed session event. Every uninteresting event returns the same
 * state reference. Settlement replacement mirrors the built-in `tokenUsage`
 * projection so streaming samples, retries, and final messages never
 * double-count one billed attempt.
 */
export function applyCostEvent(state, event) {
  let next = state;

  if (event.type === 'request/header') {
    next = withRoute(next, routeFromHeader(event));
  }

  if (event.type === 'llm/retry-started') {
    if (next.last !== null && next.last.turn === event.data.turn && next.last.step === event.data.step) {
      return { ...next, last: null };
    }
    return next;
  }

  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return next;

  const usage = usageOf(event);
  if (usage === undefined) return next;

  const explicitlyRouted = event.type === 'assistant/message' && routeFromMessage(event) !== undefined;
  if (explicitlyRouted) next = withRoute(next, routeFromMessage(event));

  const attempt = priceAttempt(usage, next.route, event.time);
  const { turn, step } = event.data;
  const previous = next.last !== null && next.last.turn === turn && next.last.step === step
    ? next.last
    : undefined;
  const closesSlot = event.type === 'assistant/attempt'
    && lastStreamChunk(event.data.stream, 'finish') !== undefined;
  const last = closesSlot
    ? null
    : {
      turn,
      step,
      buckets: attempt.buckets,
      priced: attempt.priced,
      tokens: attempt.tokens,
      cnyNano: attempt.cnyNano,
      usdNano: attempt.usdNano,
      breakdown: attempt.breakdown
    };

  if (previous !== undefined && bucketsEqual(previous.buckets, attempt.buckets)) {
    if (last === null) return { ...next, last };
    const samePrice = previous.priced === attempt.priced
      && previous.cnyNano === attempt.cnyNano
      && previous.usdNano === attempt.usdNano;
    if (samePrice) return next;
    // The token counters are unchanged, but the final sample now carries an
    // authoritative route or tariff-boundary time. Replace only the price.
    return { ...next, view: replaceAttempt(next, previous, attempt), last };
  }

  return {
    ...next,
    view: replaceAttempt(next, previous, attempt),
    last
  };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertNonNegativeSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('deepseekPricingCost: ' + label + ' must be a non-negative safe integer');
  }
  return value;
}

function parseView(value) {
  if (!isObject(value)) throw new Error('deepseekPricingCost: view must be an object');
  return {
    cnyNano: assertNonNegativeSafeInteger(value.cnyNano, 'view.cnyNano'),
    usdNano: assertNonNegativeSafeInteger(value.usdNano, 'view.usdNano'),
    tokens: assertNonNegativeSafeInteger(value.tokens, 'view.tokens'),
    pricedAttempts: assertNonNegativeSafeInteger(value.pricedAttempts, 'view.pricedAttempts'),
    unpricedAttempts: assertNonNegativeSafeInteger(value.unpricedAttempts, 'view.unpricedAttempts'),
    breakdown: parseBreakdown(value.breakdown, 'view.breakdown')
  };
}

function parseBreakdownLine(value, label) {
  if (!isObject(value)) throw new Error('deepseekPricingCost: ' + label + ' must be an object');
  return {
    tokens: assertNonNegativeSafeInteger(value.tokens, label + '.tokens'),
    cnyNano: assertNonNegativeSafeInteger(value.cnyNano, label + '.cnyNano'),
    usdNano: assertNonNegativeSafeInteger(value.usdNano, label + '.usdNano')
  };
}

function parseBreakdown(value, label) {
  if (!isObject(value)) throw new Error('deepseekPricingCost: ' + label + ' must be an object');
  const breakdown = {};
  for (const key of BREAKDOWN_KEYS) {
    breakdown[key] = parseBreakdownLine(value[key], label + '.' + key);
  }
  return breakdown;
}

function parseBuckets(value) {
  if (!isObject(value)) throw new Error('deepseekPricingCost: last.buckets must be an object');
  return {
    uncachedInputTokens: assertNonNegativeSafeInteger(value.uncachedInputTokens, 'last.buckets.uncachedInputTokens'),
    outputTokens: assertNonNegativeSafeInteger(value.outputTokens, 'last.buckets.outputTokens'),
    cacheReadTokens: assertNonNegativeSafeInteger(value.cacheReadTokens, 'last.buckets.cacheReadTokens'),
    cacheWriteTokens: assertNonNegativeSafeInteger(value.cacheWriteTokens, 'last.buckets.cacheWriteTokens')
  };
}

function parseRoute(value) {
  if (value === null) return null;
  if (!isObject(value) || typeof value.provider !== 'string' || typeof value.model !== 'string') {
    throw new Error('deepseekPricingCost: route must be null or a provider/model pair');
  }
  return { provider: value.provider, model: value.model };
}

function parseLast(value) {
  if (value === null) return null;
  if (!isObject(value)) throw new Error('deepseekPricingCost: last must be null or an object');
  return {
    turn: assertNonNegativeSafeInteger(value.turn, 'last.turn'),
    step: assertNonNegativeSafeInteger(value.step, 'last.step'),
    buckets: parseBuckets(value.buckets),
    priced: Boolean(value.priced),
    tokens: assertNonNegativeSafeInteger(value.tokens, 'last.tokens'),
    cnyNano: assertNonNegativeSafeInteger(value.cnyNano, 'last.cnyNano'),
    usdNano: assertNonNegativeSafeInteger(value.usdNano, 'last.usdNano'),
    breakdown: parseBreakdown(value.breakdown, 'last.breakdown')
  };
}

function parseCostState(value) {
  if (!isObject(value)) throw new Error('deepseekPricingCost: state must be an object');
  return {
    view: parseView(value.view),
    last: parseLast(value.last),
    route: parseRoute(value.route)
  };
}

// The projection registry only calls `parse` on these boundaries. The local
// package deliberately stays dependency-free; the validators above are the
// narrow Zod-compatible surface the registry needs for this unit.
const costStateSchema = { parse: parseCostState };
const costViewSchema = { parse: parseView };

/** The `deepseekPricingCost` unit registered on `ctx.sessionProjections`. */
export const sessionCostProjectionDefinition = {
  key: 'deepseekPricingCost',
  stateVersion: 2,
  stateSchema: costStateSchema,
  init: () => createInitialCostState(),
  apply: applyCostEvent,
  wire: {
    viewSchema: costViewSchema,
    view: (state) => state.view
  }
};

export const inject = ['sessionProjections'];

const BALANCE_ROUTE = '/api/deepseek-cost-widget/balance';
const BALANCE_CACHE_MS = 30_000;

function sendJson(res, status, value) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(value));
}

/**
 * Project the documented DeepSeek API-key balance response into the same
 * wallet shape the account service uses. Gift credit stays separate from
 * topped-up credit so the Client can sum both without losing the breakdown.
 */
export function projectBalance(data) {
  if (data === null || typeof data !== 'object' || !Array.isArray(data.balance_infos)) {
    return { status: 'unavailable', reason: 'invalid' };
  }
  const value = [];
  const bonusWallets = [];
  for (const info of data.balance_infos) {
    if (info === null || typeof info !== 'object') continue;
    if (info.currency !== 'CNY' && info.currency !== 'USD') continue;
    const topped = typeof info.topped_up_balance === 'string' ? info.topped_up_balance : undefined;
    const granted = typeof info.granted_balance === 'string' ? info.granted_balance : undefined;
    const total = typeof info.total_balance === 'string' ? info.total_balance : undefined;
    if (topped !== undefined && granted !== undefined) {
      value.push({ currency: info.currency, balance: topped });
      bonusWallets.push({ currency: info.currency, balance: granted });
    } else if (total !== undefined) {
      value.push({ currency: info.currency, balance: total });
    } else if (topped !== undefined) {
      value.push({ currency: info.currency, balance: topped });
    }
  }
  if (value.length === 0 && bonusWallets.length === 0) {
    return { status: 'unavailable', reason: 'empty' };
  }
  return { status: 'ready', value, bonusWallets };
}

async function fetchApiKeyBalance(deepseekAuth) {
  let authorization;
  try {
    authorization = await deepseekAuth.authorize({
      consumer: 'deepseek-cost-widget',
      accepts: ['api-key'],
      billing: 'api-key',
      destination: { path: '/user/balance' }
    }, AbortSignal.timeout(15_000));
  } catch {
    return { status: 'unavailable', reason: 'credential' };
  }
  if (authorization === undefined) {
    return { status: 'unavailable', reason: 'no-credential' };
  }
  let response;
  try {
    response = await fetch(authorization.endpoint, {
      method: 'GET',
      headers: authorization.headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000)
    });
  } catch {
    return { status: 'unavailable', reason: 'network' };
  }
  if (response.status === 401 || response.status === 403) {
    try {
      await authorization.reject?.();
    } catch {
      // The balance route reports its own failure; credential cleanup stays best effort.
    }
    return { status: 'unavailable', reason: 'unauthorized' };
  }
  if (!response.ok) return { status: 'unavailable', reason: 'http' };
  let data;
  try {
    data = await response.json();
  } catch {
    return { status: 'unavailable', reason: 'invalid' };
  }
  return projectBalance(data);
}

export async function apply(ctx) {
  await ctx.sessionProjections.register(sessionCostProjectionDefinition);
  if (typeof ctx.inject !== 'function') return;
  ctx.inject(['webServer', 'deepseekAuth'], (webCtx) => {
    const cache = { at: 0, value: undefined, pending: undefined };
    const getBalance = () => {
      const now = Date.now();
      if (cache.value !== undefined && now - cache.at < BALANCE_CACHE_MS) return Promise.resolve(cache.value);
      if (cache.pending !== undefined) return cache.pending;
      const pending = fetchApiKeyBalance(webCtx.deepseekAuth)
        .then((value) => {
          cache.value = value;
          cache.at = Date.now();
          return value;
        })
        .finally(() => {
          if (cache.pending === pending) cache.pending = undefined;
        });
      cache.pending = pending;
      return pending;
    };
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: BALANCE_ROUTE,
      auth: 'required',
      handler: async (req, res, peer) => {
        if (peer?.principal?.kind !== 'owner') {
          sendJson(res, 403, { status: 'unavailable', reason: 'forbidden' });
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('allow', 'GET');
          res.end();
          return;
        }
        let value;
        try {
          value = await getBalance();
        } catch {
          value = { status: 'unavailable', reason: 'failed' };
        }
        sendJson(res, 200, value);
      }
    }), 'deepseek-cost-widget: GET /api/deepseek-cost-widget/balance');
  });
}

export const __testing = Object.freeze({
  HOLIDAY_RANGES,
  HOLIDAY_DAYS,
  COVERED_YEARS,
  BEIJING_OFFSET_MS,
  MODEL_PRICES,
  MODEL_ALIASES,
  isPeakAt,
  pricesForModel,
  priceAttempt,
  createInitialCostState,
  applyCostEvent,
  parseCostState,
  parseView
});
