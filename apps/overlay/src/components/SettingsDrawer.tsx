import { useEffect, useRef, useState } from 'react';
import {
  type MetaWeights,
  type TradeIndexedOption,
  type TradeLeague,
  type TradePriceOption,
  type TradeSearchStatus,
} from '@poe2-pricecheck/core';
import { getAutostartEnabled, setAutostartEnabled } from '../adapters/tauri-win32.js';
import { BUNDLED_META_WEIGHTS } from '../services/meta-weights-bundle.js';
import type { ReleaseCheckResult } from '../services/update-checker.js';
import {
  parseMetaWeightsJson,
  type FontStylePreset,
  type FuzzyPresetPct,
  type UiScalePreset,
  type UserSettings,
} from '../services/user-settings.js';
import { CloseIcon, ExternalLinkIcon, RefreshIcon, UploadIcon } from './Icons.js';

interface SettingsDrawerProps {
  settings: UserSettings;
  activeLeague: string;
  leagues: TradeLeague[];
  activeMetaWeights: MetaWeights;
  appVersion: string;
  autostartEnabled: boolean;
  releaseInfo?: ReleaseCheckResult | null | undefined;
  onRefreshRemoteWeights: (
    url: string,
  ) => Promise<{ ok: true; weights: MetaWeights } | { ok: false; error: string }>;
  onOpenReleaseUrl: (url: string) => void;
  onReopenOnboarding: () => void;
  onAutostartChange: (enabled: boolean) => void;
  onSave: (next: UserSettings) => Promise<void>;
  onClose: () => void;
}

const UI_SCALES: UiScalePreset[] = [0.9, 1, 1.15, 1.3];

