import type {
  ParsedItem,
  TradeIndexedOption,
  TradePriceOption,
  TradeSearchStatus,
  WellOfSoulsEvaluation,
} from '@poe2-pricecheck/core';
import type { WindowRect } from '../adapters/tauri-win32.js';
import type {
  PricecheckOutcome,
  WellOptionPriceEstimate,
} from '../services/pricecheck-service.js';
import type {
  FilterRow,
  SelectionPresetKind,
  TolerancePresetKind,
} from './filter-state.js';

export const MAX_ITEM_HISTORY = 5;

export interface WellOfSoulsUiState {
  scanning: boolean;
  detected: boolean;
  wellPanelRect?: WindowRect | null;
  evaluation: WellOfSoulsEvaluation | null;
  priceEstimates: Record<number, WellOptionPriceEstimate>;
  notice?: string;
  diagnosticTooltip?: string;
}

export interface ItemHistoryEntry {
  rawText: string;
  outcome: PricecheckOutcome;
  filterRows: FilterRow[];
  activeSelection: SelectionPresetKind | null;
  activeTolerance: TolerancePresetKind | null;
  priceOption: TradePriceOption;
  status: TradeSearchStatus;
  indexed: TradeIndexedOption;
  activeFuzzyPct: number;
  isDirty: boolean;
  errorBanner: { title: string; detail: string } | null;
  wellOfSouls?: WellOfSoulsUiState | null;
}

/**
 * Insert or update an item entry in the circular/bounded history (max 5 items).
 * If an entry with the exact same `rawText` already exists, it is updated and moved to head (index 0).
 */
export function upsertItemHistory(
  history: ItemHistoryEntry[],
  entry: ItemHistoryEntry,
  maxEntries = MAX_ITEM_HISTORY,
): ItemHistoryEntry[] {
  const withoutDuplicate = history.filter((item) => item.rawText !== entry.rawText);
  return [entry, ...withoutDuplicate].slice(0, maxEntries);
}

/**
 * Update an existing history entry at `index` in place without changing its position.
 */
export function updateItemHistoryEntry(
  history: ItemHistoryEntry[],
  index: number,
  updater: (prev: ItemHistoryEntry) => ItemHistoryEntry,
): ItemHistoryEntry[] {
  const existing = history[index];
  if (!existing) {
    return history;
  }
  const updated = updater(existing);
  return history.map((entry, idx) => (idx === index ? updated : entry));
}

/**
 * Format a concise item name for navigation tooltips.
 */
export function getHistoryItemDisplayName(item: ParsedItem): string {
  if (item.name && item.typeLine) {
    return `${item.name} — ${item.typeLine}`;
  }
  return item.name || item.typeLine;
}
