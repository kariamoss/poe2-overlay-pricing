import { useEffect, useState } from 'react';
import type { TradeStaticCategory } from '@poe2-pricecheck/core';
import type { RateLimitSnapshot, ReadyEngineSnapshot } from '../services/pricecheck-service.js';
import type { ReleaseCheckResult } from '../services/update-checker.js';
import { CurrencyConverterPopover } from './CurrencyConverterPopover.js';
import { CurrencyIcon } from './CurrencyIcon.js';
import { RefreshIcon } from './Icons.js';

export type FooterCacheState =
  | { status: 'loading'; message: string }
  | { status: 'ready'; snapshot: ReadyEngineSnapshot }
  | { status: 'error'; message: string };

interface FooterBarProps {
  cacheState: FooterCacheState;
  staticData?: TradeStaticCategory[];
  rateLimit: RateLimitSnapshot;
  converterOpen: boolean;
  releaseInfo?: ReleaseCheckResult | null | undefined;
  onToggleConverter: () => void;
  onCloseConverter: () => void;
  onCopyValue: (text: string) => void;
  onOpenReleaseUrl: (url: string) => void;
  onSync: () => void;
}

function gaugeLevel(util: number, cooldownSecs: number): 'ok' | 'warn' | 'crit' {
  if (cooldownSecs > 0 || util >= 0.75) return 'crit';
  if (util >= 0.45) return 'warn';
  return 'ok';
}

export function FooterBar({
  cacheState,
  staticData,
  rateLimit,
  converterOpen,
  releaseInfo,
  onToggleConverter,
  onCloseConverter,
  onCopyValue,
  onOpenReleaseUrl,
  onSync,
}: FooterBarProps) {
  const [remainingCooldownSecs, setRemainingCooldownSecs] = useState(() =>
    rateLimit.cooldownMs > 0 ? Math.ceil(rateLimit.cooldownMs / 1000) : 0,
  );

  useEffect(() => {
    if (rateLimit.cooldownMs <= 0) {
      setRemainingCooldownSecs(0);
      return;
    }

    const expiresAt = Date.now() + rateLimit.cooldownMs;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingCooldownSecs(rem);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [rateLimit.cooldownMs]);

  const pct = Math.min(100, Math.max(0, Math.round(rateLimit.maxUtilization * 100)));
  const searchPct = Math.round(rateLimit.searchUtilization * 100);
  const fetchPct = Math.round(rateLimit.fetchUtilization * 100);
  const level = gaugeLevel(rateLimit.maxUtilization, remainingCooldownSecs);

  const tierTooltipLines: string[] = [];
  if (rateLimit.tiers && rateLimit.tiers.length > 0) {
    const byPolicy = new Map<string, string[]>();
    for (const t of rateLimit.tiers) {
      const label = t.policy.includes('fetch')
        ? 'Fetch'
        : t.policy.includes('search')
          ? 'Search'
          : t.policy;
      const list = byPolicy.get(label) ?? [];
      list.push(`${t.rule.toLowerCase()} ${t.hits}/${t.maxHits} (${t.periodSeconds}s)`);
      byPolicy.set(label, list);
    }
    for (const [label, entries] of byPolicy.entries()) {
      tierTooltipLines.push(`${label} : ${entries.join(' · ')}`);
    }
  }
  const gaugeTooltip =
    tierTooltipLines.length > 0
      ? `Quota Trade2 (pire palier : ${pct}%)\n${tierTooltipLines.join('\n')}${
          remainingCooldownSecs > 0 ? `\nCooldown : ${remainingCooldownSecs}s` : ''
        }`
      : `Quota Trade2 (max fenêtres) — Search : ${searchPct}% · Fetch : ${fetchPct}%${
          remainingCooldownSecs > 0 ? ` · Cooldown : ${remainingCooldownSecs}s` : ''
        }`;

  const resolvedStatic =
    staticData ?? (cacheState.status === 'ready' ? cacheState.snapshot.staticData : undefined);

  return (
    <>
      {converterOpen && cacheState.status === 'ready' && (
        <CurrencyConverterPopover
          rates={cacheState.snapshot.rates}
          staticData={resolvedStatic}
          onCopyValue={onCopyValue}
          onClose={onCloseConverter}
        />
      )}
      <footer className="overlay-footer">
        <div className="footer-left">
          {cacheState.status === 'ready' && (
            <>
              <span className="status-dot dot-ready" />
              <span className="footer-league" title={cacheState.snapshot.league}>
                {cacheState.snapshot.league}
              </span>
              <span className="footer-sep">·</span>
              <button
                type="button"
                className={`footer-rate-btn mono ${converterOpen ? 'footer-rate-btn-active' : ''}`}
                onClick={onToggleConverter}
                title="Convertisseur rapide"
                aria-expanded={converterOpen}
                aria-label="Convertisseur rapide"
              >
                <span>1</span>
                <CurrencyIcon currency="divine" staticData={resolvedStatic} size={18} />
                <span>div = {Math.round(cacheState.snapshot.rates.divineInExalted)}</span>
                <CurrencyIcon currency="exalted" staticData={resolvedStatic} size={18} />
                <span>ex</span>
              </button>
            </>
          )}
        {cacheState.status === 'loading' && (
          <>
            <span className="status-dot dot-loading" />
            <span className="footer-league">{cacheState.message}</span>
          </>
        )}
        {cacheState.status === 'error' && (
          <>
            <span className="status-dot dot-error" />
            <span className="footer-league" title={cacheState.message}>
              Cache indisponible
            </span>
          </>
        )}
      </div>

      <div className="footer-right">
        {releaseInfo?.hasUpdate && releaseInfo.latestVersion && releaseInfo.htmlUrl && (
          <button
            type="button"
            className="update-badge-btn mono"
            onClick={() => onOpenReleaseUrl(releaseInfo.htmlUrl!)}
            title="Nouvelle version disponible — ouvrir la page de téléchargement"
            aria-label={`Nouvelle version v${releaseInfo.latestVersion} disponible — ouvrir la page de téléchargement`}
          >
            ↑ v{releaseInfo.latestVersion}
          </button>
        )}

        <div
          className="rate-gauge"
          title={gaugeTooltip}
          aria-label={`Utilisation rate-limit ${pct}%`}
        >
          {remainingCooldownSecs > 0 ? (
            <span className="cooldown-pill mono">cooldown {remainingCooldownSecs}s</span>
          ) : (
            <>
              <div className="rate-gauge-track">
                <div
                  className={`rate-gauge-fill gauge-${level}`}
                  style={{ width: `${Math.max(pct, pct > 0 ? 12 : 0)}%` }}
                />
              </div>
              <span className={`rate-gauge-label mono gauge-text-${level}`}>{pct}%</span>
            </>
          )}
        </div>

        <button
          type="button"
          className={`icon-btn footer-sync-btn ${cacheState.status === 'loading' ? 'is-spinning' : ''}`}
          disabled={cacheState.status === 'loading'}
          onClick={onSync}
          title="Synchroniser les caches Trade2 & taux poe.ninja"
          aria-label="Synchroniser"
        >
          <RefreshIcon size={13} />
        </button>
      </div>
    </footer>
    </>
  );
}
