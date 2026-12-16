import { normalizeHeaders, type HttpRequest, type HttpTransport } from '../net/http-transport.js';
import {
  RateLimitExceededError,
  RateLimitGuard,
  type RateLimitTierSummary,
} from '../net/rate-limiter.js';
import type { TradeSearchPayload, TradeSearchStatus } from './query-builder.js';

export const DEFAULT_TRADE2_BASE_URL = 'https://www.pathofexile.com';
export const DEFAULT_TRADE_SEARCH_POLICY = 'trade-search-request-limit';
export const DEFAULT_TRADE_FETCH_POLICY = 'trade-fetch-request-limit';

export interface TradeListingPrice {
  type: string;
  amount: number;
  currency: string;
}

export interface TradeListingItemProperty {
  name: string;
  value: string;
  augmented?: boolean;
}

export interface TradeListingExtendedMod {
  name?: string;
  tier?: string;
  level?: number;
  hashes?: string[];
}

export interface TradeListingItemDetails {
  name?: string;
  typeLine: string;
  baseType?: string;
  rarity?: string;
  ilvl?: number;
  quality?: number;
  corrupted: boolean;
  doubleCorrupted?: boolean;
  fractured: boolean;
  desecrated?: boolean;
  mirrored?: boolean;
  sanctified?: boolean;
  unidentified?: boolean;
  runeSockets?: number;
  properties: TradeListingItemProperty[];
  implicitMods: string[];
  enchantMods: string[];
  fracturedMods: string[];
  explicitMods: string[];
  desecratedMods: string[];
  craftedMods: string[];
  runeMods: string[];
  extendedMods?: Record<string, TradeListingExtendedMod[]>;
}

export interface TradeListingItemSummary {
  name?: string;
  typeLine?: string;
  baseType?: string;
  ilvl?: number;
  corrupted?: boolean;
  mirrored?: boolean;
  sanctified?: boolean;
  explicitMods?: string[];
  implicitMods?: string[];
  extended?: Record<string, unknown>;
}

export interface TradeListing {
  id: string;
  indexed: string;
  indexedMs: number;
  price?: TradeListingPrice;
  accountName: string;
  onlineStatus: 'securable' | 'online' | 'afk' | 'offline';
  whisper?: string;
  fee?: number;
  item?: TradeListingItemSummary;
  itemDetails?: TradeListingItemDetails;
}

export interface TradeSearchResponse {
  queryId: string;
  totalHits: number;
  resultIds: string[];
  inexact?: boolean;
}

export interface TradeSearchAndFetchResult {
  queryId: string;
  totalHits: number;
  listings: TradeListing[];
  tradeUrl: string;
  fromCache?: boolean;
}

export interface TradeRateLimitStatus {
  searchUtilization: number;
  fetchUtilization: number;
  maxUtilization: number;
  cooldownMs: number;
  tiers: RateLimitTierSummary[];
}

export interface TradeClientOptions {
  transport: HttpTransport;
  rateLimiter?: RateLimitGuard;
  /** Defaults to `https://www.pathofexile.com` */
  baseUrl?: string;
  searchPolicy?: string;
  fetchPolicy?: string;
  /** Optional PoE session cookie (`POESESSID=...` or raw token) enabling authenticated Trade2 features (`weight2`) */
  sessionCookie?: string;
  /** Fetch a 2nd batch of 10 (non-securable only) when totalHits >= this threshold (default: 15) */
  secondBatchMinTotal?: number;
  /** Maximum fetch bucket utilization allowed before skipping the 2nd batch (default: 0.6) */
  secondBatchMaxUtilization?: number;
  /** Maximum Retry-After ms on HTTP 429 eligible for 1 automatic retry (default: 5000) */
  max429RetryWaitMs?: number;
  /** In-memory LRU search cache TTL in ms (default: 90_000 = 90s; 0 disables cache) */
  searchCacheTtlMs?: number;
  /** In-memory LRU search cache capacity (default: 25) */
  searchCacheMaxEntries?: number;
  /** Clock provider for cache TTL (defaults to Date.now) */
  now?: () => number;
}

export class TradeClientError extends Error {
  readonly status: number | undefined;
  readonly endpoint: 'search' | 'fetch';

  constructor(endpoint: 'search' | 'fetch', message: string, status?: number) {
    super(`TradeClient [${endpoint}]: ${message}`);
    this.name = 'TradeClientError';
    this.endpoint = endpoint;
    this.status = status;
  }
}

interface RawSearchApiResponse {
  id?: unknown;
  total?: unknown;
  result?: unknown;
  inexact?: unknown;
  error?: { message?: unknown };
}