function formatGeneratedAt(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) {
    return 'intégré';
  }
  return new Date(ms).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function SettingsDrawer({
  settings,
  activeLeague,
  leagues,
  activeMetaWeights,
  appVersion,
  autostartEnabled: initialAutostartEnabled,
  releaseInfo,
  onRefreshRemoteWeights,
  onOpenReleaseUrl,
  onReopenOnboarding,
  onAutostartChange,
  onSave,
  onClose,
}: SettingsDrawerProps) {
  const [league, setLeague] = useState<string>(settings.league ?? '');
  const [defaultPriceOption, setDefaultPriceOption] = useState<TradePriceOption>(
    settings.defaultPriceOption,
  );
  const [defaultStatus, setDefaultStatus] = useState<TradeSearchStatus>(settings.defaultStatus);
  const [defaultIndexed, setDefaultIndexed] = useState<TradeIndexedOption>(settings.defaultIndexed);
  const [defaultFuzzyPct, setDefaultFuzzyPct] = useState<FuzzyPresetPct>(settings.defaultFuzzyPct);
  const [uiScale, setUiScale] = useState<UiScalePreset>(settings.uiScale);
  const [fontStyle, setFontStyle] = useState<FontStylePreset>(settings.fontStyle);
  const [autoEstimateWellChoice1, setAutoEstimateWellChoice1] = useState<boolean>(
    settings.autoEstimateWellChoice1,
  );
  const [ritualPatientDevotion, setRitualPatientDevotion] = useState<boolean>(
    settings.ritualPatientDevotion,
  );
  const [showDetailedAffixBar, setShowDetailedAffixBar] = useState<boolean>(
    settings.showDetailedAffixBar,
  );
  const [autostart, setAutostart] = useState<boolean>(initialAutostartEnabled);
  const [autostartError, setAutostartError] = useState<string | null>(null);
  const [poeSessId, setPoeSessId] = useState<string>(settings.poeSessId ?? '');
  const [customWeights, setCustomWeights] = useState<MetaWeights | undefined>(
    settings.customMetaWeights,
  );
  const [customWeightsLabel, setCustomWeightsLabel] = useState(settings.customMetaWeightsLabel);
  const [remoteMetaUrl, setRemoteMetaUrl] = useState<string>(settings.remoteMetaWeightsUrl ?? '');
  const [previewMetaWeights, setPreviewMetaWeights] = useState<MetaWeights>(activeMetaWeights);
  const [updatingRemote, setUpdatingRemote] = useState(false);
  const [weightsFeedback, setWeightsFeedback] = useState<{
    tone: 'ok' | 'err';
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    void getAutostartEnabled().then((enabled) => {
      if (mounted) {
        setAutostart(enabled);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseMetaWeightsJson(content);
      if (!parsed.ok) {
        setWeightsFeedback({ tone: 'err', message: parsed.error });
        return;
      }
      setCustomWeights(parsed.weights);
      setCustomWeightsLabel(file.name);
      setPreviewMetaWeights(parsed.weights);
      setWeightsFeedback({
        tone: 'ok',
        message: `Importé : ${file.name} (v${parsed.weights.version} · ${parsed.weights.league})`,
      });
    };
    reader.onerror = () => {
      setWeightsFeedback({ tone: 'err', message: 'Impossible de lire ce fichier.' });
    };
    reader.readAsText(file);
  };

  const handleResetWeights = () => {
    setCustomWeights(undefined);
    setCustomWeightsLabel(undefined);
    setPreviewMetaWeights(BUNDLED_META_WEIGHTS);
    setWeightsFeedback({ tone: 'ok', message: 'Poids intégrés restaurés.' });
  };

  const handleUpdateRemoteWeights = async () => {
    const targetUrl = remoteMetaUrl.trim();
    if (!targetUrl || updatingRemote) {
      return;
    }
    setUpdatingRemote(true);
    setWeightsFeedback(null);
    try {
      const res = await onRefreshRemoteWeights(targetUrl);
      if (!res.ok) {
        setWeightsFeedback({ tone: 'err', message: res.error });
        return;
      }
      setCustomWeights(undefined);
      setCustomWeightsLabel(undefined);
      setPreviewMetaWeights(res.weights);
      setWeightsFeedback({
        tone: 'ok',
        message: `Mis à jour (${res.weights.source} · ${res.weights.league} · ${formatGeneratedAt(res.weights.generatedAt)})`,
      });
    } finally {
      setUpdatingRemote(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setAutostartError(null);
    try {
      await setAutostartEnabled(autostart);
      onAutostartChange(autostart);

      const next: UserSettings = {
        defaultPriceOption,
        defaultStatus,
        defaultIndexed,
        defaultFuzzyPct,
        uiScale,
        fontStyle,
        autoEstimateWellChoice1,
        ritualPatientDevotion,
        showDetailedAffixBar,
        hasCompletedOnboarding: settings.hasCompletedOnboarding,
      };
      if (league.trim()) {
        next.league = league.trim();
      }
      if (poeSessId.trim()) {
        next.poeSessId = poeSessId.trim();
      }
      next.remoteMetaWeightsUrl = remoteMetaUrl.trim();
      if (customWeights) {
        next.customMetaWeights = customWeights;
        if (customWeightsLabel) {
          next.customMetaWeightsLabel = customWeightsLabel;
        }
      }
      await onSave(next);
      onClose();
    } catch (err) {
      setAutostartError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const displayedWeights = customWeights ?? previewMetaWeights;
  const isBundledFallback =
    !customWeights &&
    (displayedWeights === BUNDLED_META_WEIGHTS || displayedWeights.source === 'default');

  return (
    <aside className="drawer-backdrop" onClick={onClose}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2 className="settings-title">Réglages</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title="Fermer les réglages"
            aria-label="Fermer les réglages"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="settings-body">
          <div className="setting-grid-2">
            <div className="setting-field">
              <label className="setting-label" htmlFor="set-league">
                Ligue active
              </label>
              <select
                id="set-league"
                className="setting-select"
                value={league}
                onChange={(e) => setLeague(e.target.value)}
              >
                <option value="">Auto ({activeLeague})</option>
                {leagues.map((lg) => (
                  <option key={lg.id} value={lg.id}>
                    {lg.text || lg.id}
                  </option>
                ))}
              </select>
            </div>

            <div className="setting-field">
              <label className="setting-label">Échelle UI</label>
              <div className="segmented-control segmented-4">
                {UI_SCALES.map((scaleVal) => (
                  <button
                    key={scaleVal}
                    type="button"
                    className={`seg-btn ${uiScale === scaleVal ? 'seg-btn-active' : ''}`}
                    onClick={() => setUiScale(scaleVal)}
                  >
                    {Math.round(scaleVal * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-label">Typographie</label>
            <div className="segmented-control segmented-2">
              <button
                type="button"
                className={`seg-btn ${fontStyle === 'poe2' ? 'seg-btn-active' : ''}`}
                onClick={() => setFontStyle('poe2')}
              >
                Style PoE2 (Fontin)
              </button>
              <button
                type="button"
                className={`seg-btn ${fontStyle === 'modern' ? 'seg-btn-active' : ''}`}
                onClick={() => setFontStyle('modern')}
              >
                Style Moderne (Sans-serif)
              </button>
            </div>
          </div>

          <div className="setting-grid-2">
            <div className="setting-field">
              <label className="setting-label" htmlFor="set-currency">
                Devise Trade2
              </label>
              <select
                id="set-currency"
                className="setting-select"
                value={defaultPriceOption}
                onChange={(e) => setDefaultPriceOption(e.target.value as TradePriceOption)}
              >
                <option value="any">Toutes (défaut)</option>
                <option value="exalted_divine">Ex / Div</option>
                <option value="exalted">Exalted uniquement</option>
                <option value="divine">Divine uniquement</option>
                <option value="chaos">Chaos</option>
              </select>
            </div>

            <div className="setting-field">
              <label className="setting-label" htmlFor="set-status">
                Statut par défaut
              </label>
              <select
                id="set-status"
                className="setting-select"
                value={defaultStatus}
                onChange={(e) => setDefaultStatus(e.target.value as TradeSearchStatus)}
              >
                <option value="securable">Instant Buyout</option>
                <option value="online">Online</option>
                <option value="any">All</option>
              </select>
            </div>
          </div>

          <div className="setting-grid-2">
            <div className="setting-field">
              <label className="setting-label" htmlFor="set-indexed">
                Âge par défaut
              </label>
              <select
                id="set-indexed"
                className="setting-select"
                value={defaultIndexed}
                onChange={(e) => setDefaultIndexed(e.target.value as TradeIndexedOption)}
              >
                <option value="1day">1 jour</option>
                <option value="3days">3 jours</option>
                <option value="1week">1 semaine</option>
                <option value="any">Tous</option>
              </select>
            </div>

            <div className="setting-field">
              <label className="setting-label">Tolérance fuzzy</label>
              <div className="segmented-control segmented-4">
                {([0, 0.05, 0.1, 0.15] as FuzzyPresetPct[]).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`seg-btn ${defaultFuzzyPct === pct ? 'seg-btn-active' : ''}`}
                    onClick={() => setDefaultFuzzyPct(pct)}
                  >
                    {Math.round(pct * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-toggle-row" htmlFor="set-auto-well-choice1">
              <input
                id="set-auto-well-choice1"
                type="checkbox"
                checked={autoEstimateWellChoice1}
                onChange={(e) => setAutoEstimateWellChoice1(e.target.checked)}
              />
              <span>Auto-estimer les choix Well of Souls à bon poids (méta ≥ 2.0)</span>
            </label>
            <div className="setting-hint">
              Estime automatiquement en 1 passe chaque choix ayant un poids méta ≥ 2.0 tant que
              la jauge rate-limit reste &lt; 60%. Les autres lignes gardent le bouton « Estimer ».
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-toggle-row" htmlFor="set-ritual-patient-devotion">
              <input
                id="set-ritual-patient-devotion"
                type="checkbox"
                checked={ritualPatientDevotion}
                onChange={(e) => setRitualPatientDevotion(e.target.checked)}
              />
              <span>Patient Devotion (-50% coût Defer Ritual)</span>
            </label>
            <div className="setting-hint">
              Divise par deux l'estimation du coût de Deferral Ritual (×0.5) lors de l'analyse des
              Faveurs quand le coût exact n'apparaît pas dans l'infobulle.
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-toggle-row" htmlFor="set-detailed-affix-bar">
              <input
                id="set-detailed-affix-bar"
                type="checkbox"
                checked={showDetailedAffixBar}
                onChange={(e) => setShowDetailedAffixBar(e.target.checked)}
              />
              <span>Afficher la barre Préfixes/Suffixes détaillée</span>
            </label>
            <div className="setting-hint">
              Affiche la barre complète des scores Préfixes/Suffixes au-dessus des mods (sinon
              résumée en pastille compacte dans l'en-tête ; toujours affichée pour Well of Souls).
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-toggle-row" htmlFor="set-windows-autostart">
              <input
                id="set-windows-autostart"
                type="checkbox"
                checked={autostart}
                onChange={(e) => setAutostart(e.target.checked)}
              />
              <span>Démarrer avec Windows (veille auto hors PoE2)</span>
            </label>
            <div className="setting-hint">
              Lance l'overlay discrètement dans la barre des tâches au démarrage de Windows sans
              droits administrateur. Tant que PoE2 est fermé, Alt+E est désactivé et aucune requête
              réseau n'est envoyée.
            </div>
            {autostartError && <div className="weights-feedback feedback-err">{autostartError}</div>}
          </div>

          <div className="setting-field">
            <label className="setting-label" htmlFor="set-poesessid">
              POESESSID (optionnel — active weight2)
            </label>
            <div className="setting-input-row">
              <input
                id="set-poesessid"
                type="password"
                autoComplete="off"
                spellCheck={false}
                className="setting-input mono"
                value={poeSessId}
                placeholder="Stocké localement, jamais loggé"
                onChange={(e) => setPoeSessId(e.target.value)}
              />
              {poeSessId && (
                <button type="button" className="mini-btn" onClick={() => setPoeSessId('')}>
                  Effacer
                </button>
              )}
            </div>
          </div>

          <div className="setting-field">
            <label className="setting-label">Poids de méta (meta-weights.json)</label>
            <div className="weights-box">
              <div className="weights-status-col">
                <div className="weights-status">
                  {customWeights ? (
                    <span className="weights-active">
                      Local : <strong>{customWeightsLabel ?? `v${customWeights.version}`}</strong>
                    </span>
                  ) : isBundledFallback ? (
                    <span className="weights-default">
                      Table intégrée ({displayedWeights.league})
                    </span>
                  ) : (
                    <span className="weights-active">
                      Méta distante active (<strong>{displayedWeights.league}</strong>)
                    </span>
                  )}
                </div>
                <div className="weights-meta-line">
                  source : <code>{displayedWeights.source}</code> · ligue :{' '}
                  <code>{displayedWeights.league}</code> · màj :{' '}
                  <span>{formatGeneratedAt(displayedWeights.generatedAt)}</span>
                </div>
              </div>
              <div className="weights-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleImportFile(file);
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon size={12} />
                  <span>Importer JSON</span>
                </button>
                {customWeights && (
                  <button type="button" className="mini-btn" onClick={handleResetWeights}>
                    Réinitialiser
                  </button>
                )}
              </div>
            </div>

            <div className="remote-weights-row">
              <label className="setting-sublabel" htmlFor="set-remote-meta-url">
                URL distante (meta-weights.json)
              </label>
              <div className="setting-input-row">
                <input
                  id="set-remote-meta-url"
                  type="url"
                  autoComplete="off"
                  spellCheck={false}
                  className="setting-input mono"
                  value={remoteMetaUrl}
                  placeholder="https://raw.githubusercontent.com/.../meta-weights.json"
                  onChange={(e) => setRemoteMetaUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="mini-btn"
                  disabled={!remoteMetaUrl.trim() || updatingRemote}
                  onClick={() => void handleUpdateRemoteWeights()}
                >
                  <RefreshIcon size={12} />
                  <span>{updatingRemote ? 'MàJ…' : 'Mettre à jour'}</span>
                </button>
              </div>
            </div>

            {weightsFeedback && (
              <div
                className={`weights-feedback ${
                  weightsFeedback.tone === 'err' ? 'feedback-err' : 'feedback-ok'
                }`}
              >
                {weightsFeedback.message}
              </div>
            )}
          </div>

          <div className="settings-about-row">
            <div className="settings-version-status">
              {releaseInfo?.hasUpdate && releaseInfo.latestVersion && releaseInfo.htmlUrl ? (
                <>
                  <span className="settings-update-text">
                    Mise à jour <strong>v{releaseInfo.latestVersion}</strong> disponible
                  </span>
                  <button
                    type="button"
                    className="mini-btn settings-download-btn"
                    onClick={() => onOpenReleaseUrl(releaseInfo.htmlUrl!)}
                  >
                    <ExternalLinkIcon size={12} />
                    <span>Télécharger</span>
                  </button>
                </>
              ) : (
                <span className="settings-uptodate-text">À jour (v{appVersion})</span>
              )}
            </div>

            <button
              type="button"
              className="settings-guide-link"
              onClick={onReopenOnboarding}
            >
              Revoir le guide rapide
            </button>
          </div>
        </div>

        <div className="settings-footer">
          <button type="button" className="mini-btn" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </aside>
  );
}
