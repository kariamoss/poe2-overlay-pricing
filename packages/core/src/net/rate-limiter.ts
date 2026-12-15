import { normalizeHeaders, type HttpRequest, type HttpResponse, type HttpTransport } from './http-transport.js';

export interface RateLimitTriplet {
  count: number;
  periodSeconds: number;
  restrictedSeconds: number;
}

export interface RuleTierBucket {
  rule: string;
  maxHits: number;
  periodSeconds: number;
  restrictedSeconds: number;
  hitTimestamps: number[];
  restrictedUntilMs: number;
}

interface PolicyBucketState {
  rules: Map<string, RuleTierBucket[]>;
  retryAfterUntilMs: number;
  queue: Promise<void>;
}

export interface RateLimitGuardOptions {
  /** Maximum base wait time before tripping the circuit breaker (default: 5000 ms). */
  maxWaitMs?: number;
  /** Safety margin added to any wait duration to avoid edge bans (default: 500 ms). */
  safetyMarginMs?: number;
  /** Clock provider (defaults to Date.now). */
  now?: () => number;
  /** Sleep provider (defaults to global setTimeout). */
  sleep?: (ms: number) => Promise<void>;
}

export interface WrapTransportOptions {
  /** Automatically perform 1 retry on HTTP 429 when wait <= `max429RetryWaitMs` (default: false) */
  retryOn429?: boolean;
  /** Maximum Retry-After / restriction wait eligible for automatic 429 retry (default: 5000 ms) */
  max429RetryWaitMs?: number;
}

export interface SerializedRuleTierBucket {
  rule: string;
  maxHits: number;
  periodSeconds: number;
  restrictedSeconds: number;
  hitTimestamps: number[];
  restrictedUntilMs: number;
}

export interface SerializedPolicyState {
  retryAfterUntilMs: number;
  rules: Record<string, SerializedRuleTierBucket[]>;
}

export interface RateLimitTierSummary {
  policy: string;
  rule: string;
  hits: number;
  maxHits: number;
  periodSeconds: number;
  restrictedSeconds: number;
  utilization: number;
  restrictedRemainingMs: number;
}

export interface SerializedRateLimitState {
  version: 1;
  savedAt: number;
  policies: Record<string, SerializedPolicyState>;
}

export class RateLimitExceededError extends Error {
  readonly status = 428;
  readonly policy: string;
  readonly retryAfterMs: number;
  readonly rule: string | undefined;

  constructor(policy: string, retryAfterMs: number, rule?: string) {
    const rulePart = rule ? ` (rule: ${rule})` : '';
    super(
      `Rate limit wait budget exceeded for policy "${policy}"${rulePart}; retry after ${Math.ceil(retryAfterMs)}ms`,
    );
    this.name = 'RateLimitExceededError';
    this.policy = policy;
    this.retryAfterMs = retryAfterMs;
    this.rule = rule;
  }
}

const DEFAULT_MAX_WAIT_MS = 5000;
const DEFAULT_SAFETY_MARGIN_MS = 500;

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  const timerFn = (globalThis as { setTimeout?: (cb: () => void, delay: number) => unknown }).setTimeout;
  if (typeof timerFn !== 'function') {
    return Promise.reject(new Error('No setTimeout implementation available; pass options.sleep'));
  }
  return new Promise((resolve) => {
    timerFn(resolve, ms);
  });
}

/**
 * Parse comma-separated GGG rate-limit triplets (`count:periodSeconds:restrictedSeconds`).
 */
export function parseRateLimitTriplets(headerValue: string | undefined): RateLimitTriplet[] {
  if (!headerValue) {
    return [];
  }
  const triplets: RateLimitTriplet[] = [];
  for (const part of headerValue.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const segments = trimmed.split(':');
    if (segments.length !== 3) {
      continue;
    }
    const count = Number(segments[0]);
    const periodSeconds = Number(segments[1]);
    const restrictedSeconds = Number(segments[2]);
    if (
      !Number.isFinite(count) ||
      !Number.isFinite(periodSeconds) ||
      !Number.isFinite(restrictedSeconds) ||
      count < 0 ||
      periodSeconds <= 0 ||
      restrictedSeconds < 0
    ) {
      continue;
    }
    triplets.push({ count, periodSeconds, restrictedSeconds });
  }
  return triplets;
}

