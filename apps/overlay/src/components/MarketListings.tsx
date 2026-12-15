import { useState } from 'react';
import type { TradeStaticCategory } from '@poe2-pricecheck/core';
import {
  formatAgeRange,
  formatCurrencyAmount,
  type PriceGroup,
} from '../utils/filter-state.js';
import { CurrencyIcon } from './CurrencyIcon.js';
import { CheckIcon, CopyIcon, EyeIcon } from './Icons.js';

interface MarketListingsProps {
  groups: PriceGroup[];
  totalHits: number;
  staticData?: TradeStaticCategory[];
  inspectedGroupKey: string | null;
  onInspectGroup: (group: PriceGroup) => void;
  onCopyPrice: (note: string) => void;
}

const INITIAL_VISIBLE_GROUPS = 6;

export function MarketListings({
  groups,
  totalHits,
  staticData,
  inspectedGroupKey,
  onInspectGroup,
  onCopyPrice,
}: MarketListingsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = (group: PriceGroup) => {
    onCopyPrice(group.copyNote);
    setCopiedKey(group.key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === group.key ? null : prev));
    }, 1100);
  };

  const hasOverflow = groups.length > INITIAL_VISIBLE_GROUPS;
  const visibleGroups =
    hasOverflow && !expanded ? groups.slice(0, INITIAL_VISIBLE_GROUPS) : groups;
  const hiddenCount = groups.length - visibleGroups.length;

  return (
    <section className="market-section">
      <div className="market-header">
        <span className="market-title">Marché</span>
        <span className="market-meta mono">
          {groups.length > 0 ? `${groups.length} paliers` : '0 offre'} · {totalHits} total
        </span>
      </div>
      <div className="poe-divider" />

      {groups.length === 0 ? (
        <div className="market-empty">Aucune offre disponible pour ces filtres.</div>
      ) : (
        <>
          <div className="market-list" role="list">
            {visibleGroups.map((group) => {
              const ageText = formatAgeRange(group.minAgeHours, group.maxAgeHours);
              const isInspected = inspectedGroupKey === group.key;
              const isCopied = copiedKey === group.key;

              return (
                <div
                  key={group.key}
                  role="listitem"
                  className={`market-row ${group.allOutliers ? 'market-row-outlier' : ''} ${
                    isInspected ? 'market-row-inspected' : ''
                  }`}
                >
                  <div className="market-row-left">
                    <span
                      className={`group-count mono ${group.count > 1 ? 'group-count-multi' : ''}`}
                      title={`${group.count} offre${group.count > 1 ? 's' : ''} à ce prix`}
                    >
                      ×{group.count}
                    </span>
                    <span className="group-price-wrap">
                      <CurrencyIcon
                        currency={group.currency}
                        staticData={staticData}
                        size={18}
                      />
                      <span className="group-price mono">{group.displayPrice}</span>
                    </span>
                    {group.priceInExalted !== null &&
                      group.currency !== 'exalted' &&
                      group.currency !== 'ex' && (
                        <span className="group-eq mono">
                          ({formatCurrencyAmount(group.priceInExalted, 'exalted')})
                        </span>
                      )}
                  </div>

                  <div className="market-row-right">
                    <span className="group-age mono" title={`Âge des offres : ${ageText}`}>
                      <span className={`fresh-dot fresh-${group.freshness}`} />
                      {ageText}
                    </span>

                    <button
                      type="button"
                      className={`row-icon-btn ${isCopied ? 'row-icon-btn-ok' : ''}`}
                      onClick={() => handleCopy(group)}
                      title={`Copier "${group.copyNote}"`}
                      aria-label={`Copier ${group.copyNote}`}
                    >
                      {isCopied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                    </button>

                    <button
                      type="button"
                      className={`row-icon-btn ${isInspected ? 'row-icon-btn-active' : ''}`}
                      onClick={() => onInspectGroup(group)}
                      title={`Inspecter ${group.count > 1 ? `les ${group.count} objets` : "l'objet"} en vente`}
                      aria-label="Inspecter l'objet en vente"
                    >
                      <EyeIcon size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {hasOverflow && (
            <>
              <div className="poe-divider" />
              <button
                type="button"
                className="market-expand-btn"
                onClick={() => setExpanded((prev) => !prev)}
              >
                {expanded
                  ? 'Réduire'
                  : `Afficher les ${groups.length} paliers (+${hiddenCount})`}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