interface RawFetchListing {
  indexed?: unknown;
  whisper?: unknown;
  fee?: unknown;
  price?: {
    type?: unknown;
    amount?: unknown;
    currency?: unknown;
  } | null;
  account?: {
    name?: unknown;
    online?: {
      league?: unknown;
      status?: unknown;
    } | null;
  } | null;
}

interface RawFetchEntry {
  id?: unknown;
  listing?: RawFetchListing | null;
  item?: Record<string, unknown> | null;
}

interface RawFetchApiResponse {
  result?: unknown;
  error?: { message?: unknown };
}

function cleanModMarkup(raw: string): string {
  return raw
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();
}

function extractModString(entry: unknown): string | null {
  if (typeof entry === 'string') {
    const cleaned = cleanModMarkup(entry);
    return cleaned.length > 0 ? cleaned : null;
  }
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    const candidate =
      typeof obj['text'] === 'string'
        ? obj['text']
        : typeof obj['description'] === 'string'
          ? obj['description']
          : typeof obj['line'] === 'string'
            ? obj['line']
            : typeof obj['string'] === 'string'
              ? obj['string']
              : typeof obj['label'] === 'string'
                ? obj['label']
                : undefined;
    if (candidate !== undefined) {
      const cleaned = cleanModMarkup(candidate);
      return cleaned.length > 0 ? cleaned : null;
    }
  }
  return null;
}

function toStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: string[] = [];
  for (const item of raw) {
    const text = extractModString(item);
    if (text !== null) {
      out.push(text);
    }
  }
  return out;
}

function mergeUniqueStrings(...arrays: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const arr of arrays) {
    for (const val of arr) {
      if (!seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    }
  }
  return out;
}

function parseExtendedModsMap(
  rawModsObj: unknown,
): {
  byCategory: Record<string, TradeListingExtendedMod[]>;
  fallbackTextByCategory: Record<string, string[]>;
} {
  const byCategory: Record<string, TradeListingExtendedMod[]> = {};
  const fallbackTextByCategory: Record<string, string[]> = {};

  if (!rawModsObj || typeof rawModsObj !== 'object' || Array.isArray(rawModsObj)) {
    return { byCategory, fallbackTextByCategory };
  }

  for (const [cat, rawList] of Object.entries(rawModsObj as Record<string, unknown>)) {
    if (!Array.isArray(rawList)) {
      continue;
    }
    const parsedEntries: TradeListingExtendedMod[] = [];
    const fallbackLines: string[] = [];

    for (const item of rawList) {
      const directText = extractModString(item);
      if (directText !== null) {
        fallbackLines.push(directText);
      }
      if (!item || typeof item !== 'object') {
        continue;
      }
      const obj = item as Record<string, unknown>;
      const entry: TradeListingExtendedMod = {};
      if (typeof obj['name'] === 'string' && obj['name'].trim().length > 0) {
        entry.name = obj['name'].trim();
      }
      if (typeof obj['tier'] === 'string' && obj['tier'].trim().length > 0) {
        entry.tier = obj['tier'].trim();
      }
      if (typeof obj['level'] === 'number' && Number.isFinite(obj['level'])) {
        entry.level = obj['level'];
      }
      const hashes: string[] = [];
      const magSummaries: string[] = [];
      if (Array.isArray(obj['magnitudes'])) {
        for (const mag of obj['magnitudes']) {
          if (!mag || typeof mag !== 'object') continue;
          const m = mag as Record<string, unknown>;
          if (typeof m['hash'] === 'string' && m['hash'].length > 0) {
            hashes.push(m['hash']);
          }
          const minStr =
            typeof m['min'] === 'string' || typeof m['min'] === 'number'
              ? String(m['min'])
              : undefined;
          const maxStr =
            typeof m['max'] === 'string' || typeof m['max'] === 'number'
              ? String(m['max'])
              : undefined;
          if (minStr !== undefined && maxStr !== undefined) {
            magSummaries.push(minStr === maxStr ? minStr : `${minStr}–${maxStr}`);
          } else if (minStr !== undefined) {
            magSummaries.push(minStr);
          }
        }
      }
      if (hashes.length > 0) {
        entry.hashes = hashes;
      }
      if (entry.name || entry.tier || entry.level !== undefined || entry.hashes) {
        parsedEntries.push(entry);
      }

      if (directText === null && (entry.name || entry.tier || magSummaries.length > 0)) {
        const prefix = [entry.tier, entry.name].filter(Boolean).join(' ');
        const vals = magSummaries.length > 0 ? ` (${magSummaries.join(', ')})` : '';
        const line = `${prefix || hashes[0] || cat}${vals}`.trim();
        if (line) {
          fallbackLines.push(line);
        }
      }
    }

    if (parsedEntries.length > 0) {
      byCategory[cat] = parsedEntries;
    }
    if (fallbackLines.length > 0) {
      fallbackTextByCategory[cat] = fallbackLines;
    }
  }

  return { byCategory, fallbackTextByCategory };
}

