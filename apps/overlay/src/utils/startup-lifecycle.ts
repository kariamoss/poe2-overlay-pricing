import type { StartupContext } from '../adapters/tauri-win32.js';

/**
 * Returns true when the app was started silently by Windows (--autostart)
 * and Path of Exile 2 is not currently running, meaning startup network calls
 * (poe.ninja rates, remote meta-weights, GitHub release check) must be deferred.
 */
export function shouldDeferStartupNetworkCalls(ctx: StartupContext): boolean {
  return ctx.startedWithAutostart && !ctx.poe2Running;
}

/**
 * Returns true when the first-run onboarding card may be shown automatically on boot.
 * Never opens at boot if started via `--autostart` while PoE2 is closed.
 */
export function shouldShowOnboardingOnBoot(
  ctx: StartupContext,
  hasCompletedOnboarding: boolean,
): boolean {
  if (hasCompletedOnboarding) {
    return false;
  }
  return !ctx.startedWithAutostart || ctx.poe2Running;
}

export type BootTriggerSource = 'boot' | 'poe2-active' | 'manual-open';

/**
 * Coordinates deferred boot network initialization so that `--autostart` launches
 * perform zero startup HTTP calls until PoE2 opens or the user manually opens the overlay.
 */
export class DeferredBootCoordinator {
  private networkBootStarted = false;
  private deferred = false;

  onStartupContext(ctx: StartupContext): { runNetworkBootNow: boolean } {
    if (shouldDeferStartupNetworkCalls(ctx)) {
      this.deferred = true;
      return { runNetworkBootNow: false };
    }
    this.deferred = false;
    this.networkBootStarted = true;
    return { runNetworkBootNow: true };
  }

  onPoe2Active(): { runInitialNetworkBoot: boolean; refreshIfStale: boolean } {
    if (!this.networkBootStarted) {
      this.deferred = false;
      this.networkBootStarted = true;
      return { runInitialNetworkBoot: true, refreshIfStale: false };
    }
    return { runInitialNetworkBoot: false, refreshIfStale: true };
  }

  onManualOpen(): { runInitialNetworkBoot: boolean } {
    if (!this.networkBootStarted) {
      this.deferred = false;
      this.networkBootStarted = true;
      return { runInitialNetworkBoot: true };
    }
    return { runInitialNetworkBoot: false };
  }

  isDeferred(): boolean {
    return this.deferred && !this.networkBootStarted;
  }

  hasStartedNetworkBoot(): boolean {
    return this.networkBootStarted;
  }
}
