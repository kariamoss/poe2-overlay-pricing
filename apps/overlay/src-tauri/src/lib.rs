pub mod http;
pub mod storage;
pub mod win32;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Position, Size, State, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const FOCUS_LOSS_GUARD_MS: u128 = 150;
const DEFAULT_OVERLAY_WIDTH: i32 = 520;
const DEFAULT_OVERLAY_HEIGHT: i32 = 640;
const MIN_OVERLAY_HEIGHT_LOGICAL: f64 = 320.0;
const MAX_OVERLAY_HEIGHT_RATIO: f64 = 0.85;

pub struct OverlayState {
    pub last_shown_at: Mutex<Option<Instant>>,
    pub last_poe_hwnd: Mutex<Option<isize>>,
    pub is_capturing: AtomicBool,
    pub is_pinned: AtomicBool,
    pub is_onboarding: AtomicBool,
    pub suppress_next_focus_refocus: AtomicBool,
}

impl Default for OverlayState {
    fn default() -> Self {
        Self {
            last_shown_at: Mutex::new(None),
            last_poe_hwnd: Mutex::new(None),
            is_capturing: AtomicBool::new(false),
            is_pinned: AtomicBool::new(false),
            is_onboarding: AtomicBool::new(false),
            suppress_next_focus_refocus: AtomicBool::new(false),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemCapturedEvent {
    pub source: String,
    pub capture: win32::CaptureItemResult,
    pub elevation: win32::ElevationStatus,
}

fn show_overlay_near(
    app: &AppHandle,
    cursor_x: i32,
    cursor_y: i32,
    game_rect: Option<win32::WindowRect>,
    poe_hwnd: Option<isize>,
) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let state = app.state::<OverlayState>();
    if let Ok(mut guard) = state.last_poe_hwnd.lock() {
        *guard = poe_hwnd;
    }
    if let Ok(mut guard) = state.last_shown_at.lock() {
        *guard = Some(Instant::now());
    }

    let (overlay_w, overlay_h) = match window.outer_size() {
        Ok(size) if size.width > 0 && size.height > 0 => (size.width as i32, size.height as i32),
        _ => {
            let scale = window.scale_factor().unwrap_or(1.0);
            (
                (DEFAULT_OVERLAY_WIDTH as f64 * scale).round() as i32,
                (DEFAULT_OVERLAY_HEIGHT as f64 * scale).round() as i32,
            )
        }
    };

    let monitor_rect = win32::get_monitor_work_area(cursor_x, cursor_y);
    let (x, y) = win32::compute_overlay_position(
        cursor_x,
        cursor_y,
        overlay_w,
        overlay_h,
        game_rect,
        monitor_rect,
    );

    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

fn hide_overlay_internal(app: &AppHandle, explicit_hwnd: Option<isize>, allow_refocus: bool) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }

    let state = app.state::<OverlayState>();
    let target_hwnd = explicit_hwnd.or_else(|| {
        state
            .last_poe_hwnd
            .lock()
            .ok()
            .and_then(|mut guard| guard.take())
    });

    if explicit_hwnd.is_some() {
        if let Ok(mut guard) = state.last_poe_hwnd.lock() {
            *guard = None;
        }
    }

    if allow_refocus {
        if let Some(hwnd) = target_hwnd {
            let _ = win32::refocus_window(hwnd);
        }
    }
}

fn trigger_tray_clipboard_test(app: &AppHandle) {
    app.state::<OverlayState>()
        .is_onboarding
        .store(false, Ordering::SeqCst);
    let (cursor_x, cursor_y) = win32::get_cursor_pos();
    let elevation = win32::check_elevation_mismatch();
    let capture = match win32::read_clipboard_text() {
        Ok(Some(text)) if !text.trim().is_empty() => win32::CaptureItemResult {
            ok: true,
            raw_text: text,
            cursor_x,
            cursor_y,
            game_rect: None,
            poe_hwnd: None,
            error: None,
        },
        Ok(_) => win32::CaptureItemResult {
            ok: false,
            raw_text: String::new(),
            cursor_x,
            cursor_y,
            game_rect: None,
            poe_hwnd: None,
            error: Some(
                "Le presse-papiers est vide. Copiez un objet PoE2 (Ctrl+C ou Ctrl+Alt+C) puis réessayez."
                    .to_string(),
            ),
        },
        Err(err) => win32::CaptureItemResult {
            ok: false,
            raw_text: String::new(),
            cursor_x,
            cursor_y,
            game_rect: None,
            poe_hwnd: None,
            error: Some(err),
        },
    };

    show_overlay_near(app, cursor_x, cursor_y, None, None);
    let _ = app.emit(
        "item-captured",
        ItemCapturedEvent {
            source: "tray".to_string(),
            capture,
            elevation,
        },
    );
}

#[tauri::command]
fn check_elevation_mismatch() -> win32::ElevationStatus {
    win32::check_elevation_mismatch()
}

#[tauri::command]
async fn capture_item_text() -> Result<win32::CaptureItemResult, String> {
    tauri::async_runtime::spawn_blocking(win32::capture_item_text)
        .await
        .map_err(|e| format!("Capture task panicked: {e}"))
}

#[tauri::command]
fn read_clipboard_text() -> Result<Option<String>, String> {
    win32::read_clipboard_text()
}

#[tauri::command]
fn write_clipboard_text(text: String) -> Result<(), String> {
    win32::write_clipboard_text(&text)
}

#[tauri::command]
fn set_pinned(state: State<'_, OverlayState>, pinned: bool) {
    state.is_pinned.store(pinned, Ordering::SeqCst);
}

#[tauri::command]
fn set_onboarding_active(state: State<'_, OverlayState>, active: bool) {
    state.is_onboarding.store(active, Ordering::SeqCst);
}

#[tauri::command]
fn show_onboarding_centered(app: AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let state = app.state::<OverlayState>();
    state.is_onboarding.store(true, Ordering::SeqCst);
    if let Ok(mut guard) = state.last_shown_at.lock() {
        *guard = Some(Instant::now());
    }

    let scale = window.scale_factor().unwrap_or(1.0);
    let (overlay_w, overlay_h) = match window.outer_size() {
        Ok(size) if size.width > 0 && size.height > 0 => (size.width as i32, size.height as i32),
        _ => (
            (DEFAULT_OVERLAY_WIDTH as f64 * scale).round() as i32,
            (DEFAULT_OVERLAY_HEIGHT as f64 * scale).round() as i32,
        ),
    };

    let (cursor_x, cursor_y) = win32::get_cursor_pos();
    let monitor_rect = win32::get_monitor_work_area(cursor_x, cursor_y);
    let (x, y) = win32::compute_centered_position(overlay_w, overlay_h, monitor_rect);

    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) {
    app.state::<OverlayState>()
        .is_onboarding
        .store(false, Ordering::SeqCst);
    hide_overlay_internal(&app, None, false);
}

#[tauri::command]
fn resize_overlay_height(app: AppHandle, height: f64, width: Option<f64>) {
    if !height.is_finite() || height <= 0.0 {
        return;
    }
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let scale = window.scale_factor().unwrap_or(1.0);
    let current_pos = window
        .outer_position()
        .unwrap_or(PhysicalPosition::new(100, 100));
    let current_size = window.outer_size().ok();
    let cur_w_phys = current_size
        .map(|s| s.width as i32)
        .unwrap_or((DEFAULT_OVERLAY_WIDTH as f64 * scale).round() as i32);
    let cur_h_phys = current_size
        .map(|s| s.height as i32)
        .unwrap_or((DEFAULT_OVERLAY_HEIGHT as f64 * scale).round() as i32);

    let monitor_rect = win32::get_monitor_work_area(
        current_pos.x + cur_w_phys / 2,
        current_pos.y + cur_h_phys / 2,
    );

    let max_h_logical = monitor_rect
        .map(|m| (m.height() as f64 * MAX_OVERLAY_HEIGHT_RATIO) / scale)
        .unwrap_or(900.0);
    let min_h_logical = MIN_OVERLAY_HEIGHT_LOGICAL.min(max_h_logical);
    let clamped_h_logical = height.clamp(min_h_logical, max_h_logical).round();

    let cur_w_logical = (cur_w_phys as f64 / scale).round();
    let target_w_logical = match width {
        Some(w) if w.is_finite() && w > 0.0 => {
            let max_w_logical = monitor_rect
                .map(|m| (m.width() as f64 * 0.90) / scale)
                .unwrap_or(900.0);
            w.clamp(420.0_f64.min(max_w_logical), max_w_logical).round()
        }
        _ => cur_w_logical,
    };

    let new_w_phys = (target_w_logical * scale).round() as i32;
    let new_h_phys = (clamped_h_logical * scale).round() as i32;

    if (new_w_phys - cur_w_phys).abs() >= 2 || (new_h_phys - cur_h_phys).abs() >= 2 {
        let _ = window.set_size(Size::Logical(LogicalSize::new(
            target_w_logical,
            clamped_h_logical,
        )));
    }

    if let Some(bounds) = monitor_rect {
        let (clamped_x, clamped_y) = win32::clamp_overlay_position_to_bounds(
            current_pos.x,
            current_pos.y,
            new_w_phys,
            new_h_phys,
            bounds,
        );
        if (clamped_x - current_pos.x).abs() >= 1 || (clamped_y - current_pos.y).abs() >= 1 {
            let _ = window.set_position(Position::Physical(PhysicalPosition::new(
                clamped_x, clamped_y,
            )));
        }
    }
}

#[tauri::command]
fn hide_and_refocus_game(app: AppHandle, hwnd: Option<isize>) {
    hide_overlay_internal(&app, hwnd, true);
}

#[tauri::command]
fn suppress_refocus_once(state: State<'_, OverlayState>) {
    state
        .suppress_next_focus_refocus
        .store(true, Ordering::SeqCst);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http_state = http::HttpClientState::new().expect("failed to initialize HTTP client");

    let alt_e_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::KeyE);