/**
 * Parse HTTP `retry-after` header value (seconds or HTTP date) into milliseconds from `now`.
 */
export function parseRetryAfterMs(headerValue: string | undefined, now: number): number | null {
  if (!headerValue) {
    return null;
  }
  const trimmed = headerValue.trim();
  if (!trimmed) {
    return null;
  }
  const numericSeconds = Number(trimmed);
  if (Number.isFinite(numericSeconds)) {
    return Math.max(0, numericSeconds * 1000);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - now);
  }
  return null;
}

/**
 * In-memory GGG rate-limit guard implementing sliding-window tracking,
 * multi-rule/multi-tier triplet parsing, Retry-After handling,
 * and a 428 circuit-breaker when required waits exceed `maxWaitMs`.
 */
export class RateLimitGuard {
  private readonly policies = new Map<string, PolicyBucketState>();
  private readonly maxWaitMs: number;
  private readonly safetyMarginMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: RateLimitGuardOptions = {}) {
    this.maxWaitMs = options.maxWaitMs ?? DEFAULT_MAX_WAIT_MS;
    this.safetyMarginMs = options.safetyMarginMs ?? DEFAULT_SAFETY_MARGIN_MS;
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? defaultSleep;
  }

  /**
   * Wait for an available slot under `policy`, or throw `RateLimitExceededError` (status 428)
   * if the required delay exceeds `maxWaitMs`.
   */
  async acquire(policy: string): Promise<void> {
    const state = this.getOrCreatePolicyState(policy);

    const run = state.queue.then(async () => {
      await this.waitAndReserve(policy, state);
    });

    // Keep queue alive even when an individual acquire rejects with 428
    state.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Parse GGG rate-limit headers from an HTTP response and update in-memory buckets.
   */
  recordResponse(
    response: Pick<HttpResponse, 'status' | 'headers'>,
    fallbackPolicy?: string,
  ): void {
    const now = this.now();
    const headers = normalizeHeaders(response.headers);
    const policyName = headers['x-rate-limit-policy']?.trim() || fallbackPolicy;
    if (!policyName) {
      return;
    }

    const state = this.getOrCreatePolicyState(policyName);

    const retryAfterMs = parseRetryAfterMs(headers['retry-after'], now);
    if (retryAfterMs !== null) {
      state.retryAfterUntilMs = Math.max(state.retryAfterUntilMs, now + retryAfterMs);
    }

    const rulesHeader = headers['x-rate-limit-rules'];
    if (!rulesHeader) {
      return;
    }

    const ruleNames = rulesHeader
      .split(',')
      .map((r) => r.trim())
      .filter((r) => r.length > 0);

    for (const ruleName of ruleNames) {
      const ruleKey = ruleName.toLowerCase();
      const limitTriplets = parseRateLimitTriplets(headers[`x-rate-limit-${ruleKey}`]);
      const stateTriplets = parseRateLimitTriplets(headers[`x-rate-limit-${ruleKey}-state`]);

      if (limitTriplets.length === 0) {
        continue;
      }

      const existingTiers = state.rules.get(ruleKey) ?? [];
      const updatedTiers: RuleTierBucket[] = [];

      for (let i = 0; i < limitTriplets.length; i++) {
        const limit = limitTriplets[i]!;
        const stateMatch =
          stateTriplets.find((s) => s.periodSeconds === limit.periodSeconds) ??
          stateTriplets[i];

        const prevTier = existingTiers.find(
          (t) => t.periodSeconds === limit.periodSeconds,
        );

        const tier: RuleTierBucket = prevTier
          ? {
              rule: ruleName,
              maxHits: limit.count,
              periodSeconds: limit.periodSeconds,
              restrictedSeconds: limit.restrictedSeconds,
              hitTimestamps: prevTier.hitTimestamps,
              restrictedUntilMs: prevTier.restrictedUntilMs,
            }
          : {
              rule: ruleName,
              maxHits: limit.count,
              periodSeconds: limit.periodSeconds,
              restrictedSeconds: limit.restrictedSeconds,
              hitTimestamps: [],
              restrictedUntilMs: 0,
            };

        this.pruneExpiredHits(tier, now);

        if (stateMatch) {
          if (stateMatch.restrictedSeconds > 0) {
            tier.restrictedUntilMs = Math.max(
              tier.restrictedUntilMs,
              now + stateMatch.restrictedSeconds * 1000,
            );
          }

          const serverHits = Math.max(0, Math.floor(stateMatch.count));
          // Always take Math.max(localHits, serverHits) so out-of-band PoE2 / browser requests
          // are reflected across all tiers (short, medium, long) without erasing local reservations.
          if (tier.hitTimestamps.length < serverHits) {
            const missing = serverHits - tier.hitTimestamps.length;
            for (let k = 0; k < missing; k++) {
              tier.hitTimestamps.push(now);
            }
          }
        }

        updatedTiers.push(tier);
      }

      state.rules.set(ruleKey, updatedTiers);
    }
  }

  /**
   * Current highest bucket utilization in [0, 1] across all rules/tiers of `policy`.
   */
  getBucketUtilization(policy: string): number {
    const state = this.policies.get(policy);
    if (!state) {
      return 0;
    }

    const now = this.now();
    if (state.retryAfterUntilMs > now) {
      return 1;
    }

    let maxUtil = 0;
    for (const tiers of state.rules.values()) {
      for (const tier of tiers) {
        this.pruneExpiredHits(tier, now);
        if (tier.restrictedUntilMs > now) {
          return 1;
        }
        if (tier.maxHits <= 0) {
          return 1;
        }
        const util = Math.min(1, tier.hitTimestamps.length / tier.maxHits);
        if (util > maxUtil) {
          maxUtil = util;
        }
      }
    }
    return maxUtil;
  }

  /**
   * Required base wait time in milliseconds before the next request under `policy` can proceed.
   */
  getRequiredWaitMs(policy: string): number {
    const state = this.policies.get(policy);
    if (!state) {
      return 0;
    }
    const now = this.now();
    return this.computeRequiredWait(state, now).requiredBaseWaitMs;
  }

  /**
   * Return the maximum bucket utilization in [0, 1], maximum active cooldown/wait,
   * and per-tier telemetry across all matching policies (or all tracked policies if none specified).
   */
  getAggregateStatus(policies?: readonly string[]): {
    maxUtilization: number;
    cooldownMs: number;
    tiers: RateLimitTierSummary[];
  } {
    const targetNames =
      policies && policies.length > 0
        ? Array.from(new Set(policies))
        : Array.from(this.policies.keys());

    let maxUtilization = 0;
    let cooldownMs = 0;
    const tiers: RateLimitTierSummary[] = [];
    const now = this.now();

    for (const name of targetNames) {
      const util = this.getBucketUtilization(name);
      if (util > maxUtilization) {
        maxUtilization = util;
      }
      const state = this.policies.get(name);
      if (state) {
        const wait = this.computeRequiredWait(state, now).requiredBaseWaitMs;
        if (wait > cooldownMs) {
          cooldownMs = wait;
        }
        for (const ruleTiers of state.rules.values()) {
          for (const tier of ruleTiers) {
            this.pruneExpiredHits(tier, now);
            const restrictedRemainingMs =
              tier.restrictedUntilMs > now ? tier.restrictedUntilMs - now : 0;
            const tierUtil =
              restrictedRemainingMs > 0 || tier.maxHits <= 0
                ? 1
                : Math.min(1, tier.hitTimestamps.length / tier.maxHits);
            tiers.push({
              policy: name,
              rule: tier.rule,
              hits: tier.hitTimestamps.length,
              maxHits: tier.maxHits,
              periodSeconds: tier.periodSeconds,
              restrictedSeconds: tier.restrictedSeconds,
              utilization: tierUtil,
              restrictedRemainingMs,
            });
          }
        }
      }
    }

    return { maxUtilization, cooldownMs, tiers };
  }

  /**
   * Serialize active rate-limit buckets and cooldown timestamps for persistence across runs.
   */
  exportState(): SerializedRateLimitState {
    const now = this.now();
    const policies: Record<string, SerializedPolicyState> = {};

    for (const [policyName, state] of this.policies.entries()) {
      const serializedRules: Record<string, SerializedRuleTierBucket[]> = {};
      let hasActiveData = state.retryAfterUntilMs > now;

      for (const [ruleKey, tiers] of state.rules.entries()) {
        const activeTiers: SerializedRuleTierBucket[] = [];
        for (const tier of tiers) {
          this.pruneExpiredHits(tier, now);
          if (tier.hitTimestamps.length > 0 || tier.restrictedUntilMs > now) {
            hasActiveData = true;
          }
          activeTiers.push({
            rule: tier.rule,
            maxHits: tier.maxHits,
            periodSeconds: tier.periodSeconds,
            restrictedSeconds: tier.restrictedSeconds,
            hitTimestamps: [...tier.hitTimestamps],
            restrictedUntilMs: tier.restrictedUntilMs,
          });
        }
        if (activeTiers.length > 0) {
          serializedRules[ruleKey] = activeTiers;
        }
      }

      if (hasActiveData) {
        policies[policyName] = {
          retryAfterUntilMs: state.retryAfterUntilMs > now ? state.retryAfterUntilMs : 0,
          rules: serializedRules,
        };
      }
    }

    return {
      version: 1,
      savedAt: now,
      policies,
    };
  }

  /**
   * Restore previously persisted rate-limit buckets, pruning expired hits and cooldowns.
   */
  importState(serialized: SerializedRateLimitState): void {
    if (!serialized || serialized.version !== 1 || !serialized.policies) {
      return;
    }
    const now = this.now();

    for (const [policyName, savedPolicy] of Object.entries(serialized.policies)) {
      if (!savedPolicy || typeof savedPolicy !== 'object') {
        continue;
      }
      const state = this.getOrCreatePolicyState(policyName);
      if (
        typeof savedPolicy.retryAfterUntilMs === 'number' &&
        savedPolicy.retryAfterUntilMs > now
      ) {
        state.retryAfterUntilMs = Math.max(
          state.retryAfterUntilMs,
          savedPolicy.retryAfterUntilMs,
        );
      }

      if (savedPolicy.rules && typeof savedPolicy.rules === 'object') {
        for (const [ruleKey, savedTiers] of Object.entries(savedPolicy.rules)) {
          if (!Array.isArray(savedTiers)) {
            continue;
          }
          const restoredTiers: RuleTierBucket[] = [];
          for (const t of savedTiers) {
            if (
              !t ||
              typeof t.periodSeconds !== 'number' ||
              t.periodSeconds <= 0 ||
              typeof t.maxHits !== 'number'
            ) {
              continue;
            }
            const bucket: RuleTierBucket = {
              rule: typeof t.rule === 'string' ? t.rule : ruleKey,
              maxHits: t.maxHits,
              periodSeconds: t.periodSeconds,
              restrictedSeconds: typeof t.restrictedSeconds === 'number' ? t.restrictedSeconds : 0,
              hitTimestamps: Array.isArray(t.hitTimestamps)
                ? t.hitTimestamps
                    .filter((ts) => typeof ts === 'number' && Number.isFinite(ts))
                    .sort((a, b) => a - b)
                : [],
              restrictedUntilMs:
                typeof t.restrictedUntilMs === 'number' && t.restrictedUntilMs > now
                  ? t.restrictedUntilMs
                  : 0,
            };
            this.pruneExpiredHits(bucket, now);
            restoredTiers.push(bucket);
          }
          if (restoredTiers.length > 0) {
            state.rules.set(ruleKey, restoredTiers);
          }
        }
      }
    }
  }

  /**
   * Wrap an `HttpTransport` so every request is guarded by this `RateLimitGuard`.
   */
  wrapTransport(
    transport: HttpTransport,
    resolvePolicy: (req: HttpRequest) => string = () => 'default',
    options: WrapTransportOptions = {},
  ): HttpTransport {
    const retryOn429 = options.retryOn429 ?? false;
    const max429RetryWaitMs = options.max429RetryWaitMs ?? DEFAULT_MAX_WAIT_MS;

    return {
      request: async (req: HttpRequest): Promise<HttpResponse> => {
        const policy = resolvePolicy(req);
        await this.acquire(policy);
        const response = await transport.request(req);
        this.recordResponse(response, policy);

        if (retryOn429 && response.status === 429) {
          const observedPolicy =
            normalizeHeaders(response.headers)['x-rate-limit-policy']?.trim() || policy;
          const waitMs = Math.max(
            this.getRequiredWaitMs(policy),
            this.getRequiredWaitMs(observedPolicy),
          );
          if (waitMs <= max429RetryWaitMs) {
            await this.acquire(observedPolicy);
            const retryResponse = await transport.request(req);
            this.recordResponse(retryResponse, observedPolicy);
            return retryResponse;
          }
        }

        return response;
      },
    };
  }

  private computeRequiredWait(
    state: PolicyBucketState,
    now: number,
  ): { requiredBaseWaitMs: number; blockingRule: string | undefined } {
    let requiredBaseWaitMs = 0;
    let blockingRule: string | undefined;

    if (state.retryAfterUntilMs > now) {
      requiredBaseWaitMs = state.retryAfterUntilMs - now;
    }

    for (const tiers of state.rules.values()) {
      for (const tier of tiers) {
        this.pruneExpiredHits(tier, now);

        if (tier.restrictedUntilMs > now) {
          const restrictionWait = tier.restrictedUntilMs - now;
          if (restrictionWait > requiredBaseWaitMs) {
            requiredBaseWaitMs = restrictionWait;
            blockingRule = tier.rule;
          }
        }

        if (tier.maxHits <= 0) {
          const periodWait = tier.periodSeconds * 1000;
          if (periodWait > requiredBaseWaitMs) {
            requiredBaseWaitMs = periodWait;
            blockingRule = tier.rule;
          }
          continue;
        }

        // Anti-ban headroom = 1 for any tier with maxHits >= 3 so we stop/wait BEFORE
        // sending the exact request that could trip a 600s server restriction.
        const effectiveMaxHits = tier.maxHits >= 3 ? tier.maxHits - 1 : tier.maxHits;
        if (tier.hitTimestamps.length >= effectiveMaxHits) {
          const oldestBlockingIndex = tier.hitTimestamps.length - effectiveMaxHits;
          const oldestBlockingHit = tier.hitTimestamps[oldestBlockingIndex];
          if (oldestBlockingHit !== undefined) {
            const windowWait = oldestBlockingHit + tier.periodSeconds * 1000 - now;
            if (windowWait > requiredBaseWaitMs) {
              requiredBaseWaitMs = windowWait;
              blockingRule = tier.rule;
            }
          }
        }
      }
    }

    return { requiredBaseWaitMs, blockingRule };
  }

  private async waitAndReserve(policy: string, state: PolicyBucketState): Promise<void> {
    while (true) {
      const now = this.now();
      const { requiredBaseWaitMs, blockingRule } = this.computeRequiredWait(state, now);

      if (requiredBaseWaitMs <= 0) {
        // Reserve one slot in every tracked tier of this policy
        for (const tiers of state.rules.values()) {
          for (const tier of tiers) {
            tier.hitTimestamps.push(now);
          }
        }
        return;
      }

      const waitWithMarginMs = requiredBaseWaitMs + this.safetyMarginMs;
      if (requiredBaseWaitMs > this.maxWaitMs) {
        throw new RateLimitExceededError(policy, waitWithMarginMs, blockingRule);
      }

      await this.sleep(waitWithMarginMs);
    }
  }

  private getOrCreatePolicyState(policy: string): PolicyBucketState {
    let state = this.policies.get(policy);
    if (!state) {
      state = {
        rules: new Map(),
        retryAfterUntilMs: 0,
        queue: Promise.resolve(),
      };
      this.policies.set(policy, state);
    }
    return state;
  }

  private pruneExpiredHits(tier: RuleTierBucket, now: number): void {
    const cutoff = now - tier.periodSeconds * 1000;
    let removeCount = 0;
    while (
      removeCount < tier.hitTimestamps.length &&
      tier.hitTimestamps[removeCount]! <= cutoff
    ) {
      removeCount++;
    }
    if (removeCount > 0) {
      tier.hitTimestamps.splice(0, removeCount);
    }
  }
}
