import { describe, expect, it } from 'vitest';
import {
  DeferredBootCoordinator,
  shouldDeferStartupNetworkCalls,
  shouldShowOnboardingOnBoot,
} from '../src/utils/startup-lifecycle.js';

describe('Autostart deferred boot & standby lifecycle', () => {
  it('defers network boot and onboarding when started with --autostart and PoE2 is closed', () => {
    const ctx = { startedWithAutostart: true, poe2Running: false };
    expect(shouldDeferStartupNetworkCalls(ctx)).toBe(true);
    expect(shouldShowOnboardingOnBoot(ctx, false)).toBe(false);
    expect(shouldShowOnboardingOnBoot(ctx, true)).toBe(false);

    const coordinator = new DeferredBootCoordinator();
    expect(coordinator.onStartupContext(ctx)).toEqual({ runNetworkBootNow: false });
    expect(coordinator.isDeferred()).toBe(true);
    expect(coordinator.hasStartedNetworkBoot()).toBe(false);

    // PoE2 launches later -> runs initial network boot once
    expect(coordinator.onPoe2Active()).toEqual({
      runInitialNetworkBoot: true,
      refreshIfStale: false,
    });
    expect(coordinator.isDeferred()).toBe(false);
    expect(coordinator.hasStartedNetworkBoot()).toBe(true);

    // Subsequent PoE2 relaunches -> only refreshes stale caches (poe.ninja / meta-weights / release)
    expect(coordinator.onPoe2Active()).toEqual({
      runInitialNetworkBoot: false,
      refreshIfStale: true,
    });
  });

  it('triggers deferred network boot on manual tray open and never duplicates on subsequent PoE2 launch', () => {
    const coordinator = new DeferredBootCoordinator();
    expect(
      coordinator.onStartupContext({ startedWithAutostart: true, poe2Running: false }),
    ).toEqual({ runNetworkBootNow: false });

    // User clicks tray icon to inspect clipboard or settings
    expect(coordinator.onManualOpen()).toEqual({ runInitialNetworkBoot: true });
    expect(coordinator.isDeferred()).toBe(false);

    // Repeated manual opens do not re-run initial boot
    expect(coordinator.onManualOpen()).toEqual({ runInitialNetworkBoot: false });

    // Later PoE2 launch refreshes stale caches without repeating full initial boot
    expect(coordinator.onPoe2Active()).toEqual({
      runInitialNetworkBoot: false,
      refreshIfStale: true,
    });
  });

  it('runs network boot immediately on normal launch or when PoE2 is already running', () => {
    const normalClosed = { startedWithAutostart: false, poe2Running: false };
    expect(shouldDeferStartupNetworkCalls(normalClosed)).toBe(false);
    expect(shouldShowOnboardingOnBoot(normalClosed, false)).toBe(true);
    expect(shouldShowOnboardingOnBoot(normalClosed, true)).toBe(false);

    const autostartWithPoe2 = { startedWithAutostart: true, poe2Running: true };
    expect(shouldDeferStartupNetworkCalls(autostartWithPoe2)).toBe(false);
    expect(shouldShowOnboardingOnBoot(autostartWithPoe2, false)).toBe(true);

    const coordinator = new DeferredBootCoordinator();
    expect(coordinator.onStartupContext(normalClosed)).toEqual({ runNetworkBootNow: true });
    expect(coordinator.hasStartedNetworkBoot()).toBe(true);
  });
});