function cleanPropertyName(raw: string): string {
  return raw
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/:\s*$/, '')
    .trim();
}

function frameTypeToRarity(frameType: unknown): string | undefined {
  switch (frameType) {
    case 0:
      return 'Normal';
    case 1:
      return 'Magic';
    case 2:
      return 'Rare';
    case 3:
      return 'Unique';
    case 4:
      return 'Gem';
    case 5:
      return 'Currency';
    default:
      return undefined;
  }
}

function extractItemDetails(rawItem: Record<string, unknown>): TradeListingItemDetails {
  const extendedObj =
    rawItem['extended'] && typeof rawItem['extended'] === 'object'
      ? (rawItem['extended'] as Record<string, unknown>)
      : undefined;

  const parsedTopMods = parseExtendedModsMap(rawItem['mods']);
  const parsedExtMods = parseExtendedModsMap(extendedObj?.['mods']);

  let implicitMods = mergeUniqueStrings(
    toStringArray(rawItem['implicitMods']),
    toStringArray(rawItem['implicit']),
    parsedTopMods.fallbackTextByCategory['implicit'] ?? [],
  );
  let enchantMods = mergeUniqueStrings(
    toStringArray(rawItem['enchantMods']),
    toStringArray(rawItem['enchant']),
    parsedTopMods.fallbackTextByCategory['enchant'] ?? [],
  );
  let fracturedMods = mergeUniqueStrings(
    toStringArray(rawItem['fracturedMods']),
    Array.isArray(rawItem['fractured']) ? toStringArray(rawItem['fractured']) : [],
    parsedTopMods.fallbackTextByCategory['fractured'] ?? [],
  );
  let explicitMods = mergeUniqueStrings(
    toStringArray(rawItem['explicitMods']),
    toStringArray(rawItem['explicit']),
    toStringArray(rawItem['utilityMods']),
    toStringArray(rawItem['mutatedMods']),
    parsedTopMods.fallbackTextByCategory['explicit'] ?? [],
  );
  let desecratedMods = mergeUniqueStrings(
    toStringArray(rawItem['desecratedMods']),
    Array.isArray(rawItem['desecrated']) ? toStringArray(rawItem['desecrated']) : [],
    parsedTopMods.fallbackTextByCategory['desecrated'] ?? [],
  );
  let craftedMods = mergeUniqueStrings(
    toStringArray(rawItem['craftedMods']),
    toStringArray(rawItem['crafted']),
    parsedTopMods.fallbackTextByCategory['crafted'] ?? [],
  );
  let runeMods = mergeUniqueStrings(
    toStringArray(rawItem['runeMods']),
    toStringArray(rawItem['augmentMods']),
    toStringArray(rawItem['rune']),
    parsedTopMods.fallbackTextByCategory['rune'] ?? [],
  );

  // Fallback to extended.mods descriptions only when top-level mod arrays are absent for a category
  if (implicitMods.length === 0 && parsedExtMods.fallbackTextByCategory['implicit']) {
    implicitMods = parsedExtMods.fallbackTextByCategory['implicit'];
  }
  if (enchantMods.length === 0 && parsedExtMods.fallbackTextByCategory['enchant']) {
    enchantMods = parsedExtMods.fallbackTextByCategory['enchant'];
  }
  if (fracturedMods.length === 0 && parsedExtMods.fallbackTextByCategory['fractured']) {
    fracturedMods = parsedExtMods.fallbackTextByCategory['fractured'];
  }
  if (explicitMods.length === 0 && parsedExtMods.fallbackTextByCategory['explicit']) {
    explicitMods = parsedExtMods.fallbackTextByCategory['explicit'];
  }
  if (desecratedMods.length === 0 && parsedExtMods.fallbackTextByCategory['desecrated']) {
    desecratedMods = parsedExtMods.fallbackTextByCategory['desecrated'];
  }
  if (craftedMods.length === 0 && parsedExtMods.fallbackTextByCategory['crafted']) {
    craftedMods = parsedExtMods.fallbackTextByCategory['crafted'];
  }
  if (runeMods.length === 0 && parsedExtMods.fallbackTextByCategory['rune']) {
    runeMods = parsedExtMods.fallbackTextByCategory['rune'];
  }

  const properties: TradeListingItemProperty[] = [];
  let quality: number | undefined =
    typeof rawItem['quality'] === 'number' && Number.isFinite(rawItem['quality'])
      ? rawItem['quality']
      : undefined;

  if (Array.isArray(rawItem['properties'])) {
    for (const rawProp of rawItem['properties']) {
      if (!rawProp || typeof rawProp !== 'object') {
        continue;
      }
      const propObj = rawProp as Record<string, unknown>;
      const rawName = typeof propObj['name'] === 'string' ? propObj['name'] : '';
      if (!rawName) {
        continue;
      }
      const rawValues = Array.isArray(propObj['values']) ? propObj['values'] : [];
      const valueParts: string[] = [];
      let augmented = false;

      for (const tuple of rawValues) {
        if (Array.isArray(tuple)) {
          const v0 = tuple[0];
          const strVal =
            typeof v0 === 'string'
              ? v0
              : typeof v0 === 'number' && Number.isFinite(v0)
                ? String(v0)
                : '';
          if (strVal.length > 0) {
            valueParts.push(cleanModMarkup(strVal));
            if (tuple[1] === 1) {
              augmented = true;
            }
          }
        } else if (typeof tuple === 'string' && tuple.length > 0) {
          valueParts.push(cleanModMarkup(tuple));
        }
      }

      const displayMode = propObj['displayMode'];
      let formattedName = cleanPropertyName(rawName);
      let formattedValue = valueParts.join(', ');

      if (valueParts.length === 0) {
        continue;
      }

      if (displayMode === 3 && formattedName.includes('{0}')) {
        let interpolated = formattedName;
        for (let i = 0; i < valueParts.length; i++) {
          interpolated = interpolated.replace(`{${i}}`, valueParts[i]!);
        }
        formattedName = interpolated;
        formattedValue = '';
      }

      if (quality === undefined && /^quality$/i.test(formattedName)) {
        const match = formattedValue.match(/(\d+)/);
        if (match) {
          quality = Number.parseInt(match[1]!, 10);
        }
      }

      const entry: TradeListingItemProperty = {
        name: formattedName,
        value: formattedValue,
      };
      if (augmented) {
        entry.augmented = true;
      }
      properties.push(entry);
    }
  }

  // Enrich with computed extended stats (DPS, pDPS, eDPS, Armour, Evasion, ES, Spirit) if not already listed
  if (extendedObj) {
    const existingNames = new Set(properties.map((p) => p.name.toLowerCase()));
    const maybeAddExtended = (
      key: string,
      label: string,
      skipIfAny: string[],
      decimals = 0,
    ): void => {
      const val = extendedObj[key];
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
        return;
      }
      if (skipIfAny.some((n) => existingNames.has(n))) {
        return;
      }
      const rounded = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
      properties.push({ name: label, value: rounded });
      existingNames.add(label.toLowerCase());
    };

    maybeAddExtended('dps', 'DPS', ['dps'], 1);
    maybeAddExtended('pdps', 'pDPS', ['pdps'], 1);
    maybeAddExtended('edps', 'eDPS', ['edps'], 1);
    maybeAddExtended('ar', 'Armour', ['armour', 'ar']);
    maybeAddExtended('ev', 'Evasion Rating', ['evasion rating', 'evasion', 'ev']);
    maybeAddExtended('es', 'Energy Shield', ['energy shield', 'es']);
    maybeAddExtended('spirit', 'Spirit', ['spirit']);
  }

  const typeLine =
    typeof rawItem['typeLine'] === 'string' && rawItem['typeLine'].length > 0
      ? rawItem['typeLine']
      : typeof rawItem['baseType'] === 'string'
        ? rawItem['baseType']
        : '';

  const details: TradeListingItemDetails = {
    typeLine,
    corrupted: rawItem['corrupted'] === true,
    fractured: rawItem['fractured'] === true || fracturedMods.length > 0,
    properties,
    implicitMods,
    enchantMods,
    fracturedMods,
    explicitMods,
    desecratedMods,
    craftedMods,
    runeMods,
  };

  if (rawItem['desecrated'] === true || desecratedMods.length > 0) {
    details.desecrated = true;
  }

  if (Array.isArray(rawItem['sockets'])) {
    details.runeSockets = rawItem['sockets'].length;
  } else if (runeMods.length > 0) {
    details.runeSockets = runeMods.length;
  }

  if (Object.keys(parsedExtMods.byCategory).length > 0) {
    details.extendedMods = parsedExtMods.byCategory;
  } else if (Object.keys(parsedTopMods.byCategory).length > 0) {
    details.extendedMods = parsedTopMods.byCategory;
  }

  if (typeof rawItem['name'] === 'string' && rawItem['name'].length > 0) {
    details.name = rawItem['name'];
  }
  if (typeof rawItem['baseType'] === 'string' && rawItem['baseType'].length > 0) {
    details.baseType = rawItem['baseType'];
  }
  const rarity =
    typeof rawItem['rarity'] === 'string' && rawItem['rarity'].length > 0
      ? rawItem['rarity']
      : frameTypeToRarity(rawItem['frameType']);
  if (rarity !== undefined) {
    details.rarity = rarity;
  }
  const rawIlvl =
    typeof rawItem['ilvl'] === 'number' && Number.isFinite(rawItem['ilvl'])
      ? rawItem['ilvl']
      : typeof rawItem['itemLevel'] === 'number' && Number.isFinite(rawItem['itemLevel'])
        ? rawItem['itemLevel']
        : undefined;
  if (rawIlvl !== undefined) {
    details.ilvl = rawIlvl;
  }
  if (quality !== undefined) {
    details.quality = quality;
  }
  if (rawItem['twiceCorrupted'] === true || rawItem['doubleCorrupted'] === true) {
    details.doubleCorrupted = true;
  }
  if (rawItem['mirrored'] === true) {
    details.mirrored = true;
  }
  if (rawItem['sanctified'] === true) {
    details.sanctified = true;
  }
  if (rawItem['identified'] === false) {
    details.unidentified = true;
  }

  return details;
}

