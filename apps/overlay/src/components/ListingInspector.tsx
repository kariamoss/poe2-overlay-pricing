import { useState } from 'react';
import type { TradeStaticCategory } from '@poe2-pricecheck/core';
import {
  formatAgeShort,
  formatCurrencyAmount,
  type PriceGroup,
} from '../utils/filter-state.js';
import { CurrencyIcon } from './CurrencyIcon.js';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
} from './Icons.js';

interface ListingInspectorProps {
  group: PriceGroup;
  index: number;
  staticData?: TradeStaticCategory[];
  onChangeIndex: (nextIndex: number) => void;
  onCopyPrice: (note: string) => void;
  onClose: () => void;
}

function normalizeRaritySlug(rarity?: string): string {
  switch (rarity?.toLowerCase()) {
    case 'unique':
      return 'unique';
    case 'rare':
      return 'rare';
    case 'magic':
      return 'magic';
    case 'currency':
      return 'currency';
    case 'gem':
      return 'gem';
    default:
      return 'normal';
  }
}

function detailsRarityClass(rarity?: string): string {
  return `rarity-${normalizeRaritySlug(rarity)}`;
}

export function ListingInspector({
  group,
  index,
  staticData,
  onChangeIndex,
  onCopyPrice,
  onClose,
}: ListingInspectorProps) {
  const [copied, setCopied] = useState(false);

  const safeIdx = Math.min(Math.max(0, index), Math.max(0, group.entries.length - 1));
  const entry = group.entries[safeIdx];
  if (!entry) {
    return null;
  }

  const { listing, ageHours } = entry;
  const details = listing.itemDetails;
  const summary = listing.item;
  const itemTitle =
    details?.name || details?.typeLine || summary?.name || summary?.typeLine || 'Objet en vente';
  const baseTypeLine = details?.typeLine || summary?.typeLine || '';
  const showBase = Boolean((details?.name || summary?.name) && baseTypeLine);
  const ilvl = details?.ilvl ?? summary?.ilvl;
  const raritySlug = normalizeRaritySlug(details?.rarity);

  const propsList = details?.properties ?? [];
  const qualityProp = propsList.find((p) => /^quality$/i.test(p.name));
  const parsedQualityFromProp = qualityProp?.value.match(/(\d+)/)?.[1];
  const effectiveQuality =
    details?.quality ?? (parsedQualityFromProp ? Number.parseInt(parsedQualityFromProp, 10) : 0);
  const hasGearStats = propsList.some((p) =>
    /^(?:pdps|edps|dps|physical damage|armour|evasion|evasion rating|energy shield|ward)$/i.test(
      p.name,
    ),
  );
  const showQualityRow = Boolean(qualityProp) || details?.quality !== undefined || hasGearStats;

  const enchantMods = details?.enchantMods ?? [];
  const implicitMods =
    details && details.implicitMods.length > 0
      ? details.implicitMods
      : (summary?.implicitMods ?? []);
  const fracturedMods = details?.fracturedMods ?? [];
  const explicitMods =
    details && details.explicitMods.length > 0
      ? details.explicitMods
      : (summary?.explicitMods ?? []);
  const desecratedMods = details?.desecratedMods ?? [];
  const craftedMods = details?.craftedMods ?? [];
  const runeMods = details?.runeMods ?? [];

  const handleCopy = () => {
    onCopyPrice(group.copyNote);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1100);
  };

  const hasUpperMods = enchantMods.length > 0 || implicitMods.length > 0;
  const hasLowerMods =
    fracturedMods.length > 0 ||
    explicitMods.length > 0 ||
    desecratedMods.length > 0 ||
    craftedMods.length > 0 ||
    runeMods.length > 0;
  const hasMods = hasUpperMods || hasLowerMods;

  return (
    <aside className="drawer-backdrop" onClick={onClose}>
      <div
        className={`inspector-panel poe-tooltip-frame poe-frame-${raritySlug}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inspector-header">
          <div className="inspector-price-bar">
            <CurrencyIcon currency={group.currency} staticData={staticData} size={18} />
            <span className="inspector-price mono">{group.displayPrice}</span>
            {group.priceInExalted !== null &&
              group.currency !== 'exalted' &&
              group.currency !== 'ex' && (
                <span className="group-eq mono">
                  ({formatCurrencyAmount(group.priceInExalted, 'exalted')})
                </span>
              )}
            <button
              type="button"
              className={`action-pill ${copied ? 'action-pill-ok' : ''}`}
              onClick={handleCopy}
              title={`Copier "${group.copyNote}"`}
            >
              {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
              <span>{copied ? 'Copié' : '~price'}</span>
            </button>
          </div>

          <div className="inspector-nav">
            {group.entries.length > 1 && (
              <div className="pager-controls">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={safeIdx <= 0}
                  onClick={() => onChangeIndex(safeIdx - 1)}
                  title="Objet précédent"
                  aria-label="Précédent"
                >
                  <ChevronLeftIcon size={15} />
                </button>
                <span className="pager-count mono">
                  {safeIdx + 1}/{group.entries.length}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={safeIdx >= group.entries.length - 1}
                  onClick={() => onChangeIndex(safeIdx + 1)}
                  title="Objet suivant"
                  aria-label="Suivant"
                >
                  <ChevronRightIcon size={15} />
                </button>
              </div>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              title="Fermer l'inspection"
              aria-label="Fermer l'inspection"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        </div>

        <div className={`inspector-cartouche poe-cartouche poe-cartouche-${raritySlug}`}>
          <div className={`inspector-item-name ${detailsRarityClass(details?.rarity)}`}>
            {itemTitle}
          </div>
          {showBase && <div className={`inspector-item-base ${detailsRarityClass(details?.rarity)}`}>{baseTypeLine}</div>}
        </div>

        <div className="inspector-body">
          {(propsList.length > 0 || showQualityRow || ilvl !== undefined) && (
            <div className="inspector-props-block">
              {!qualityProp && showQualityRow && (
                <div
                  className={`poe-prop-line ${effectiveQuality === 0 ? 'poe-prop-muted' : ''}`}
                >
                  <span className="poe-prop-label">Quality: </span>
                  <span
                    className={`mono ${
                      effectiveQuality > 0 ? 'poe-prop-val-aug' : 'poe-prop-val-muted'
                    }`}
                  >
                    {effectiveQuality > 0 ? `+${effectiveQuality}%` : '0%'}
                  </span>
                </div>
              )}
              {propsList.map((prop, i) => {
                const isPdps = /^pdps$/i.test(prop.name);
                const propLabel = isPdps && effectiveQuality < 20 ? 'pDPS (Q20)' : prop.name;
                return (
                  <div
                    key={`${prop.name}-${i}`}
                    className="poe-prop-line"
                    title={
                      isPdps && effectiveQuality < 20
                        ? `pDPS normalisé à 20% qualité (qualité actuelle de l'objet : ${effectiveQuality}%)`
                        : undefined
                    }
                  >
                    <span className="poe-prop-label">{propLabel}</span>
                    {prop.value && (
                      <>
                        <span className="poe-prop-label">: </span>
                        <span
                          className={`mono ${prop.augmented ? 'poe-prop-val-aug' : 'poe-prop-val'}`}
                        >
                          {prop.value}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
              {ilvl !== undefined &&
                !propsList.some((p) => /^item level$/i.test(p.name)) && (
                  <div className="poe-prop-line">
                    <span className="poe-prop-label">Item Level: </span>
                    <span className="poe-prop-val mono">{ilvl}</span>
                  </div>
                )}
            </div>
          )}

          {hasMods ? (
            <div className="inspector-mods-tooltip">
              {hasUpperMods && (
                <>
                  <div className="poe-divider" />
                  <div className="inspector-mod-group">
                    {enchantMods.map((m, i) => (
                      <div key={`en-${i}`} className="insp-mod insp-mod-enchant">
                        {m}
                      </div>
                    ))}
                    {implicitMods.map((m, i) => (
                      <div key={`im-${i}`} className="insp-mod insp-mod-implicit">
                        {m}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {hasLowerMods && (
                <>
                  <div className="poe-divider" />
                  <div className="inspector-mod-group">
                    {fracturedMods.map((m, i) => (
                      <div key={`fr-${i}`} className="insp-mod insp-mod-fractured">
                        {m}
                      </div>
                    ))}
                    {explicitMods.map((m, i) => (
                      <div key={`ex-${i}`} className="insp-mod insp-mod-explicit">
                        {m}
                      </div>
                    ))}
                    {desecratedMods.map((m, i) => (
                      <div key={`de-${i}`} className="insp-mod insp-mod-desecrated">
                        {m}
                      </div>
                    ))}
                    {craftedMods.map((m, i) => (
                      <div key={`cr-${i}`} className="insp-mod insp-mod-crafted">
                        {m}
                      </div>
                    ))}
                    {runeMods.map((m, i) => (
                      <div key={`ru-${i}`} className="insp-mod insp-mod-rune">
                        {m}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="inspector-no-mods">Aucun détail d'affixe retourné par Trade2.</div>
          )}

          {(details?.corrupted ?? summary?.corrupted) ||
          details?.fractured ||
          details?.unidentified ? (
            <div className="inspector-states-line">
              {(details?.corrupted ?? summary?.corrupted) && (
                <span className="poe-corrupted-text">Corrupted</span>
              )}
              {details?.fractured && <span className="poe-fractured-text">Fractured Item</span>}
              {details?.unidentified && <span className="poe-corrupted-text">Unidentified</span>}
            </div>
          ) : null}

          <div className="poe-divider" />
          <div className="inspector-meta-footer">
            <span className="mono">Âge : {formatAgeShort(ageHours)}</span>
            <span className="inspector-seller" title={listing.accountName}>
              Vendeur : <strong>{listing.accountName}</strong> ({listing.onlineStatus})
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
