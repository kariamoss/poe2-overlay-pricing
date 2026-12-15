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

export async function resizeOverlayHeight(height: number, width?: number): Promise<void> {
  try {
    await invoke<void>('resize_overlay_height', {
      height,
      width: width ?? null,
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
