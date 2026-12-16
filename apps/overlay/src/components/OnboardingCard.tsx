import { useEffect, useState } from 'react';

interface OnboardingCardProps {
  appVersion: string;
  initialAutostartEnabled: boolean;
  onComplete: (enableAutostart: boolean) => void;
}

export function OnboardingCard({
  appVersion,
  initialAutostartEnabled,
  onComplete,
}: OnboardingCardProps) {
  const [enableAutostart, setEnableAutostart] = useState(initialAutostartEnabled);

  useEffect(() => {
    setEnableAutostart(initialAutostartEnabled);
  }, [initialAutostartEnabled]);

  return (
    <section className="onboarding-card" aria-label="Guide de démarrage rapide">
      <div className="onboarding-top">
        <div className="onboarding-heading">
          <span className="onboarding-title">PoE2 Pricecheck</span>
          <span className="onboarding-version mono">v{appVersion}</span>
        </div>
        <p className="onboarding-subtitle">
          L'overlay est actif. Vérifiez ces 3 points avant votre premier scan :
        </p>
      </div>

      <div className="poe-divider" />

      <ol className="onboarding-list">
        <li className="onboarding-item">
          <span className="onboarding-num mono">1</span>
          <div className="onboarding-text">
            <strong>Affichage :</strong> lancez PoE2 en{' '}
            <span className="onboarding-highlight">Windowed Fullscreen</span> (Plein écran
            fenêtré).
          </div>
        </li>
        <li className="onboarding-item">
          <span className="onboarding-num mono">2</span>
          <div className="onboarding-text">
            <strong>Langue :</strong> client PoE2 réglé sur{' '}
            <span className="onboarding-highlight">English</span>.
          </div>
        </li>
        <li className="onboarding-item">
          <span className="onboarding-num mono">3</span>
          <div className="onboarding-text">
            <strong>Utilisation :</strong> survolez un objet en jeu et appuyez sur{' '}
            <kbd>Alt + E</kbd> (l'outil reste discret près de l'horloge Windows).
          </div>
        </li>
      </ol>

      <label className="onboarding-autostart-row" htmlFor="onboarding-autostart">
        <input
          id="onboarding-autostart"
          type="checkbox"
          checked={enableAutostart}
          onChange={(e) => setEnableAutostart(e.target.checked)}
        />
        <span>Démarrer avec Windows (en veille tant que PoE2 n'est pas lancé)</span>
      </label>

      <div className="onboarding-actions">
        <button
          type="button"
          className="primary-btn onboarding-cta"
          onClick={() => onComplete(enableAutostart)}
        >
          C'est parti (masquer en arrière-plan)
        </button>
      </div>
    </section>
  );
}