function normalizeListing(
  entry: RawFetchEntry,
  searchStatus: TradeSearchStatus,
): TradeListing | null {
  if (typeof entry.id !== 'string' || !entry.listing) {
    return null;
  }

  const rawListing = entry.listing;
  const indexed = typeof rawListing.indexed === 'string' ? rawListing.indexed : '';
  const parsedMs = indexed ? Date.parse(indexed) : Number.NaN;
  const indexedMs = Number.isFinite(parsedMs) ? parsedMs : 0;

  const accountName =
    typeof rawListing.account?.name === 'string' ? rawListing.account.name : 'unknown';

  let onlineStatus: TradeListing['onlineStatus'] = 'offline';
  if (rawListing.account?.online && typeof rawListing.account.online === 'object') {
    const rawOnlineStatus = rawListing.account.online.status;
    onlineStatus =
      typeof rawOnlineStatus === 'string' && rawOnlineStatus.toLowerCase() === 'afk'
        ? 'afk'
        : 'online';
  } else if (typeof rawListing.fee === 'number' || searchStatus === 'securable') {
    onlineStatus = 'securable';
  }

  const listing: TradeListing = {
    id: entry.id,
    indexed,
    indexedMs,
    accountName,
    onlineStatus,
  };

  if (typeof rawListing.whisper === 'string' && rawListing.whisper.length > 0) {
    listing.whisper = rawListing.whisper;
  }

  if (typeof rawListing.fee === 'number' && Number.isFinite(rawListing.fee)) {
    listing.fee = rawListing.fee;
  }

  if (
    rawListing.price &&
    typeof rawListing.price.amount === 'number' &&
    Number.isFinite(rawListing.price.amount) &&
    rawListing.price.amount > 0 &&
    typeof rawListing.price.currency === 'string' &&
    rawListing.price.currency.trim().length > 0
  ) {
    listing.price = {
      type: typeof rawListing.price.type === 'string' ? rawListing.price.type : '~b/o',
      amount: rawListing.price.amount,
      currency: rawListing.price.currency.trim(),
    };
  }

  if (entry.item && typeof entry.item === 'object') {
    const rawItem = entry.item;
    const summary: TradeListingItemSummary = {};
    if (typeof rawItem['name'] === 'string' && rawItem['name'].length > 0) {
      summary.name = rawItem['name'];
    }
    if (typeof rawItem['typeLine'] === 'string') {
      summary.typeLine = rawItem['typeLine'];
    }
    if (typeof rawItem['baseType'] === 'string') {
      summary.baseType = rawItem['baseType'];
    }
    if (typeof rawItem['ilvl'] === 'number') {
      summary.ilvl = rawItem['ilvl'];
    }
    if (typeof rawItem['corrupted'] === 'boolean') {
      summary.corrupted = rawItem['corrupted'];
    }
    if (typeof rawItem['mirrored'] === 'boolean') {
      summary.mirrored = rawItem['mirrored'];
    }
    if (typeof rawItem['sanctified'] === 'boolean') {
      summary.sanctified = rawItem['sanctified'];
    }
    if (Array.isArray(rawItem['explicitMods'])) {
      summary.explicitMods = toStringArray(rawItem['explicitMods']);
    }
    if (Array.isArray(rawItem['implicitMods'])) {
      summary.implicitMods = toStringArray(rawItem['implicitMods']);
    }
    if (rawItem['extended'] && typeof rawItem['extended'] === 'object') {
      summary.extended = rawItem['extended'] as Record<string, unknown>;
    }
    listing.item = summary;
    listing.itemDetails = extractItemDetails(rawItem);
  }

  return listing;
}