    tauri::Builder::default()
        .manage(http_state)
        .manage(OverlayState::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut != &alt_e_shortcut || event.state() != ShortcutState::Pressed {
                        return;
                    }

                    let state = app.state::<OverlayState>();
                    if state
                        .is_capturing
                        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                        .is_err()
                    {
                        return;
                    }

                    let app_handle = app.clone();
                    std::thread::spawn(move || {
                        let preferred_hwnd = app_handle
                            .state::<OverlayState>()
                            .last_poe_hwnd
                            .lock()
                            .ok()
                            .and_then(|g| *g);

                        let overlay_win = app_handle.get_webview_window("main");
                        let overlay_is_active = overlay_win.as_ref().is_some_and(|w| {
                            w.is_visible().unwrap_or(false) || w.is_focused().unwrap_or(false)
                        });

                        let (cursor_x, cursor_y) = win32::get_cursor_pos();
                        let fg = win32::get_foreground_poe_info();
                        let poe_is_foreground = fg.as_ref().is_some_and(|info| info.is_poe2);
                        let poe_info = if poe_is_foreground {
                            fg
                        } else {
                            win32::find_poe2_window_info(preferred_hwnd)
                        };

                        let should_capture = win32::should_trigger_alt_e(
                            poe_is_foreground,
                            overlay_is_active,
                            poe_info.as_ref().map(|i| i.game_rect),
                            cursor_x,
                            cursor_y,
                        );

                        if should_capture {
                            // Close/hide any currently open overlay first so PoE2 underneath receives
                            // hover/focus cleanly and the previous overlay is replaced by the new item.
                            if overlay_is_active {
                                if let Some(ref w) = overlay_win {
                                    app_handle
                                        .state::<OverlayState>()
                                        .suppress_next_focus_refocus
                                        .store(true, Ordering::SeqCst);
                                    let _ = w.hide();
                                }
                            }

                            if !poe_is_foreground {
                                if let Some(ref info) = poe_info {
                                    let _ = win32::refocus_window(info.hwnd);
                                    let focus_deadline =
                                        Instant::now() + std::time::Duration::from_millis(220);
                                    while Instant::now() < focus_deadline {
                                        if win32::get_foreground_poe_info()
                                            .is_some_and(|cur| cur.is_poe2)
                                        {
                                            break;
                                        }
                                        std::thread::sleep(std::time::Duration::from_millis(15));
                                    }
                                    // Brief settle so PoE2 updates hovered item tooltip under the cursor
                                    std::thread::sleep(std::time::Duration::from_millis(45));
                                }
                            } else if overlay_is_active {
                                std::thread::sleep(std::time::Duration::from_millis(25));
                            }

                            if overlay_is_active {
                                app_handle
                                    .state::<OverlayState>()
                                    .suppress_next_focus_refocus
                                    .store(false, Ordering::SeqCst);
                            }

                            let capture = win32::capture_item_text();
                            let elevation = win32::check_elevation_mismatch();

                            app_handle
                                .state::<OverlayState>()
                                .is_onboarding
                                .store(false, Ordering::SeqCst);

                            show_overlay_near(
                                &app_handle,
                                capture.cursor_x,
                                capture.cursor_y,
                                capture.game_rect,
                                capture.poe_hwnd,
                            );

                            let _ = app_handle.emit(
                                "item-captured",
                                ItemCapturedEvent {
                                    source: "hotkey".to_string(),
                                    capture,
                                    elevation,
                                },
                            );
                        }

                        app_handle
                            .state::<OverlayState>()
                            .is_capturing
                            .store(false, Ordering::SeqCst);
                    });
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            http::http_request,
            storage::cache_read,
            storage::cache_write,
            storage::cache_delete,
            check_elevation_mismatch,
            capture_item_text,
            read_clipboard_text,
            write_clipboard_text,
            set_pinned,
            set_onboarding_active,
            show_onboarding_centered,
            hide_to_tray,
            resize_overlay_height,
            hide_and_refocus_game,
            suppress_refocus_once,
        ])
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::Focused(false) => {
                    let app = window.app_handle();
                    let state = app.state::<OverlayState>();
                    let elapsed_ms = state
                        .last_shown_at
                        .lock()
                        .ok()
                        .and_then(|guard| guard.map(|instant| instant.elapsed().as_millis()));

                    let is_pinned = state.is_pinned.load(Ordering::SeqCst);
                    let is_onboarding = state.is_onboarding.load(Ordering::SeqCst);
                    if !win32::should_hide_on_focus_loss_with_modes(
                        is_pinned,
                        is_onboarding,
                        elapsed_ms,
                        FOCUS_LOSS_GUARD_MS,
                    ) {
                        return;
                    }

                    if window.is_visible().unwrap_or(false) {
                        let suppress = state
                            .suppress_next_focus_refocus
                            .swap(false, Ordering::SeqCst);
                        hide_overlay_internal(app, None, !suppress);
                    }
                }
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    hide_overlay_internal(window.app_handle(), None, true);
                }
                _ => {}
            }
        })
        .setup(move |app| {
            // Register global Alt+E hotkey
            if let Err(err) = app.global_shortcut().register(alt_e_shortcut) {
                eprintln!("Warning: unable to register Alt+E global shortcut: {err}");
            }

            // Build System Tray menu
            let test_item = MenuItem::with_id(
                app,
                "tray_test_clipboard",
                "Afficher / Tester le presse-papiers",
                true,
                None::<&str>,
            )?;
            let sync_item = MenuItem::with_id(
                app,
                "tray_sync_caches",
                "Rafraîchir caches (Sync)",
                true,
                None::<&str>,
            )?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "tray_quit", "Quitter", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&test_item, &sync_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("poe2-overlay-tray")
                .menu(&menu)
                .tooltip("PoE2 Local Pricecheck (Alt+E en jeu)")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "tray_test_clipboard" => {
                        let app_handle = app.clone();
                        std::thread::spawn(move || {
                            trigger_tray_clipboard_test(&app_handle);
                        });
                    }
                    "tray_sync_caches" => {
                        let _ = app.emit("tray-sync-caches", ());
                    }
                    "tray_quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle().clone();
                        std::thread::spawn(move || {
                            trigger_tray_clipboard_test(&app);
                        });
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }

            let _tray = tray_builder.build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running PoE2 Local Pricecheck overlay");
}
