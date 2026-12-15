import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  RateLimitExceededError,
  TradeClientError,
  type MetaWeights,
  type TradeIndexedOption,
  type TradePriceOption,
  type TradeRarityOption,
  type TradeSearchStatus,
} from '@poe2-pricecheck/core';
import { BUNDLED_META_WEIGHTS } from './services/meta-weights-bundle.js';
import {
  checkElevationMismatch,
  copyTextToClipboard,
  hideAndRefocusGame,
  openExternalTradeUrl,
  resizeOverlayHeight,
  setPinned,
  type ElevationStatus,
  type ItemCapturedEvent,
} from './adapters/tauri-win32.js';
import { EstimateBanner } from './components/EstimateBanner.js';
import { FooterBar, type FooterCacheState } from './components/FooterBar.js';
import { HeaderBar } from './components/HeaderBar.js';
import { ItemFilterCard } from './components/ItemFilterCard.js';
import { ListingInspector } from './components/ListingInspector.js';
import { MarketListings } from './components/MarketListings.js';
import { SettingsDrawer } from './components/SettingsDrawer.js';
import {
  pricecheckService,
  type PricecheckOutcome,
  type RateLimitSnapshot,
} from './services/pricecheck-service.js';
import { DEFAULT_USER_SETTINGS, type UserSettings } from './services/user-settings.js';
import {
  applySelectionPreset,
  applyTolerancePreset,
  buildFilterOverrides,
  buildInitialFilterRows,
  fuzzyPctToTolerancePreset,
  groupMarketListings,
  toggleFilterRow,
  type FilterRow,
  type PriceGroup,
  type SelectionPresetKind,
  type TolerancePresetKind,
} from './utils/filter-state.js';

const BASE_OVERLAY_WIDTH = 520;

function formatErrorMessage(err: unknown): { title: string; detail: string } {
  if (err instanceof RateLimitExceededError) {
    const secs = Math.max(1, Math.ceil(err.retryAfterMs / 1000));
    return {
      title: 'Limite de requêtes Trade2 (Rate-Limit)',
      detail: `Patientez ~${secs} s avant une nouvelle recherche (${err.policy}).`,
    };
  }
  if (err instanceof TradeClientError) {
    return {
      title: `Erreur API Trade2 (HTTP ${err.status ?? '?'})`,
      detail: err.message,
    };
  }
  if (err instanceof Error) {
    return {
      title: 'Erreur lors du pricecheck',
      detail: err.message,
    };
  }
  return {
    title: 'Erreur inattendue',
    detail: String(err),
  };
}