/**
 * Build the direct Trade2 browser URL for a league and query ID.
 */
export function buildTrade2WebUrl(
  league: string,
  queryId: string,
  baseUrl = DEFAULT_TRADE2_BASE_URL,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/trade2/search/poe2/${encodeURIComponent(league)}/${encodeURIComponent(queryId)}`;
}

function normalizeSessionCookie(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  return /^POESESSID=/i.test(trimmed) ? trimmed : `POESESSID=${trimmed}`;
}

/**
 * Build a canonical LRU cache key for a Trade2 search query combining league,
 * status, priceOption, indexed filter, and normalized query JSON.
 */
export function buildSearchCacheKey(league: string, payload: TradeSearchPayload): string {
  const status = payload.query.status.option;
  const priceOption = payload.query.filters.trade_filters?.filters.price?.option ?? 'any';
  const indexed = payload.query.filters.trade_filters?.filters.indexed?.option ?? 'any';
  return `${league}::${status}::${priceOption}::${indexed}::${JSON.stringify(payload)}`;
}

interface SearchCacheEntry {
  cachedAt: number;
  result: TradeSearchAndFetchResult;
}

const DEFAULT_SEARCH_CACHE_TTL_MS = 90_000;
const DEFAULT_SEARCH_CACHE_MAX_ENTRIES = 25;

/**
 * Official PoE2 Trade2 API client wrapping `HttpTransport` with `RateLimitGuard`
 * and an in-memory LRU cache (TTL 90s, 25 entries max).
 */
export class TradeClient {
  private readonly rawTransport: HttpTransport;
  private readonly guardedTransport: HttpTransport;
  readonly rateLimiter: RateLimitGuard;
  readonly baseUrl: string;
  private readonly searchPolicy: string;
  private readonly fetchPolicy: string;
  private readonly normalizedSessionCookie: string | undefined;
  private readonly secondBatchMinTotal: number;
  private readonly secondBatchMaxUtilization: number;
  private readonly searchCacheTtlMs: number;
  private readonly searchCacheMaxEntries: number;
  private readonly now: () => number;
  private readonly searchCache = new Map<string, SearchCacheEntry>();
  private lastObservedSearchPolicy: string;
  private lastObservedFetchPolicy: string;

  constructor(options: TradeClientOptions) {
    this.rawTransport = options.transport;
    this.rateLimiter = options.rateLimiter ?? new RateLimitGuard();
    this.baseUrl = (options.baseUrl ?? DEFAULT_TRADE2_BASE_URL).replace(/\/+$/, '');
    this.searchPolicy = options.searchPolicy ?? DEFAULT_TRADE_SEARCH_POLICY;
    this.fetchPolicy = options.fetchPolicy ?? DEFAULT_TRADE_FETCH_POLICY;
    this.normalizedSessionCookie = normalizeSessionCookie(options.sessionCookie);
    this.lastObservedSearchPolicy = this.searchPolicy;
    this.lastObservedFetchPolicy = this.fetchPolicy;
    this.secondBatchMinTotal = options.secondBatchMinTotal ?? 15;
    this.secondBatchMaxUtilization = options.secondBatchMaxUtilization ?? 0.6;
    this.searchCacheTtlMs = options.searchCacheTtlMs ?? DEFAULT_SEARCH_CACHE_TTL_MS;
    this.searchCacheMaxEntries = options.searchCacheMaxEntries ?? DEFAULT_SEARCH_CACHE_MAX_ENTRIES;
    this.now = options.now ?? (() => Date.now());

    this.guardedTransport = this.rateLimiter.wrapTransport(
      this.rawTransport,
      (req: HttpRequest) =>
        req.url.includes('/api/trade2/fetch/') ? this.fetchPolicy : this.searchPolicy,
      {
        retryOn429: true,
        max429RetryWaitMs: options.max429RetryWaitMs ?? 5000,
      },
    );
  }

  hasSessionCookie(): boolean {
    return this.normalizedSessionCookie !== undefined;
  }

  getSearchBucketUtilization(): number {
    return this.rateLimiter.getAggregateStatus([
      this.searchPolicy,
      this.lastObservedSearchPolicy,
    ]).maxUtilization;
  }

  getFetchBucketUtilization(): number {
    return this.rateLimiter.getAggregateStatus([
      this.fetchPolicy,
      this.lastObservedFetchPolicy,
    ]).maxUtilization;
  }

  getRateLimitStatus(): TradeRateLimitStatus {
    const searchStatus = this.rateLimiter.getAggregateStatus([
      this.searchPolicy,
      this.lastObservedSearchPolicy,
    ]);
    const fetchStatus = this.rateLimiter.getAggregateStatus([
      this.fetchPolicy,
      this.lastObservedFetchPolicy,
    ]);
    const globalStatus = this.rateLimiter.getAggregateStatus();
    const maxUtilization = Math.max(
      searchStatus.maxUtilization,
      fetchStatus.maxUtilization,
      globalStatus.maxUtilization,
    );
    const cooldownMs = Math.max(
      searchStatus.cooldownMs,
      fetchStatus.cooldownMs,
      globalStatus.cooldownMs,
    );
    return {
      searchUtilization: searchStatus.maxUtilization,
      fetchUtilization: fetchStatus.maxUtilization,
      maxUtilization,
      cooldownMs,
      tiers: globalStatus.tiers,
    };
  }

  clearSearchCache(): void {
    this.searchCache.clear();
  }

  private buildHeaders(extra: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (this.normalizedSessionCookie) {
      headers['cookie'] = this.normalizedSessionCookie;
    }
    return headers;
  }

  private format429Message(url: string, policy: string, apiMsg: string): string {
    const waitMs = this.rateLimiter.getRequiredWaitMs(policy);
    if (waitMs > 0) {
      return `HTTP 429 from ${url}${apiMsg} — retry after ${(waitMs / 1000).toFixed(1)}s (${Math.ceil(waitMs)}ms)`;
    }
    return `HTTP 429 from ${url}${apiMsg}`;
  }

  async search(league: string, payload: TradeSearchPayload): Promise<TradeSearchResponse> {
    const url = `${this.baseUrl}/api/trade2/search/${encodeURIComponent(league)}`;
    const response = await this.guardedTransport.request({
      method: 'POST',
      url,
      headers: this.buildHeaders({
        'content-type': 'application/json',
        accept: 'application/json',
      }),
      body: JSON.stringify(payload),
    });

    const headers = normalizeHeaders(response.headers);
    const headerPolicy = headers['x-rate-limit-policy']?.trim();
    if (headerPolicy) {
      this.lastObservedSearchPolicy = headerPolicy;
    }

    let parsed: RawSearchApiResponse;
    try {
      parsed = JSON.parse(response.body) as RawSearchApiResponse;
    } catch {
      if (response.status === 429) {
        throw new TradeClientError(
          'search',
          this.format429Message(url, this.lastObservedSearchPolicy, ''),
          429,
        );
      }
      throw new TradeClientError(
        'search',
        `Invalid JSON from ${url} (HTTP ${response.status})`,
        response.status,
      );
    }

    if (response.status < 200 || response.status >= 300) {
      const apiMsg =
        typeof parsed?.error?.message === 'string' ? `: ${parsed.error.message}` : '';
      if (response.status === 429) {
        throw new TradeClientError(
          'search',
          this.format429Message(url, this.lastObservedSearchPolicy, apiMsg),
          429,
        );
      }
      throw new TradeClientError(
        'search',
        `HTTP ${response.status} from ${url}${apiMsg}`,
        response.status,
      );
    }

    if (
      typeof parsed?.id !== 'string' ||
      typeof parsed.total !== 'number' ||
      !Array.isArray(parsed.result)
    ) {
      throw new TradeClientError(
        'search',
        `Unexpected search response schema from ${url}`,
        response.status,
      );
    }

    const resultIds = parsed.result.filter((id): id is string => typeof id === 'string');
    const searchRes: TradeSearchResponse = {
      queryId: parsed.id,
      totalHits: parsed.total,
      resultIds,
    };
    if (typeof parsed.inexact === 'boolean') {
      searchRes.inexact = parsed.inexact;
    }
    return searchRes;
  }

  async fetchBatch(
    queryId: string,
    itemIds: string[],
    searchStatus: TradeSearchStatus = 'securable',
  ): Promise<TradeListing[]> {
    if (itemIds.length === 0) {
      return [];
    }

    const idsSlice = itemIds.slice(0, 10);
    const url = `${this.baseUrl}/api/trade2/fetch/${idsSlice.join(',')}?query=${encodeURIComponent(queryId)}&realm=poe2`;
    const response = await this.guardedTransport.request({
      method: 'GET',
      url,
      headers: this.buildHeaders({
        accept: 'application/json',
      }),
    });

    const headers = normalizeHeaders(response.headers);
    const headerPolicy = headers['x-rate-limit-policy']?.trim();
    if (headerPolicy) {
      this.lastObservedFetchPolicy = headerPolicy;
    }

    let parsed: RawFetchApiResponse;
    try {
      parsed = JSON.parse(response.body) as RawFetchApiResponse;
    } catch {
      if (response.status === 429) {
        throw new TradeClientError(
          'fetch',
          this.format429Message(url, this.lastObservedFetchPolicy, ''),
          429,
        );
      }
      throw new TradeClientError(
        'fetch',
        `Invalid JSON from ${url} (HTTP ${response.status})`,
        response.status,
      );
    }

    if (response.status < 200 || response.status >= 300) {
      const apiMsg =
        typeof parsed?.error?.message === 'string' ? `: ${parsed.error.message}` : '';
      if (response.status === 429) {
        throw new TradeClientError(
          'fetch',
          this.format429Message(url, this.lastObservedFetchPolicy, apiMsg),
          429,
        );
      }
      throw new TradeClientError(
        'fetch',
        `HTTP ${response.status} from ${url}${apiMsg}`,
        response.status,
      );
    }

    if (!Array.isArray(parsed?.result)) {
      throw new TradeClientError(
        'fetch',
        `Unexpected fetch response schema from ${url}`,
        response.status,
      );
    }

    const listings: TradeListing[] = [];
    for (const raw of parsed.result) {
      if (raw && typeof raw === 'object') {
        const normalized = normalizeListing(raw as RawFetchEntry, searchStatus);
        if (normalized) {
          listings.push(normalized);
        }
      }
    }
    return listings;
  }

  /**
   * Execute `POST /api/trade2/search/<league>` and fetch 10 listings by default.
   * - Serves from the 90s in-memory LRU cache (`fromCache: true`) when an identical query was recently executed.
   * - In `securable` mode, fetches a single batch of 10 listings to halve fetch quota usage.
   * - For `online`/`any`, fetches a 2nd batch of 10 ONLY when `totalHits >= 15` and `getFetchBucketUtilization() < 0.6`.
   * If batch 2 hits rate-limit / 429, returns the 10 listings from batch 1 cleanly.
   */
  async searchAndFetch(
    league: string,
    payload: TradeSearchPayload,
  ): Promise<TradeSearchAndFetchResult> {
    const cacheEnabled = this.searchCacheTtlMs > 0 && this.searchCacheMaxEntries > 0;
    const cacheKey = cacheEnabled ? buildSearchCacheKey(league, payload) : '';

    if (cacheEnabled) {
      const cached = this.searchCache.get(cacheKey);
      if (cached) {
        if (this.now() - cached.cachedAt < this.searchCacheTtlMs) {
          // Refresh LRU recency
          this.searchCache.delete(cacheKey);
          this.searchCache.set(cacheKey, cached);
          return {
            ...cached.result,
            listings: [...cached.result.listings],
            fromCache: true,
          };
        }
        this.searchCache.delete(cacheKey);
      }
    }

    const searchRes = await this.search(league, payload);
    const searchStatus = payload.query.status.option;
    const tradeUrl = buildTrade2WebUrl(league, searchRes.queryId, this.baseUrl);

    let result: TradeSearchAndFetchResult;

    if (searchRes.resultIds.length === 0) {
      result = {
        queryId: searchRes.queryId,
        totalHits: searchRes.totalHits,
        listings: [],
        tradeUrl,
        fromCache: false,
      };
    } else {
      const batch1Ids = searchRes.resultIds.slice(0, 10);
      const listings = await this.fetchBatch(searchRes.queryId, batch1Ids, searchStatus);

      if (
        searchStatus !== 'securable' &&
        searchRes.totalHits >= this.secondBatchMinTotal &&
        searchRes.resultIds.length > 10 &&
        this.getFetchBucketUtilization() < this.secondBatchMaxUtilization
      ) {
        const batch2Ids = searchRes.resultIds.slice(10, 20);
        try {
          const batch2 = await this.fetchBatch(searchRes.queryId, batch2Ids, searchStatus);
          listings.push(...batch2);
        } catch (err) {
          const isRateLimit =
            err instanceof RateLimitExceededError ||
            (err instanceof TradeClientError && err.status === 429);
          if (!isRateLimit) {
            throw err;
          }
        }
      }

      result = {
        queryId: searchRes.queryId,
        totalHits: searchRes.totalHits,
        listings,
        tradeUrl,
        fromCache: false,
      };
    }

    if (cacheEnabled) {
      if (this.searchCache.has(cacheKey)) {
        this.searchCache.delete(cacheKey);
      } else if (this.searchCache.size >= this.searchCacheMaxEntries) {
        const oldestKey = this.searchCache.keys().next().value;
        if (oldestKey !== undefined) {
          this.searchCache.delete(oldestKey);
        }
      }
      this.searchCache.set(cacheKey, {
        cachedAt: this.now(),
        result: {
          ...result,
          listings: [...result.listings],
        },
      });
    }

    return result;
  }
}
