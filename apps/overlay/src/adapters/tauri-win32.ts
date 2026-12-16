import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

export interface WindowRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ElevationStatus {
  overlayElevated: boolean;
  poeFound: boolean;
  poeElevated: boolean | null;
  mismatch: boolean;
  message?: string;
}

export interface CaptureItemResult {
  ok: boolean;
  rawText: string;
  cursorX: number;
  cursorY: number;
  gameRect: WindowRect | null;
  poeHwnd: number | null;
  error?: string;
}

export interface ItemCapturedEvent {
  source: 'hotkey' | 'tray' | string;
  capture: CaptureItemResult;
  elevation: ElevationStatus;
}

export interface OcrLineInfo {
  text: string;
  yRatio: number;
}

export interface WellOfSoulsScanResult {
  detected: boolean;
  modLines: string[];
  wellPanelRect: WindowRect | null;
  hudViewport: WindowRect | null;
  rawOcrLines: OcrLineInfo[];
  reason?: string;
}

export interface StartupContext {
  startedWithAutostart: boolean;
  poe2Running: boolean;
}

export interface Poe2LifecycleEvent {
  running: boolean;
}

function hasTauriInternals(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

export async function checkElevationMismatch(): Promise<ElevationStatus> {
  return invoke<ElevationStatus>('check_elevation_mismatch');
}

export async function captureItemText(): Promise<CaptureItemResult> {
  return invoke<CaptureItemResult>('capture_item_text');
}

export async function readClipboardText(): Promise<string | null> {
  return invoke<string | null>('read_clipboard_text');
}

export async function copyTextToClipboard(text: string): Promise<void> {
  try {
    await invoke<void>('write_clipboard_text', { text });
    return;
  } catch {
    // Fallback to Web Clipboard API when running outside Tauri runtime
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  }
}

export async function setPinned(pinned: boolean): Promise<void> {
  try {
    await invoke<void>('set_pinned', { pinned });
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function setOnboardingActive(active: boolean): Promise<void> {
  try {
    await invoke<void>('set_onboarding_active', { active });
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function showOnboardingCentered(): Promise<void> {
  try {
    await invoke<void>('show_onboarding_centered');
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function hideToTray(): Promise<void> {
  try {
    await invoke<void>('hide_to_tray');
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function getOverlayVersion(): Promise<string> {
  try {
    return await getVersion();
  } catch {
    return '1.2.0';
  }
}

export async function resizeOverlayHeight(
  height: number,
  width?: number,
  wellPanelRect?: WindowRect | null,
): Promise<void> {
  try {
    await invoke<void>('resize_overlay_height', {
      height,
      width: width ?? null,
      wellPanelRect: wellPanelRect ?? null,
    });
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function hideAndRefocusGame(hwnd?: number | null): Promise<void> {
  await invoke<void>('hide_and_refocus_game', {
    hwnd: hwnd ?? null,
  });
}

export async function openExternalTradeUrl(url: string): Promise<void> {
  await invoke<void>('suppress_refocus_once');
  await openUrl(url);
}

export async function openExternalReleaseUrl(url: string): Promise<void> {
  try {
    await invoke<void>('suppress_refocus_once');
  } catch {
    // Ignore outside Tauri runtime
  }
  await openUrl(url);
}

export async function scanWellOfSouls(
  cursorX: number,
  cursorY: number,
  forceScan = false,
): Promise<WellOfSoulsScanResult> {
  return invoke<WellOfSoulsScanResult>('scan_well_of_souls', {
    cursorX,
    cursorY,
    forceScan,
  });
}

export async function positionOverlayForWell(wellPanelRect: WindowRect): Promise<void> {
  try {
    await invoke<void>('position_overlay_for_well', { wellPanelRect });
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function clearWellAnchor(): Promise<void> {
  try {
    await invoke<void>('clear_well_anchor');
  } catch {
    // Ignore outside Tauri runtime
  }
}

export async function getAutostartEnabled(): Promise<boolean> {
  if (!hasTauriInternals()) {
    return false;
  }
  try {
    return await invoke<boolean>('get_autostart_enabled');
  } catch {
    return false;
  }
}

export async function setAutostartEnabled(enabled: boolean): Promise<void> {
  if (!hasTauriInternals()) {
    return;
  }
  await invoke<void>('set_autostart_enabled', { enabled });
}

export async function getStartupContext(): Promise<StartupContext> {
  if (!hasTauriInternals()) {
    return {
      startedWithAutostart: false,
      poe2Running: true,
    };
  }
  try {
    return await invoke<StartupContext>('get_startup_context');
  } catch {
    return {
      startedWithAutostart: false,
      poe2Running: true,
    };
  }
}
