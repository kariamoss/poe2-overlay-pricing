use std::time::Instant;

use serde::Serialize;

use crate::win32::{compute_overlay_bounds, WindowRect};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrLineInfo {
    pub text: String,
    pub y_ratio: f64,
    #[serde(skip_serializing)]
    pub x_ratio: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WellOfSoulsScanResult {
    pub detected: bool,
    pub mod_lines: Vec<String>,
    pub well_panel_rect: Option<WindowRect>,
    pub hud_viewport: Option<WindowRect>,
    pub raw_ocr_lines: Vec<OcrLineInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

#[derive(Debug, Clone)]
pub struct CapturedBitmap {
    pub width: i32,
    pub height: i32,
    pub bgra: Vec<u8>,
}

#[derive(Debug, Clone)]
pub struct PendingWellCapture {
    pub captured_at: Instant,
    pub hud_viewport: WindowRect,
    pub well_panel_rect: WindowRect,
    pub bitmap: CapturedBitmap,
}

#[derive(Debug, Clone)]
pub struct PendingWellScan {
    pub captured_at: Instant,
    pub well_panel_rect: WindowRect,
    pub result: WellOfSoulsScanResult,
}

const ULTRAWIDE_RATIO_THRESHOLD: f64 = 1.85;
const ASPECT_16_9: f64 = 16.0 / 9.0;

// Normalized item slot in Well of Souls (inside 16:9 HUD viewport)
const WELL_SLOT_X_MIN: f64 = 0.29;
const WELL_SLOT_X_MAX: f64 = 0.42;
const WELL_SLOT_Y_MIN: f64 = 0.20;
const WELL_SLOT_Y_MAX: f64 = 0.44;

// Slightly wider cursor tolerance for Alt+E proximity check
const WELL_CURSOR_X_MIN: f64 = 0.26;
const WELL_CURSOR_X_MAX: f64 = 0.46;
const WELL_CURSOR_Y_MIN: f64 = 0.18;
const WELL_CURSOR_Y_MAX: f64 = 0.46;

// Exact Well of Souls panel crop rect in normalized 16:9 HUD coordinates
const WELL_PANEL_X_MIN: f64 = 0.22;
const WELL_PANEL_X_MAX: f64 = 0.495;
const WELL_PANEL_Y_MIN: f64 = 0.16;
const WELL_PANEL_Y_MAX: f64 = 0.77;

// OCR vertical & horizontal regions inside the cropped panel
const HEADER_Y_MAX: f64 = 0.26;
const CHOICE_Y_MIN: f64 = 0.44;
const CHOICE_Y_MAX: f64 = 0.86;
const CHOICE_X_MIN: f64 = 0.04;
const CHOICE_X_MAX: f64 = 0.96;
const CONFIRM_Y_MIN: f64 = 0.82;
const MULTILINE_MERGE_Y_GAP: f64 = 0.045;

/// Computes the canonical 16:9 HUD viewport of the PoE2 window.
/// On ultrawide monitors (`width / height > 1.85`), anchors on PoE2's centered 16:9 HUD zone.
pub fn compute_hud_viewport(game_rect: WindowRect) -> WindowRect {
    let w = game_rect.width();
    let h = game_rect.height();
    if w <= 0 || h <= 0 {
        return game_rect;
    }

    let ratio = w as f64 / h as f64;
    if ratio > ULTRAWIDE_RATIO_THRESHOLD {
        let hud_w = (h as f64 * ASPECT_16_9).round() as i32;
        let clamped_w = hud_w.min(w).max(1);
        let left = game_rect.left + ((w - clamped_w) / 2).max(0);
        return WindowRect {
            left,
            top: game_rect.top,
            right: left + clamped_w,
            bottom: game_rect.bottom,
        };
    }

    game_rect
}

/// Resolves the active 16:9 HUD viewport taking ultrawide left vs centered alignment into account
/// when the cursor position is known.
pub fn compute_hud_viewport_for_cursor(
    game_rect: WindowRect,
    cursor_x: i32,
    cursor_y: i32,
) -> WindowRect {
    let centered = compute_hud_viewport(game_rect);
    let w = game_rect.width();
    let h = game_rect.height();
    if w <= 0 || h <= 0 {
        return centered;
    }

    let ratio = w as f64 / h as f64;
    if ratio > ULTRAWIDE_RATIO_THRESHOLD && !is_near_well_item_slot(centered, cursor_x, cursor_y) {
        let hud_w = centered.width();
        let left_anchored = WindowRect {
            left: game_rect.left,
            top: game_rect.top,
            right: game_rect.left + hud_w,
            bottom: game_rect.bottom,
        };
        if is_near_well_item_slot(left_anchored, cursor_x, cursor_y) {
            return left_anchored;
        }
    }

    centered
}

/// Checks whether `(x, y)` lies strictly inside the Well of Souls item slot (`x: 0.29..0.42, y: 0.20..0.44`).
pub fn is_in_well_item_slot(hud_viewport: WindowRect, x: i32, y: i32) -> bool {
    let w = hud_viewport.width();
    let h = hud_viewport.height();
    if w <= 0 || h <= 0 {
        return false;
    }
    let nx = (x - hud_viewport.left) as f64 / w as f64;
    let ny = (y - hud_viewport.top) as f64 / h as f64;
    (WELL_SLOT_X_MIN..=WELL_SLOT_X_MAX).contains(&nx)
        && (WELL_SLOT_Y_MIN..=WELL_SLOT_Y_MAX).contains(&ny)
}

/// Checks whether `(cursor_x, cursor_y)` is in or near the Well of Souls item slot (`x: 0.26..0.46, y: 0.18..0.46`).
pub fn is_near_well_item_slot(hud_viewport: WindowRect, cursor_x: i32, cursor_y: i32) -> bool {
    let w = hud_viewport.width();
    let h = hud_viewport.height();
    if w <= 0 || h <= 0 {
        return false;
    }
    let nx = (cursor_x - hud_viewport.left) as f64 / w as f64;
    let ny = (cursor_y - hud_viewport.top) as f64 / h as f64;
    (WELL_CURSOR_X_MIN..=WELL_CURSOR_X_MAX).contains(&nx)
        && (WELL_CURSOR_Y_MIN..=WELL_CURSOR_Y_MAX).contains(&ny)
}

/// Computes the exact physical screen rectangle of the Well of Souls panel (`x: 0.22..0.49, y: 0.16..0.75`).
pub fn compute_well_panel_rect(hud_viewport: WindowRect) -> WindowRect {
    let w = hud_viewport.width() as f64;
    let h = hud_viewport.height() as f64;
    WindowRect {
        left: hud_viewport.left + (w * WELL_PANEL_X_MIN).round() as i32,
        top: hud_viewport.top + (h * WELL_PANEL_Y_MIN).round() as i32,
        right: hud_viewport.left + (w * WELL_PANEL_X_MAX).round() as i32,
        bottom: hud_viewport.top + (h * WELL_PANEL_Y_MAX).round() as i32,
    }
}

/// Checks whether an item capture on `Alt+E` qualifies for fast pre-overlay Well of Souls bitmap capture.
pub fn should_pre_capture_well(
    game_rect: WindowRect,
    cursor_x: i32,
    cursor_y: i32,
    raw_text: &str,
) -> bool {
    if !raw_text.to_ascii_lowercase().contains("desecrated") {
        return false;
    }
    let hud = compute_hud_viewport_for_cursor(game_rect, cursor_x, cursor_y);
    is_near_well_item_slot(hud, cursor_x, cursor_y)
}

/// Positions the overlay window immediately to the right of `well_panel_rect` (`x = right + 14px`)
/// without overlapping the 3 Well of Souls choices or overflowing off the screen edges.
pub fn compute_well_overlay_position(
    well_panel_rect: WindowRect,
    overlay_w: i32,
    overlay_h: i32,
    game_rect: Option<WindowRect>,
    monitor_rect: Option<WindowRect>,
) -> (i32, i32) {
    const GAP: i32 = 14;
    const MARGIN: i32 = 12;

    let bounds = compute_overlay_bounds(overlay_w, overlay_h, game_rect, monitor_rect, MARGIN);
    let min_x = bounds.left + MARGIN;
    let max_x = (bounds.right - overlay_w - MARGIN).max(min_x);
    let min_y = bounds.top + MARGIN;
    let max_y = (bounds.bottom - overlay_h - MARGIN).max(min_y);

    let preferred_x = well_panel_rect.right + GAP;
    let preferred_y = well_panel_rect.top;

    (
        preferred_x.clamp(min_x, max_x),
        preferred_y.clamp(min_y, max_y),
    )
}

fn normalize_for_header_check(raw: &str) -> String {
    raw.chars()
        .map(|c| match c {
            '0' => 'O',
            '1' => 'L',
            _ if c.is_ascii_alphanumeric() => c.to_ascii_uppercase(),
            _ => ' ',
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn normalize_button_token(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| match c {
            '0' => 'O',
            '1' => 'I',
            _ => c.to_ascii_uppercase(),
        })
        .collect::<String>()
}

fn is_confirm_text(raw: &str) -> bool {
    let norm = normalize_button_token(raw);
    norm == "CONFIRM" || norm == "CONFLRM" || norm.contains("CONFIRM")
}

fn is_confirm_button_line(raw: &str) -> bool {
    let norm = normalize_button_token(raw);
    is_confirm_text(raw) || norm == "REVEAL"
}

fn alnum_count(raw: &str) -> usize {
    raw.chars().filter(|c| c.is_ascii_alphanumeric()).count()
}

/// Pure parser taking OCR lines (sorted or unsorted) from the Well of Souls crop
/// and extracting confirmation of `"WELL OF SOULS"` + up to 3 merged affix choice blocks.
pub fn extract_well_of_souls_from_ocr_lines(
    lines: &[OcrLineInfo],
    well_panel_rect: WindowRect,
    hud_viewport: WindowRect,
) -> WellOfSoulsScanResult {
    let mut sorted = lines.to_vec();
    sorted.sort_by(|a, b| {
        a.y_ratio
            .partial_cmp(&b.y_ratio)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                a.x_ratio
                    .partial_cmp(&b.x_ratio)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });

    let has_full_header = sorted.iter().any(|line| {
        if line.y_ratio >= HEADER_Y_MAX {
            return false;
        }
        let norm = normalize_for_header_check(&line.text);
        let compact = norm.replace(' ', "");
        (norm.contains("WELL") && norm.contains("SOUL")) || compact.contains("WELLOFSOUL")
    });

    let has_partial_well_header = sorted.iter().any(|line| {
        if line.y_ratio >= HEADER_Y_MAX {
            return false;
        }
        let norm = normalize_for_header_check(&line.text);
        norm.contains("WELL")
    });

    let has_confirm_bottom = sorted
        .iter()
        .any(|line| line.y_ratio >= CONFIRM_Y_MIN && is_confirm_text(&line.text));

    let choice_candidates: Vec<&OcrLineInfo> = sorted
        .iter()
        .filter(|line| {
            line.y_ratio >= CHOICE_Y_MIN
                && line.y_ratio <= CHOICE_Y_MAX
                && line.x_ratio >= CHOICE_X_MIN
                && line.x_ratio <= CHOICE_X_MAX
                && !is_confirm_button_line(&line.text)
                && alnum_count(&line.text) >= 4
        })
        .collect();

    let has_two_choice_candidates = choice_candidates
        .iter()
        .filter(|line| line.y_ratio <= 0.85)
        .count()
        >= 2;

    let panel_detected = has_full_header
        || (has_confirm_bottom && (has_partial_well_header || has_two_choice_candidates));

    if !panel_detected {
        let top_preview: Vec<String> = sorted
            .iter()
            .take(5)
            .map(|l| format!("[{:.2}] {}", l.y_ratio, l.text))
            .collect();
        let preview_msg = if top_preview.is_empty() {
            "aucun texte OCR lisible".to_string()
        } else {
            top_preview.join(" | ")
        };
        return WellOfSoulsScanResult {
            detected: false,
            mod_lines: Vec::new(),
            well_panel_rect: Some(well_panel_rect),
            hud_viewport: Some(hud_viewport),
            raw_ocr_lines: sorted,
            reason: Some(format!(
                "Panneau Well of Souls non confirmé (yRatio < {HEADER_Y_MAX:.2} sans WELL/SOUL et pas de CONFIRM >= {CONFIRM_Y_MIN:.2}; OCR: {preview_msg})."
            )),
        };
    }

    let mut merged_blocks: Vec<(f64, String)> = Vec::new();
    for line in choice_candidates {
        let cleaned = line.text.split_whitespace().collect::<Vec<_>>().join(" ");
        if cleaned.is_empty() {
            continue;
        }
        if let Some(last) = merged_blocks.last_mut() {
            if (line.y_ratio - last.0).abs() <= MULTILINE_MERGE_Y_GAP {
                last.0 = line.y_ratio;
                last.1.push(' ');
                last.1.push_str(&cleaned);
                continue;
            }
        }
        merged_blocks.push((line.y_ratio, cleaned));
    }

    let mod_lines: Vec<String> = merged_blocks
        .into_iter()
        .map(|(_, text)| text)
        .take(3)
        .collect();

    let reason = if mod_lines.is_empty() {
        Some("Panneau Well of Souls détecté mais aucun choix d'affixe lisible (cliquez sur Reveal ?).".to_string())
    } else {
        None
    };

    WellOfSoulsScanResult {
        detected: true,
        mod_lines,
        well_panel_rect: Some(well_panel_rect),
        hud_viewport: Some(hud_viewport),
        raw_ocr_lines: sorted,
        reason,
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::ffi::c_void;
    use std::mem::size_of;

    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        HDC, HGDIOBJ, SRCCOPY,
    };

    struct ScreenDcGuard(HDC);
    impl Drop for ScreenDcGuard {
        fn drop(&mut self) {
            if !self.0.is_invalid() {
                unsafe {
                    let _ = ReleaseDC(HWND(std::ptr::null_mut()), self.0);
                }
            }
        }
    }

    struct MemDcGuard(HDC);
    impl Drop for MemDcGuard {
        fn drop(&mut self) {
            if !self.0.is_invalid() {
                unsafe {
                    let _ = DeleteDC(self.0);
                }
            }
        }
    }

    struct GdiObjGuard(HGDIOBJ);
    impl Drop for GdiObjGuard {
        fn drop(&mut self) {
            if !self.0.is_invalid() {
                unsafe {
                    let _ = DeleteObject(self.0);
                }
            }
        }
    }

    struct SelectedObjGuard {
        dc: HDC,
        prev: HGDIOBJ,
    }
    impl Drop for SelectedObjGuard {
        fn drop(&mut self) {
            if !self.dc.is_invalid() && !self.prev.is_invalid() {
                unsafe {
                    let _ = SelectObject(self.dc, self.prev);
                }
            }
        }
    }

    /// Captures the exact physical screen rectangle `rect` into an in-memory BGRA buffer via GDI (`BitBlt` + `GetDIBits`).
    pub fn capture_screen_rect_bgra(rect: WindowRect) -> Result<CapturedBitmap, String> {
        let w = rect.width();
        let h = rect.height();
        if w <= 0 || h <= 0 {
            return Err("Rectangle de capture Well of Souls vide.".to_string());
        }

        unsafe {
            let hdc_screen = GetDC(HWND(std::ptr::null_mut()));
            if hdc_screen.is_invalid() {
                return Err("GetDC(écran) a échoué.".to_string());
            }
            let _screen_guard = ScreenDcGuard(hdc_screen);

            let hdc_mem = CreateCompatibleDC(hdc_screen);
            if hdc_mem.is_invalid() {
                return Err("CreateCompatibleDC a échoué.".to_string());
            }
            let _mem_guard = MemDcGuard(hdc_mem);

            let hbmp = CreateCompatibleBitmap(hdc_screen, w, h);
            if hbmp.is_invalid() {
                return Err("CreateCompatibleBitmap a échoué.".to_string());
            }
            let _bmp_guard = GdiObjGuard(HGDIOBJ(hbmp.0));

            let prev_obj = SelectObject(hdc_mem, HGDIOBJ(hbmp.0));
            if prev_obj.is_invalid() {
                return Err("SelectObject a échoué.".to_string());
            }
            let _sel_guard = SelectedObjGuard {
                dc: hdc_mem,
                prev: prev_obj,
            };

            BitBlt(
                hdc_mem,
                0,
                0,
                w,
                h,
                hdc_screen,
                rect.left,
                rect.top,
                SRCCOPY,
            )
            .map_err(|e| format!("BitBlt a échoué: {e}"))?;

            let mut bmi = BITMAPINFO::default();
            bmi.bmiHeader = BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h, // top-down DIB
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                biSizeImage: 0,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: 0,
                biClrImportant: 0,
            };

            let byte_len = (w as usize) * (h as usize) * 4;
            let mut bgra = vec![0u8; byte_len];

            let lines_copied = GetDIBits(
                hdc_mem,
                hbmp,
                0,
                h as u32,
                Some(bgra.as_mut_ptr() as *mut c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            );
            if lines_copied == 0 {
                return Err("GetDIBits a échoué.".to_string());
            }

            // Ensure opaque alpha channel for WinRT SoftwareBitmap(Bgra8)
            for chunk in bgra.chunks_exact_mut(4) {
                chunk[3] = 255;
            }

            Ok(CapturedBitmap {
                width: w,
                height: h,
                bgra,
            })
        }
    }

    fn create_ocr_engine() -> Result<OcrEngine, String> {
        if let Ok(lang) = Language::CreateLanguage(&HSTRING::from("en-US")) {
            if let Ok(engine) = OcrEngine::TryCreateFromLanguage(&lang) {
                return Ok(engine);
            }
        }
        OcrEngine::TryCreateFromUserProfileLanguages()
            .map_err(|e| format!("Impossible d'initialiser Windows OcrEngine: {e}"))
    }

    /// Runs native Windows `Media.Ocr` on an in-memory BGRA bitmap and returns lines sorted top-to-bottom.
    pub fn ocr_bgra_bitmap(bitmap: &CapturedBitmap) -> Result<Vec<OcrLineInfo>, String> {
        if bitmap.width <= 0 || bitmap.height <= 0 || bitmap.bgra.is_empty() {
            return Err("Image OCR invalide ou vide.".to_string());
        }

        let writer = DataWriter::new().map_err(|e| format!("DataWriter::new: {e}"))?;
        writer
            .WriteBytes(&bitmap.bgra)
            .map_err(|e| format!("DataWriter::WriteBytes: {e}"))?;
        let buffer = writer
            .DetachBuffer()
            .map_err(|e| format!("DataWriter::DetachBuffer: {e}"))?;

        let software_bitmap = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(
            &buffer,
            BitmapPixelFormat::Bgra8,
            bitmap.width,
            bitmap.height,
            BitmapAlphaMode::Ignore,
        )
        .map_err(|e| format!("SoftwareBitmap::CreateCopyWithAlphaFromBuffer: {e}"))?;

        let engine = create_ocr_engine()?;
        let async_op = engine
            .RecognizeAsync(&software_bitmap)
            .map_err(|e| format!("OcrEngine::RecognizeAsync: {e}"))?;
        let ocr_result = async_op
            .get()
            .map_err(|e| format!("OcrEngine::RecognizeAsync::get: {e}"))?;

        let lines_view = ocr_result
            .Lines()
            .map_err(|e| format!("OcrResult::Lines: {e}"))?;

        let img_w = bitmap.width as f64;
        let img_h = bitmap.height as f64;
        let mut out: Vec<OcrLineInfo> = Vec::with_capacity(lines_view.Size().unwrap_or(0) as usize);

        for line in lines_view {
            let text = line.Text().map(|s| s.to_string()).unwrap_or_default();
            if text.trim().is_empty() {
                continue;
            }

            let mut min_y = f64::INFINITY;
            let mut max_y = f64::NEG_INFINITY;
            let mut min_x = f64::INFINITY;

            if let Ok(words) = line.Words() {
                for word in words {
                    if let Ok(rect) = word.BoundingRect() {
                        let wy1 = rect.Y as f64;
                        let wy2 = (rect.Y + rect.Height) as f64;
                        let wx1 = rect.X as f64;
                        if wy1 < min_y {
                            min_y = wy1;
                        }
                        if wy2 > max_y {
                            max_y = wy2;
                        }
                        if wx1 < min_x {
                            min_x = wx1;
                        }
                    }
                }
            }

            let y_ratio = if min_y.is_finite() && max_y.is_finite() {
                (((min_y + max_y) * 0.5) / img_h).clamp(0.0, 1.0)
            } else {
                0.5
            };
            let x_ratio = if min_x.is_finite() {
                (min_x / img_w).clamp(0.0, 1.0)
            } else {
                0.0
            };

            out.push(OcrLineInfo {
                text,
                y_ratio,
                x_ratio,
            });
        }

        out.sort_by(|a, b| {
            a.y_ratio
                .partial_cmp(&b.y_ratio)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| {
                    a.x_ratio
                        .partial_cmp(&b.x_ratio)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
        });

        Ok(out)
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    pub fn capture_screen_rect_bgra(_rect: WindowRect) -> Result<CapturedBitmap, String> {
        Err("Capture GDI non supportée hors Windows.".to_string())
    }

    pub fn ocr_bgra_bitmap(_bitmap: &CapturedBitmap) -> Result<Vec<OcrLineInfo>, String> {
        Err("OCR Windows non supporté hors Windows.".to_string())
    }
}

pub use imp::{capture_screen_rect_bgra, ocr_bgra_bitmap};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_16_9_hud_viewport_for_standard_and_ultrawide() {
        let std_1080 = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        assert_eq!(compute_hud_viewport(std_1080), std_1080);

        let uw_3440 = WindowRect {
            left: 0,
            top: 0,
            right: 3440,
            bottom: 1440,
        };
        let hud = compute_hud_viewport(uw_3440);
        // 1440 * 16 / 9 = 2560, centered in 3440 -> left = 440, right = 3000
        assert_eq!(hud.width(), 2560);
        assert_eq!(hud.left, 440);
        assert_eq!(hud.right, 3000);
        assert_eq!(hud.height(), 1440);
    }

    #[test]
    fn checks_well_slot_and_proximity_bounds() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        // Center of Well of Souls item slot (~0.355, 0.32)
        assert!(is_in_well_item_slot(hud, 680, 345));
        assert!(is_near_well_item_slot(hud, 680, 345));

        // Near edge of slot (0.27, 0.45): outside strict slot, inside proximity check
        assert!(!is_in_well_item_slot(hud, 518, 486));
        assert!(is_near_well_item_slot(hud, 518, 486));

        // Inventory area on the right (x=0.80) -> outside both
        assert!(!is_in_well_item_slot(hud, 1536, 400));
        assert!(!is_near_well_item_slot(hud, 1536, 400));
    }

    #[test]
    fn computes_well_panel_rect_and_non_overlapping_overlay_position() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let well_rect = compute_well_panel_rect(hud);
        assert_eq!(well_rect.left, 422);
        assert_eq!(well_rect.right, 950);
        assert_eq!(well_rect.top, 173);
        assert_eq!(well_rect.bottom, 832);

        let (ox, oy) = compute_well_overlay_position(well_rect, 520, 620, Some(hud), Some(hud));
        assert_eq!(ox, 964); // well_rect.right (950) + 14px
        assert_eq!(oy, 173); // aligned with well_rect.top
        assert!(ox > well_rect.right);
        assert!(ox + 520 <= 1920 - 12);

        // Narrow screen fallback: clamps before overflowing right edge
        let small = WindowRect {
            left: 0,
            top: 0,
            right: 1280,
            bottom: 720,
        };
        let small_well = compute_well_panel_rect(small);
        let (sx, sy) =
            compute_well_overlay_position(small_well, 680, 500, Some(small), Some(small));
        assert_eq!(sx, 1280 - 680 - 12);
        assert!(sy + 500 <= 720 - 12);
    }

    #[test]
    fn extracts_three_choices_merging_wrapped_lines_and_ignoring_confirm() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let panel = compute_well_panel_rect(hud);

        let ocr_lines = vec![
            OcrLineInfo {
                text: "WELL OF SOULS".to_string(),
                y_ratio: 0.08,
                x_ratio: 0.3,
            },
            OcrLineInfo {
                text: "Foe Coil".to_string(),
                y_ratio: 0.25,
                x_ratio: 0.4,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.48,
                x_ratio: 0.15,
            },
            // Wrapped 2-line choice (vertical gap 0.035 <= 0.045)
            OcrLineInfo {
                text: "Adds 1 to 23 Lightning".to_string(),
                y_ratio: 0.61,
                x_ratio: 0.15,
            },
            OcrLineInfo {
                text: "Damage to Attacks".to_string(),
                y_ratio: 0.645,
                x_ratio: 0.2,
            },
            // Noise outside button band or near horizontal edges -> must be ignored
            OcrLineInfo {
                text: "Buyout 3j".to_string(),
                y_ratio: 0.35,
                x_ratio: 0.90,
            },
            OcrLineInfo {
                text: "Edge noise".to_string(),
                y_ratio: 0.70,
                x_ratio: 0.98,
            },
            OcrLineInfo {
                text: "+44 to Evasion Rating".to_string(),
                y_ratio: 0.77,
                x_ratio: 0.15,
            },
            OcrLineInfo {
                text: "CONFIRM".to_string(),
                y_ratio: 0.85,
                x_ratio: 0.35,
            },
        ];

        let parsed = extract_well_of_souls_from_ocr_lines(&ocr_lines, panel, hud);
        assert!(parsed.detected);
        assert_eq!(
            parsed.mod_lines,
            vec![
                "+42 to maximum Life".to_string(),
                "Adds 1 to 23 Lightning Damage to Attacks".to_string(),
                "+44 to Evasion Rating".to_string(),
            ]
        );
    }

    #[test]
    fn accepts_well_header_up_to_y_ratio_026_and_ocr_confusions() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 2560,
            bottom: 1440,
        };
        let panel = compute_well_panel_rect(hud);

        let ocr_lines = vec![
            OcrLineInfo {
                text: "THE WELL 0F S0ULS".to_string(),
                y_ratio: 0.22,
                x_ratio: 0.28,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.50,
                x_ratio: 0.20,
            },
        ];

        let parsed = extract_well_of_souls_from_ocr_lines(&ocr_lines, panel, hud);
        assert!(parsed.detected);
        assert_eq!(parsed.mod_lines, vec!["+42 to maximum Life".to_string()]);
    }

    #[test]
    fn detects_well_when_poe2_tooltip_truncates_or_covers_header_with_confirm_and_choices() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 2560,
            bottom: 1440,
        };
        let panel = compute_well_panel_rect(hud);

        // Case 1: "THE WELL OF SO" truncated by hovered item tooltip + 3 affixes + CONFIRM
        let truncated_header_lines = vec![
            OcrLineInfo {
                text: "THE WELL OF SO".to_string(),
                y_ratio: 0.12,
                x_ratio: 0.25,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.48,
                x_ratio: 0.20,
            },
            OcrLineInfo {
                text: "Adds 1 to 23 Lightning Damage to Attacks".to_string(),
                y_ratio: 0.62,
                x_ratio: 0.15,
            },
            OcrLineInfo {
                text: "+44 to Evasion Rating".to_string(),
                y_ratio: 0.76,
                x_ratio: 0.20,
            },
            OcrLineInfo {
                text: "CONFIRM".to_string(),
                y_ratio: 0.90,
                x_ratio: 0.35,
            },
        ];

        let res_truncated =
            extract_well_of_souls_from_ocr_lines(&truncated_header_lines, panel, hud);
        assert!(res_truncated.detected);
        assert_eq!(res_truncated.mod_lines.len(), 3);

        // Case 2: Header completely covered by tooltip, only 3 affixes + CONFIRM visible
        let hidden_header_lines = vec![
            OcrLineInfo {
                text: "Foe Coil".to_string(),
                y_ratio: 0.10,
                x_ratio: 0.40,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.48,
                x_ratio: 0.20,
            },
            OcrLineInfo {
                text: "Adds 1 to 23 Lightning Damage to Attacks".to_string(),
                y_ratio: 0.62,
                x_ratio: 0.15,
            },
            OcrLineInfo {
                text: "+44 to Evasion Rating".to_string(),
                y_ratio: 0.76,
                x_ratio: 0.20,
            },
            OcrLineInfo {
                text: "C0NF1RM".to_string(),
                y_ratio: 0.90,
                x_ratio: 0.35,
            },
        ];

        let res_hidden = extract_well_of_souls_from_ocr_lines(&hidden_header_lines, panel, hud);
        assert!(res_hidden.detected);
        assert_eq!(res_hidden.mod_lines.len(), 3);
    }

    #[test]
    fn rejects_panel_without_well_of_souls_header() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let panel = compute_well_panel_rect(hud);

        let ocr_lines = vec![
            OcrLineInfo {
                text: "CURRENCY STASH".to_string(),
                y_ratio: 0.08,
                x_ratio: 0.2,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.50,
                x_ratio: 0.2,
            },
        ];

        let parsed = extract_well_of_souls_from_ocr_lines(&ocr_lines, panel, hud);
        assert!(!parsed.detected);
        assert!(parsed.mod_lines.is_empty());
    }
}