export function App() {
  const [cacheState, setCacheState] = useState<FooterCacheState>({
    status: 'loading',
    message: 'Chargement des caches…',
  });
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [activeMetaWeights, setActiveMetaWeights] = useState<MetaWeights>(BUNDLED_META_WEIGHTS);
  const [rateLimit, setRateLimit] = useState<RateLimitSnapshot>({
    searchUtilization: 0,
    fetchUtilization: 0,
    maxUtilization: 0,
    cooldownMs: 0,
  });

  const [elevation, setElevation] = useState<ElevationStatus | null>(null);
  const [isPinned, setIsPinned] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isPricing, setIsPricing] = useState(false);
  const [outcome, setOutcome] = useState<PricecheckOutcome | null>(null);
  const [errorBanner, setErrorBanner] = useState<{ title: string; detail: string } | null>(null);

  // Interactive query & filter controls
  const [filterRows, setFilterRows] = useState<FilterRow[]>([]);
  const [activeSelection, setActiveSelection] = useState<SelectionPresetKind | null>('auto');
  const [activeTolerance, setActiveTolerance] = useState<TolerancePresetKind | null>(
    fuzzyPctToTolerancePreset(DEFAULT_USER_SETTINGS.defaultFuzzyPct),
  );
  const [priceOption, setPriceOption] = useState<TradePriceOption>(
    DEFAULT_USER_SETTINGS.defaultPriceOption,
  );
  const [status, setStatus] = useState<TradeSearchStatus>(DEFAULT_USER_SETTINGS.defaultStatus);
  const [indexed, setIndexed] = useState<TradeIndexedOption>(DEFAULT_USER_SETTINGS.defaultIndexed);
  const [activeFuzzyPct, setActiveFuzzyPct] = useState<number>(
    DEFAULT_USER_SETTINGS.defaultFuzzyPct,
  );
  const [isDirty, setIsDirty] = useState(false);

  // Listing inspector state
  const [inspectedGroupKey, setInspectedGroupKey] = useState<string | null>(null);
  const [inspectedIndex, setInspectedIndex] = useState(0);

  const lastPoeHwndRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const headerWrapRef = useRef<HTMLDivElement | null>(null);
  const bodyElRef = useRef<HTMLElement | null>(null);
  const bodyInnerRef = useRef<HTMLDivElement | null>(null);
  const footerWrapRef = useRef<HTMLDivElement | null>(null);

  // Apply UI scale and font style theme on root
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(settings.uiScale));
    document.documentElement.setAttribute('data-font-style', settings.fontStyle);
  }, [settings.fontStyle, settings.uiScale]);

  const syncOutcomeToControls = useCallback(
    (
      result: PricecheckOutcome,
      selection: SelectionPresetKind | null,
      tolerance: TolerancePresetKind | null,
    ) => {
      setOutcome(result);
      setPriceOption(result.searchParams.priceOption);
      setStatus(result.searchParams.status);
      setIndexed(result.searchParams.indexed);
      setActiveFuzzyPct(result.searchParams.fuzzyPct);
      setFilterRows(
        buildInitialFilterRows(
          result.item,
          result.ranking,
          result.ladder.appliedFilters,
          result.searchParams.fuzzyPct,
        ),
      );
      setActiveSelection(selection);
      setActiveTolerance(tolerance);
      setIsDirty(false);
      setRateLimit(result.rateLimit);
      setInspectedGroupKey(null);
      setInspectedIndex(0);
    },
    [],
  );

  const runSync = useCallback(async (forceRefresh: boolean) => {
    setCacheState({
      status: 'loading',
      message: forceRefresh ? 'Synchronisation…' : 'Chargement…',
    });
    try {
      const snapshot = await pricecheckService.initialize(forceRefresh);
      setCacheState({ status: 'ready', snapshot });
      setSettings(snapshot.settings);
      setActiveMetaWeights(snapshot.activeMetaWeights);
      setRateLimit(snapshot.rateLimit);
      setPriceOption(snapshot.settings.defaultPriceOption);
      setStatus(snapshot.settings.defaultStatus);
      setIndexed(snapshot.settings.defaultIndexed);
      setActiveFuzzyPct(snapshot.settings.defaultFuzzyPct);
    } catch (err) {
      const formatted = formatErrorMessage(err);
      setCacheState({ status: 'error', message: formatted.detail });
    }
  }, []);

  const runPricecheck = useCallback(
    async (rawText: string) => {
      const reqId = ++requestIdRef.current;
      setErrorBanner(null);
      setSettingsOpen(false);
      setInspectedGroupKey(null);
      setIsPricing(true);

      try {
        const result = await pricecheckService.priceItem(rawText);
        if (requestIdRef.current !== reqId) {
          return;
        }
        syncOutcomeToControls(
          result,
          'auto',
          fuzzyPctToTolerancePreset(result.searchParams.fuzzyPct),
        );
      } catch (err) {
        if (requestIdRef.current !== reqId) {
          return;
        }
        setOutcome(null);
        setFilterRows([]);
        setRateLimit(pricecheckService.getRateLimitSnapshot());
        setErrorBanner(formatErrorMessage(err));
      } finally {
        if (requestIdRef.current === reqId) {
          setIsPricing(false);
        }
      }
    },
    [syncOutcomeToControls],
  );

  const handleRerunSearch = useCallback(
    async (opts?: {
      forceSearch?: boolean;
      rows?: FilterRow[];
      fuzzyPct?: number;
      selection?: SelectionPresetKind | null;
      tolerance?: TolerancePresetKind | null;
    }) => {
      if (!outcome || isPricing) {
        return;
      }
      const reqId = ++requestIdRef.current;
      setErrorBanner(null);
      setInspectedGroupKey(null);
      setIsPricing(true);

      const effectiveRows = opts?.rows ?? filterRows;
      const effectiveFuzzy = opts?.fuzzyPct ?? activeFuzzyPct;
      const effectiveSelection = opts?.selection !== undefined ? opts.selection : activeSelection;
      const effectiveTolerance = opts?.tolerance !== undefined ? opts.tolerance : activeTolerance;
      const overrides = buildFilterOverrides(effectiveRows);
      const nextForceSearch = opts?.forceSearch ?? outcome.searchParams.forceSearch;

      try {
        const repriceParams: Parameters<typeof pricecheckService.repriceItem>[2] = {
          status,
          priceOption,
          indexed,
          fuzzyPct: effectiveFuzzy,
          forceSearch: nextForceSearch,
          overrides,
        };
        const result = await pricecheckService.repriceItem(
          outcome.item,
          outcome.ranking,
          repriceParams,
        );
        if (requestIdRef.current !== reqId) {
          return;
        }
        syncOutcomeToControls(result, effectiveSelection, effectiveTolerance);
      } catch (err) {
        if (requestIdRef.current !== reqId) {
          return;
        }
        setRateLimit(pricecheckService.getRateLimitSnapshot());
        setErrorBanner(formatErrorMessage(err));
      } finally {
        if (requestIdRef.current === reqId) {
          setIsPricing(false);
        }
      }
    },
    [
      activeFuzzyPct,
      activeSelection,
      activeTolerance,
      filterRows,
      indexed,
      isPricing,
      outcome,
      priceOption,
      status,
      syncOutcomeToControls,
    ],
  );

  const handleTogglePin = useCallback(() => {
    setIsPinned((prev) => {
      const next = !prev;
      void setPinned(next);
      return next;
    });
  }, []);

  const handleClose = useCallback(() => {
    void hideAndRefocusGame(lastPoeHwndRef.current);
  }, []);

  const handleHeaderMouseDown = useCallback((event: MouseEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, select, a, [role="button"]')) {
      return;
    }
    try {
      void getCurrentWindow().startDragging().catch(() => {
        // Ignore outside Tauri runtime
      });
    } catch {
      // Ignore outside Tauri runtime
    }
  }, []);

  const handleCopyPrice = useCallback((note: string) => {
    void copyTextToClipboard(note);
  }, []);

  const handleOpenTrade = useCallback((url: string) => {
    void openExternalTradeUrl(url);
  }, []);

  const handleToggleRow = useCallback((rowKey: string) => {
    setFilterRows((prev) => toggleFilterRow(prev, rowKey));
    setActiveSelection(null);
    setIsDirty(true);
  }, []);

  const handleChangeBound = useCallback(
    (rowKey: string, field: 'min' | 'max', value: string) => {
      setFilterRows((prev) =>
        prev.map((row) => (row.rowKey === rowKey ? { ...row, [field]: value } : row)),
      );
      setActiveTolerance(null);
      setIsDirty(true);
    },
    [],
  );

  const handleApplySelection = useCallback(
    (_preset: SelectionPresetKind) => {
      if (!outcome || isPricing) return;
      const defaultFuzzy = settings.defaultFuzzyPct;
      const nextTol = fuzzyPctToTolerancePreset(defaultFuzzy);
      const nextRows = applySelectionPreset(
        'auto',
        filterRows,
        outcome.item,
        outcome.ranking,
        defaultFuzzy,
      );
      setFilterRows(nextRows);
      setActiveFuzzyPct(defaultFuzzy);
      setActiveSelection('auto');
      setActiveTolerance(nextTol);
      setIsDirty(true);
    },
    [filterRows, isPricing, outcome, settings.defaultFuzzyPct],
  );

  const handleApplyTolerance = useCallback(
    (preset: TolerancePresetKind) => {
      if (!outcome || isPricing) return;
      const { rows: nextRows, fuzzyPct: nextFuzzy } = applyTolerancePreset(preset, filterRows);
      setFilterRows(nextRows);
      setActiveFuzzyPct(nextFuzzy);
      setActiveTolerance(preset);
      void handleRerunSearch({
        rows: nextRows,
        fuzzyPct: nextFuzzy,
        selection: activeSelection,
        tolerance: preset,
      });
    },
    [activeSelection, filterRows, handleRerunSearch, isPricing, outcome],
  );

  const handleChangeStatus = useCallback((val: TradeSearchStatus) => {
    setStatus(val);
    setIsDirty(true);
  }, []);

  const handleChangeIndexed = useCallback((val: TradeIndexedOption) => {
    setIndexed(val);
    setIsDirty(true);
  }, []);

  const handleChangeRarity = useCallback((val: TradeRarityOption) => {
    setFilterRows((prev) =>
      prev.map((row) =>
        row.rowKey === 'type:rarity'
          ? {
              ...row,
              optionValue: val,
              displayValue: val,
            }
          : row,
      ),
    );
    setIsDirty(true);
  }, []);

  const handleSaveSettings = useCallback(
    async (next: UserSettings) => {
      const prevWeights = activeMetaWeights;
      const prevPriceOption = settings.defaultPriceOption;
      const res = await pricecheckService.updateSettings(next);
      const nextWeights = pricecheckService.getActiveMetaWeights();
      setSettings(res.settings);
      setActiveMetaWeights(nextWeights);
      if (res.snapshot) {
        setCacheState({ status: 'ready', snapshot: res.snapshot });
        setRateLimit(res.snapshot.rateLimit);
      }

      if (res.settings.defaultPriceOption !== prevPriceOption) {
        setPriceOption(res.settings.defaultPriceOption);
        if (outcome) {
          setIsDirty(true);
        }
      }

      // If meta weights changed while an item is loaded, re-rank immediately so user can hit Enter
      if (outcome && prevWeights !== nextWeights) {
        const nextRanking = pricecheckService.rerankItem(outcome.item);
        const initialApplied = nextRanking.selectedFilters.map((f) => ({ id: f.id }));
        setOutcome((prev) => (prev ? { ...prev, ranking: nextRanking } : prev));
        setFilterRows(
          buildInitialFilterRows(
            outcome.item,
            nextRanking,
            initialApplied,
            res.settings.defaultFuzzyPct,
          ),
        );
        setActiveFuzzyPct(res.settings.defaultFuzzyPct);
        setActiveSelection('auto');
        setActiveTolerance(fuzzyPctToTolerancePreset(res.settings.defaultFuzzyPct));
        setIsDirty(true);
      }
    },
    [activeMetaWeights, outcome, settings.defaultPriceOption],
  );

  // Subscribe to background or manual remote MetaWeights updates
  useEffect(() => {
    return pricecheckService.subscribeMetaWeightsChange((nextWeights) => {
      setActiveMetaWeights(nextWeights);
      setOutcome((prev) => {
        if (!prev) {
          return prev;
        }
        const nextRanking = pricecheckService.rerankItem(prev.item);
        const initialApplied = nextRanking.selectedFilters.map((f) => ({ id: f.id }));
        setFilterRows(
          buildInitialFilterRows(
            prev.item,
            nextRanking,
            initialApplied,
            settings.defaultFuzzyPct,
          ),
        );
        setIsDirty(true);
        return { ...prev, ranking: nextRanking };
      });
    });
  }, [settings.defaultFuzzyPct]);

  const priceGroups = useMemo<PriceGroup[]>(() => {
    if (!outcome || outcome.ladder.mode !== 'trade-search') {
      return [];
    }
    return groupMarketListings(
      outcome.ladder.listings,
      outcome.estimate?.evaluatedListings ?? [],
      outcome.rates,
      outcome.staticData,
    );
  }, [outcome]);

  const inspectedGroup = useMemo(
    () => (inspectedGroupKey ? priceGroups.find((g) => g.key === inspectedGroupKey) ?? null : null),
    [inspectedGroupKey, priceGroups],
  );

  const handleInspectGroup = useCallback((group: PriceGroup) => {
    setInspectedGroupKey((prev) => (prev === group.key ? null : group.key));
    setInspectedIndex(0);
  }, []);

  // Auto-fit overlay window height (and scaled width) to rendered content via ResizeObserver
  useLayoutEffect(() => {
    const headerWrap = headerWrapRef.current;
    const bodyEl = bodyElRef.current;
    const bodyInner = bodyInnerRef.current;
    const footerWrap = footerWrapRef.current;
    const shellEl = shellRef.current;
    if (!headerWrap || !bodyEl || !bodyInner || !footerWrap || !shellEl) {
      return;
    }

    let rafId = 0;
    const measureAndResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const shellStyle = getComputedStyle(shellEl);
        const bodyStyle = getComputedStyle(bodyEl);
        const shellPadY =
          parseFloat(shellStyle.paddingTop) + parseFloat(shellStyle.paddingBottom);
        const bodyPadY =
          parseFloat(bodyStyle.paddingTop) + parseFloat(bodyStyle.paddingBottom);

        const contentHeight =
          shellPadY +
          2 + // card top+bottom border
          headerWrap.getBoundingClientRect().height +
          bodyPadY +
          bodyInner.getBoundingClientRect().height +
          footerWrap.getBoundingClientRect().height;

        const minDrawerHeight = settingsOpen ? 460 : inspectedGroup ? 410 : 320;
        const desiredHeight = Math.ceil(Math.max(contentHeight, minDrawerHeight));
        const desiredWidth = Math.round(BASE_OVERLAY_WIDTH * settings.uiScale);
        void resizeOverlayHeight(desiredHeight, desiredWidth);
      });
    };

    const observer = new ResizeObserver(measureAndResize);
    observer.observe(headerWrap);
    observer.observe(bodyInner);
    observer.observe(footerWrap);
    measureAndResize();

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [settings.uiScale, settingsOpen, inspectedGroup, outcome, isPricing, errorBanner]);

  // Boot: background cache load + UAC check
  useEffect(() => {
    void runSync(false);
    void checkElevationMismatch()
      .then((st) => setElevation(st))
      .catch(() => {
        // Ignore outside Tauri runtime
      });
  }, [runSync]);

  // Global keyboard shortcuts: Esc always closes; Enter reruns search if dirty; Left/Right pages inspector
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
        return;
      }

      if (inspectedGroup && !settingsOpen) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          setInspectedIndex((idx) => Math.max(0, idx - 1));
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          setInspectedIndex((idx) => Math.min(inspectedGroup.entries.length - 1, idx + 1));
          return;
        }
      }

      if (event.key === 'Enter' && !settingsOpen && isDirty && outcome && !isPricing) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag !== 'BUTTON' && tag !== 'TEXTAREA') {
          event.preventDefault();
          void handleRerunSearch();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, handleRerunSearch, inspectedGroup, isDirty, isPricing, outcome, settingsOpen]);

  // Tauri event listeners: item-captured & tray-sync-caches
  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    const bind = async () => {
      try {
        const unlistenCapture = await listen<ItemCapturedEvent>('item-captured', (event) => {
          if (!active) return;
          const payload = event.payload;
          setElevation(payload.elevation);
          lastPoeHwndRef.current = payload.capture.poeHwnd;

          if (!payload.capture.ok || !payload.capture.rawText.trim()) {
            setOutcome(null);
            setFilterRows([]);
            setIsPricing(false);
            setErrorBanner({
              title: 'Capture impossible',
              detail:
                payload.capture.error ??
                "Aucun texte d'item détecté dans le presse-papiers.",
            });
            return;
          }

          void runPricecheck(payload.capture.rawText);
        });
        unlisteners.push(unlistenCapture);

        const unlistenSync = await listen('tray-sync-caches', () => {
          if (!active) return;
          void runSync(true);
        });
        unlisteners.push(unlistenSync);
      } catch {
        // Running in plain Vite browser preview without Tauri runtime
      }
    };

    void bind();

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [runPricecheck, runSync]);

  const activeLeague =
    cacheState.status === 'ready' ? cacheState.snapshot.league : outcome?.league ?? 'Standard';
  const availableLeagues = cacheState.status === 'ready' ? cacheState.snapshot.leagues : [];
  const activeStaticData =
    outcome?.staticData ??
    (cacheState.status === 'ready' ? cacheState.snapshot.staticData : undefined);
  const cardRaritySlug = outcome?.item ? outcome.item.rarity.toLowerCase() : 'normal';

  return (
    <div className="overlay-shell" ref={shellRef}>
      <div
        className={`overlay-card poe-frame-${cardRaritySlug} ${isPinned ? 'overlay-card-pinned' : ''}`}
      >
        <div ref={headerWrapRef} className="header-wrap" onMouseDown={handleHeaderMouseDown}>
          <HeaderBar
            item={outcome?.item}
            isPinned={isPinned}
            settingsOpen={settingsOpen}
            onTogglePin={handleTogglePin}
            onToggleSettings={() => {
              setInspectedGroupKey(null);
              setSettingsOpen((prev) => !prev);
            }}
            onClose={handleClose}
          />
        </div>

        <main className="overlay-body" ref={bodyElRef}>
          <div className="overlay-body-inner" ref={bodyInnerRef}>
            {elevation?.mismatch && (
              <div className="banner banner-warn">
                <div className="banner-title">Avertissement UAC / UIPI</div>
                <div>{elevation.message}</div>
              </div>
            )}

            {errorBanner && (
              <div className="banner banner-error">
                <div className="banner-title">{errorBanner.title}</div>
                <div>{errorBanner.detail}</div>
              </div>
            )}

            {isPricing && !outcome && (
              <div className="loading-panel">
                <span className="loading-spinner" />
                <span>Analyse et interrogation de Trade2…</span>
              </div>
            )}

            {!isPricing && !outcome && !errorBanner && (
              <div className="empty-state">
                <p className="empty-state-primary">
                  Survolez un objet en jeu et appuyez sur <kbd>Alt+E</kbd>.
                </p>
                <p className="empty-state-hint">
                  Clic gauche sur l'icône de la barre des tâches pour tester depuis le presse-papiers.
                </p>
              </div>
            )}

            {outcome && (
              <div className={`outcome-stack ${isPricing ? 'outcome-updating' : ''}`}>
                <EstimateBanner
                  {...(outcome.estimate ? { estimate: outcome.estimate } : {})}
                  {...(outcome.directEstimate ? { directEstimate: outcome.directEstimate } : {})}
                  {...(outcome.searchError ? { searchError: outcome.searchError } : {})}
                  {...(activeStaticData ? { staticData: activeStaticData } : {})}
                  ladder={outcome.ladder}
                  priceOption={priceOption}
                  status={status}
                  indexed={indexed}
                  isDirty={isDirty}
                  showInlineSearch={outcome.item.isUnique || !filterRows.some((r) => r.selectable)}
                  isPricing={isPricing}
                  onChangeStatus={handleChangeStatus}
                  onChangeIndexed={handleChangeIndexed}
                  onOpenSettings={() => {
                    setInspectedGroupKey(null);
                    setSettingsOpen(true);
                  }}
                  onCopyPrice={handleCopyPrice}
                  onOpenTrade={handleOpenTrade}
                  onSearch={() => void handleRerunSearch()}
                  onForceTradeSearch={() => void handleRerunSearch({ forceSearch: true })}
                  onRetry={() => void handleRerunSearch()}
                />

                <ItemFilterCard
                  item={outcome.item}
                  rows={filterRows}
                  activeSelection={activeSelection}
                  activeTolerance={activeTolerance}
                  isDirty={isDirty}
                  isPricing={isPricing}
                  onToggleRow={handleToggleRow}
                  onChangeBound={handleChangeBound}
                  onChangeRarity={handleChangeRarity}
                  onApplySelection={handleApplySelection}
                  onApplyTolerance={handleApplyTolerance}
                  onSearch={() => void handleRerunSearch()}
                />

                {outcome.ladder.mode === 'trade-search' && !outcome.searchError && (
                  <MarketListings
                    groups={priceGroups}
                    totalHits={outcome.ladder.totalHits}
                    {...(activeStaticData ? { staticData: activeStaticData } : {})}
                    inspectedGroupKey={inspectedGroupKey}
                    onInspectGroup={handleInspectGroup}
                    onCopyPrice={handleCopyPrice}
                  />
                )}
              </div>
            )}
          </div>

          {inspectedGroup && !settingsOpen && (
            <ListingInspector
              group={inspectedGroup}
              index={inspectedIndex}
              {...(activeStaticData ? { staticData: activeStaticData } : {})}
              onChangeIndex={setInspectedIndex}
              onCopyPrice={handleCopyPrice}
              onClose={() => setInspectedGroupKey(null)}
            />
          )}

          {settingsOpen && (
            <SettingsDrawer
              settings={settings}
              activeLeague={activeLeague}
              leagues={availableLeagues}
              activeMetaWeights={activeMetaWeights}
              onRefreshRemoteWeights={(url) => pricecheckService.refreshRemoteMetaWeights(url)}
              onSave={handleSaveSettings}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </main>

        <div ref={footerWrapRef} className="footer-wrap">
          <FooterBar
            cacheState={cacheState}
            {...(activeStaticData ? { staticData: activeStaticData } : {})}
            rateLimit={rateLimit}
            onSync={() => void runSync(true)}
          />
        </div>
      </div>
    </div>
  );
}
