use std::time::Instant;

use serde::Serialize;

use crate::well_of_souls::{compute_hud_viewport, CapturedBitmap, OcrLineInfo};
use crate::win32::WindowRect;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RitualScanResult {
    pub detected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tribute_cost: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub defer_cost: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub available_tribute: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ritual_panel_rect: Option<WindowRect>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raw_debug_lines: Option<Vec<String>>,
}

#[derive(Debug, Clone)]
pub struct PendingRitualCapture {
    pub captured_at: Instant,
    pub hud_viewport: WindowRect,
    pub ritual_panel_rect: WindowRect,
    pub tooltip_rect: WindowRect,
    pub cursor_x: i32,
    pub cursor_y: i32,
    pub panel_bitmap: CapturedBitmap,
    pub tooltip_bitmap: CapturedBitmap,
}

const ULTRAWIDE_RATIO_THRESHOLD: f64 = 1.85;

// Normalized Ritual Favours cursor zone in 16:9 HUD viewport (excludes inventory x > 0.66 & skill bar y > 0.86)
const RITUAL_CURSOR_X_MIN: f64 = 0.04;
const RITUAL_CURSOR_X_MAX: f64 = 0.60;
const RITUAL_CURSOR_Y_MIN: f64 = 0.12;
const RITUAL_CURSOR_Y_MAX: f64 = 0.86;

// Full Ritual Favours panel crop in normalized 16:9 HUD coordinates
const RITUAL_PANEL_X_MIN: f64 = 0.03;
const RITUAL_PANEL_X_MAX: f64 = 0.62;
const RITUAL_PANEL_Y_MIN: f64 = 0.08;
const RITUAL_PANEL_Y_MAX: f64 = 0.88;

const MIN_TRIBUTE_COST: u32 = 10;
const MAX_TRIBUTE_COST: u32 = 100_000;

/// Checks whether `(cursor_x, cursor_y)` lies inside the Ritual Favours window zone
/// (`x: 0.04..0.60`, `y: 0.12..0.86`) of the 16:9 HUD viewport.
pub fn is_in_ritual_zone(hud_viewport: WindowRect, cursor_x: i32, cursor_y: i32) -> bool {
    let w = hud_viewport.width();
    let h = hud_viewport.height();
    if w <= 0 || h <= 0 {
        return false;
    }
    let nx = (cursor_x - hud_viewport.left) as f64 / w as f64;
    let ny = (cursor_y - hud_viewport.top) as f64 / h as f64;
    (RITUAL_CURSOR_X_MIN..=RITUAL_CURSOR_X_MAX).contains(&nx)
        && (RITUAL_CURSOR_Y_MIN..=RITUAL_CURSOR_Y_MAX).contains(&ny)
}

/// Resolves the 16:9 HUD viewport for a Ritual cursor position (handling ultrawide centered vs left-anchored).
pub fn compute_hud_viewport_for_ritual(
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
    if ratio > ULTRAWIDE_RATIO_THRESHOLD && !is_in_ritual_zone(centered, cursor_x, cursor_y) {
        let hud_w = centered.width();
        let left_anchored = WindowRect {
            left: game_rect.left,
            top: game_rect.top,
            right: game_rect.left + hud_w,
            bottom: game_rect.bottom,
        };
        if is_in_ritual_zone(left_anchored, cursor_x, cursor_y) {
            return left_anchored;
        }
    }

    centered
}

/// Checks whether an `Alt+E` capture qualifies for fast pre-overlay Ritual bitmap capture.
pub fn should_pre_capture_ritual(game_rect: WindowRect, cursor_x: i32, cursor_y: i32) -> bool {
    let hud = compute_hud_viewport_for_ritual(game_rect, cursor_x, cursor_y);
    is_in_ritual_zone(hud, cursor_x, cursor_y)
}

/// Computes the Ritual Favours panel screen rectangle inside the 16:9 HUD viewport.
pub fn compute_ritual_panel_rect(hud_viewport: WindowRect) -> WindowRect {
    let w = hud_viewport.width() as f64;
    let h = hud_viewport.height() as f64;
    WindowRect {
        left: hud_viewport.left + (w * RITUAL_PANEL_X_MIN).round() as i32,
        top: hud_viewport.top + (h * RITUAL_PANEL_Y_MIN).round() as i32,
        right: hud_viewport.left + (w * RITUAL_PANEL_X_MAX).round() as i32,
        bottom: hud_viewport.top + (h * RITUAL_PANEL_Y_MAX).round() as i32,
    }
}

/// Computes a focused crop rectangle around `(cursor_x, cursor_y)` covering the item tooltip and
/// the Tribute price label directly underneath the hovered slot.
pub fn compute_ritual_tooltip_rect(
    hud_viewport: WindowRect,
    game_rect: WindowRect,
    cursor_x: i32,
    cursor_y: i32,
) -> WindowRect {
    let hud_w = hud_viewport.width() as f64;
    let hud_h = hud_viewport.height() as f64;
    let left = (cursor_x - (hud_w * 0.24).round() as i32).max(game_rect.left);
    let right = (cursor_x + (hud_w * 0.28).round() as i32).min(game_rect.right);
    let top = (cursor_y - (hud_h * 0.26).round() as i32).max(game_rect.top);
    let bottom = (cursor_y + (hud_h * 0.28).round() as i32).min(game_rect.bottom);

    if right <= left || bottom <= top {
        return compute_ritual_panel_rect(hud_viewport);
    }

    WindowRect {
        left,
        top,
        right,
        bottom,
    }
}

fn normalize_ocr_letters_upper(raw: &str) -> String {
    raw.chars()
        .map(|c| match c {
            '0' => 'O',
            '1' => 'I',
            _ if c.is_ascii_alphanumeric() => c.to_ascii_uppercase(),
            _ => ' ',
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn has_ritual_screen_marker(lines: &[OcrLineInfo]) -> bool {
    lines.iter().any(|line| {
        let norm = normalize_ocr_letters_upper(&line.text);
        let compact = norm.replace(' ', "");
        compact.contains("RITUAL")
            || compact.contains("RLTUAL")
            || compact.contains("FAVOUR")
            || compact.contains("FAVOR")
            || compact.contains("DEFER")
            || compact.contains("REROLL")
            || compact.contains("TRIBUTE")
            || compact.contains("TRLBUTE")
            || compact.contains("OFFER")
    })
}

fn map_ocr_digit_char(c: char) -> Option<char> {
    match c {
        '0'..='9' => Some(c),
        'O' | 'o' => Some('0'),
        'I' | 'l' | '|' => Some('1'),
        _ => None,
    }
}

fn is_numeric_ocr_token(token: &str, allow_pure_lookalike: bool) -> Option<String> {
    let trimmed = token.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '|' && c != ',');
    if trimmed.is_empty() {
        return None;
    }

    let mut digits = String::new();
    let mut real_digits = 0usize;

    for c in trimmed.chars() {
        if c == ',' || c == '\u{00A0}' {
            continue;
        }
        if let Some(d) = map_ocr_digit_char(c) {
            if c.is_ascii_digit() {
                real_digits += 1;
            }
            digits.push(d);
        } else {
            return None;
        }
    }

    if digits.len() < 2 {
        return None;
    }
    if real_digits == 0 && !allow_pure_lookalike {
        return None;
    }
    Some(digits)
}

/// Extracts all Tribute-plausible integers from an OCR line, handling OCR confusions
/// (`O->0`, `I/l->1`) and thousands separators (`"4,250"`, `"4 250"`, `"12 400"`).
fn extract_tribute_numbers_from_line(line: &str, min_val: u32, max_val: u32) -> Vec<u32> {
    let raw_tokens: Vec<&str> = line.split_whitespace().collect();
    let mut results = Vec::new();
    let mut i = 0;

    while i < raw_tokens.len() {
        let tok = raw_tokens[i];
        let clean_tok = tok.trim_matches(|c: char| matches!(c, ':' | ';' | '(' | ')' | '[' | ']' | '•' | '·' | '.'));

        // Try merging space-separated thousands: e.g. "4" + "250" or "12" + "40O"
        if i + 1 < raw_tokens.len() {
            let head_clean = clean_tok;
            let next_clean = raw_tokens[i + 1]
                .trim_matches(|c: char| matches!(c, ':' | ';' | '(' | ')' | '[' | ']' | '•' | '·' | '.'));

            if !head_clean.is_empty()
                && head_clean.len() <= 3
                && !head_clean.contains(',')
                && !next_clean.contains(',')
                && next_clean.len() == 3
            {
                let head_digits: String = head_clean.chars().filter_map(map_ocr_digit_char).collect();
                let next_digits: String = next_clean.chars().filter_map(map_ocr_digit_char).collect();
                let head_has_real = head_clean.chars().any(|c| c.is_ascii_digit());
                let next_has_real = next_clean.chars().any(|c| c.is_ascii_digit());

                if head_digits.len() == head_clean.len()
                    && next_digits.len() == 3
                    && (head_has_real || next_has_real)
                {
                    let combined = format!("{head_digits}{next_digits}");
                    if let Ok(val) = combined.parse::<u32>() {
                        if (min_val..=max_val).contains(&val) {
                            results.push(val);
                            i += 2;
                            continue;
                        }
                    }
                }
            }
        }

        if let Some(digits) = is_numeric_ocr_token(clean_tok, false) {
            if let Ok(val) = digits.parse::<u32>() {
                if (min_val..=max_val).contains(&val) {
                    results.push(val);
                }
            }
        }
        i += 1;
    }

    results
}

fn is_non_tribute_item_stat_line(line: &str) -> bool {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return true;
    }
    if trimmed.starts_with('+') || trimmed.contains('%') {
        return true;
    }
    let upper = normalize_ocr_letters_upper(trimmed);
    const ITEM_NOISE_KEYWORDS: &[&str] = &[
        "ITEM LEVEL",
        "REQUIRES",
        "LEVEL",
        "STACK SIZE",
        "QUALITY",
        "ARMOUR",
        "EVASION",
        "ENERGY SHIELD",
        "DAMAGE",
        "ATTACKS PER SECOND",
        "CRITICAL",
        "MAXIMUM LIFE",
        "MAXIMUM MANA",
        "RESISTANCE",
        "REROLL",
        "TIER",
        "BUYOUT",
    ];
    ITEM_NOISE_KEYWORDS.iter().any(|kw| upper.contains(kw))
}

fn is_standalone_cost_line(line: &str) -> bool {
    let trimmed = line.trim();
    if trimmed.is_empty() || is_non_tribute_item_stat_line(trimmed) {
        return false;
    }
    let upper = normalize_ocr_letters_upper(trimmed);
    if upper.contains("DEFER") || upper.contains("AVAILABLE") || upper.contains("CURRENT") || upper.contains("YOUR") {
        return false;
    }
    // Check that non-whitespace characters are mostly numeric/separators (e.g. "2,450" or "4 25O")
    let non_space: Vec<char> = trimmed
        .chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, ',' | '•' | '·' | ':' | '.'))
        .collect();
    if non_space.is_empty() {
        return false;
    }
    let digit_like = non_space
        .iter()
        .filter(|&&c| map_ocr_digit_char(c).is_some())
        .count();
    let real_digits = non_space.iter().filter(|c| c.is_ascii_digit()).count();
    real_digits >= 1 && digit_like == non_space.len()
}

#[derive(Debug, Clone, Copy)]
enum LineSource {
    Tooltip,
    Panel,
}

#[derive(Debug, Clone)]
struct PositionedLine<'a> {
    info: &'a OcrLineInfo,
    source: LineSource,
    screen_x: f64,
    screen_y: f64,
}

fn to_screen_coords(line: &OcrLineInfo, rect: WindowRect) -> (f64, f64) {
    let sx = rect.left as f64 + line.x_ratio * rect.width() as f64;
    let sy = rect.top as f64 + line.y_ratio * rect.height() as f64;
    (sx, sy)
}

fn cursor_distance_score(sx: f64, sy: f64, cursor_x: i32, cursor_y: i32) -> f64 {
    // In Ritual Favours, the item's price tag appears slightly below the hovered icon.
    let target_x = cursor_x as f64;
    let target_y = cursor_y as f64 + 36.0;
    let dx = sx - target_x;
    let dy = sy - target_y;
    (dx * dx + dy * dy).sqrt()
}

/// Pure parser extracting Ritual screen confirmation, hovered item `tribute_cost`,
/// optional `defer_cost` and optional `available_tribute` from OCR lines.
pub fn extract_ritual_from_ocr_lines(
    panel_lines: &[OcrLineInfo],
    tooltip_lines: &[OcrLineInfo],
    ritual_panel_rect: WindowRect,
    tooltip_rect: WindowRect,
    cursor_x: i32,
    cursor_y: i32,
) -> RitualScanResult {
    let mut all_lines: Vec<PositionedLine<'_>> =
        Vec::with_capacity(tooltip_lines.len() + panel_lines.len());

    for line in tooltip_lines {
        let (sx, sy) = to_screen_coords(line, tooltip_rect);
        all_lines.push(PositionedLine {
            info: line,
            source: LineSource::Tooltip,
            screen_x: sx,
            screen_y: sy,
        });
    }
    for line in panel_lines {
        let (sx, sy) = to_screen_coords(line, ritual_panel_rect);
        all_lines.push(PositionedLine {
            info: line,
            source: LineSource::Panel,
            screen_x: sx,
            screen_y: sy,
        });
    }

    let mut combined_for_marker = Vec::with_capacity(panel_lines.len() + tooltip_lines.len());
    combined_for_marker.extend_from_slice(panel_lines);
    combined_for_marker.extend_from_slice(tooltip_lines);

    let debug_lines: Vec<String> = all_lines
        .iter()
        .take(24)
        .map(|l| {
            let tag = match l.source {
                LineSource::Tooltip => "T",
                LineSource::Panel => "P",
            };
            format!("[{tag} {:.2},{:.2}] {}", l.info.x_ratio, l.info.y_ratio, l.info.text)
        })
        .collect();

    if !has_ritual_screen_marker(&combined_for_marker) {
        return RitualScanResult {
            detected: false,
            tribute_cost: None,
            defer_cost: None,
            available_tribute: None,
            ritual_panel_rect: Some(ritual_panel_rect),
            raw_debug_lines: Some(debug_lines),
        };
    }

    // 1. Extract Deferral cost (e.g. "Deferral Cost: 368", "Defer Cost: 1,240 Tribute")
    let mut defer_cost: Option<u32> = None;
    let mut defer_best_dist = f64::INFINITY;
    for item in &all_lines {
        let upper = normalize_ocr_letters_upper(&item.info.text);
        if !upper.contains("DEFER") || upper.contains("REROLL") {
            continue;
        }
        let nums = extract_tribute_numbers_from_line(&item.info.text, MIN_TRIBUTE_COST, MAX_TRIBUTE_COST);
        if let Some(&val) = nums.first() {
            let dist = cursor_distance_score(item.screen_x, item.screen_y, cursor_x, cursor_y)
                + match item.source {
                    LineSource::Tooltip => 0.0,
                    LineSource::Panel => 50.0,
                };
            if dist < defer_best_dist {
                defer_best_dist = dist;
                defer_cost = Some(val);
            }
        }
    }

    // 2. Extract unambiguous Available Tribute balance (e.g. "Tribute: 5,420" in header, "Available Tribute: 3,200")
    let mut available_tribute: Option<u32> = None;
    let mut available_line_texts: Vec<&str> = Vec::new();
    for item in &all_lines {
        let upper = normalize_ocr_letters_upper(&item.info.text);
        if upper.contains("COST") || upper.contains("DEFER") || upper.contains("REROLL") {
            continue;
        }
        let is_explicit_balance = upper.contains("AVAILABLE TRIBUTE")
            || upper.contains("CURRENT TRIBUTE")
            || upper.contains("YOUR TRIBUTE")
            || upper.contains("AVAILABLE TRLBUTE");
        let is_panel_header_or_footer_tribute = matches!(item.source, LineSource::Panel)
            && (item.info.y_ratio <= 0.25 || item.info.y_ratio >= 0.78)
            && (upper.contains("TRIBUTE") || upper.contains("TRLBUTE"));

        if is_explicit_balance || is_panel_header_or_footer_tribute {
            let nums = extract_tribute_numbers_from_line(&item.info.text, 1, 500_000);
            if let Some(&val) = nums.first() {
                available_tribute = Some(val);
                available_line_texts.push(&item.info.text);
                break;
            }
        }
    }

    // Also handle two-line header: "TRIBUTE" / "FAVOURS" with a number immediately adjacent in panel header (y <= 0.22)
    if available_tribute.is_none() {
        let header_labels: Vec<&OcrLineInfo> = panel_lines
            .iter()
            .filter(|l| {
                l.y_ratio <= 0.22 && {
                    let u = normalize_ocr_letters_upper(&l.text);
                    (u.contains("TRIBUTE") || u.contains("TRLBUTE"))
                        && !u.contains("COST")
                        && !u.contains("DEFER")
                }
            })
            .collect();

        if let Some(lbl) = header_labels.first() {
            for candidate in panel_lines {
                if candidate.y_ratio <= 0.24
                    && (candidate.y_ratio - lbl.y_ratio).abs() <= 0.06
                    && (candidate.x_ratio - lbl.x_ratio).abs() <= 0.22
                    && is_standalone_cost_line(&candidate.text)
                {
                    let nums = extract_tribute_numbers_from_line(&candidate.text, MIN_TRIBUTE_COST, 500_000);
                    if let Some(&val) = nums.first() {
                        available_tribute = Some(val);
                        available_line_texts.push(&candidate.text);
                        break;
                    }
                }
            }
        }
    }

    // 3. Extract item Tribute cost:
    // Priority A: Explicit labeled cost line ("Cost: 2,450 Tribute", "Tribute Cost: 2450", "2,450 Tribute")
    let mut best_labeled: Option<(u32, f64)> = None;
    for item in &all_lines {
        let upper = normalize_ocr_letters_upper(&item.info.text);
        if upper.contains("DEFER")
            || upper.contains("REROLL")
            || upper.contains("AVAILABLE")
            || upper.contains("CURRENT")
            || upper.contains("YOUR")
            || is_non_tribute_item_stat_line(&item.info.text)
        {
            continue;
        }
        let is_labeled = (upper.contains("COST") && (upper.contains("TRIBUTE") || upper.contains("TRLBUTE") || matches!(item.source, LineSource::Tooltip)))
            || (upper.contains("TRIBUTE") || upper.contains("TRLBUTE"));
        if !is_labeled {
            continue;
        }
        // Skip if this exact line was already identified as the panel header available tribute
        if available_tribute.is_some()
            && matches!(item.source, LineSource::Panel)
            && (item.info.y_ratio <= 0.25 || item.info.y_ratio >= 0.78)
            && !upper.contains("COST")
        {
            continue;
        }

        let nums = extract_tribute_numbers_from_line(&item.info.text, MIN_TRIBUTE_COST, MAX_TRIBUTE_COST);
        if let Some(&val) = nums.first() {
            let dist = cursor_distance_score(item.screen_x, item.screen_y, cursor_x, cursor_y)
                + match item.source {
                    LineSource::Tooltip => 0.0,
                    LineSource::Panel => 40.0,
                };
            if best_labeled.is_none_or(|(_, best_d)| dist < best_d) {
                best_labeled = Some((val, dist));
            }
        }
    }

    // Priority B: Standalone numeric cost under/near the hovered slot (e.g. "2,450" in grid)
    let mut best_slot_cost: Option<(u32, f64)> = None;
    if best_labeled.is_none() {
        for item in &all_lines {
            if !is_standalone_cost_line(&item.info.text) {
                continue;
            }
            if matches!(item.source, LineSource::Panel) && item.info.y_ratio < 0.20 {
                continue;
            }
            // Must be reasonably close to the hovered cursor/slot
            let dx = (item.screen_x - cursor_x as f64).abs();
            let dy = item.screen_y - cursor_y as f64;
            if dx > 220.0 || dy < -90.0 || dy > 180.0 {
                continue;
            }
            let nums = extract_tribute_numbers_from_line(&item.info.text, MIN_TRIBUTE_COST, MAX_TRIBUTE_COST);
            if let Some(&val) = nums.first() {
                if available_tribute == Some(val)
                    && available_line_texts.iter().any(|t| *t == item.info.text)
                {
                    continue;
                }
                let dist = cursor_distance_score(item.screen_x, item.screen_y, cursor_x, cursor_y);
                if best_slot_cost.is_none_or(|(_, best_d)| dist < best_d) {
                    best_slot_cost = Some((val, dist));
                }
            }
        }
    }

    let tribute_cost = best_labeled.or(best_slot_cost).map(|(v, _)| v);

    RitualScanResult {
        detected: true,
        tribute_cost,
        defer_cost,
        available_tribute,
        ritual_panel_rect: Some(ritual_panel_rect),
        raw_debug_lines: Some(debug_lines),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_ritual_cursor_zone_and_excludes_inventory_and_skill_bar() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        // Inside Ritual Favours grid (~0.30, 0.45)
        assert!(is_in_ritual_zone(hud, 576, 486));
        // Inventory on the right (x = 0.80) -> excluded
        assert!(!is_in_ritual_zone(hud, 1536, 486));
        // Right boundary outside Ritual (x = 0.67) -> excluded
        assert!(!is_in_ritual_zone(hud, 1286, 486));
        // Skill bar at bottom (y = 0.92) -> excluded
        assert!(!is_in_ritual_zone(hud, 576, 994));
        // Top margin (y = 0.05) -> excluded
        assert!(!is_in_ritual_zone(hud, 576, 54));
    }

    #[test]
    fn extracts_ritual_costs_with_ocr_confusions_commas_spaces_and_balance() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let panel_rect = compute_ritual_panel_rect(hud);
        let cursor_x = 560;
        let cursor_y = 430;
        let tooltip_rect = compute_ritual_tooltip_rect(hud, hud, cursor_x, cursor_y);

        let panel_lines = vec![
            OcrLineInfo {
                text: "RITUAL FAVOURS".to_string(),
                y_ratio: 0.06,
                x_ratio: 0.35,
            },
            OcrLineInfo {
                text: "Tribute: 5,420".to_string(),
                y_ratio: 0.14,
                x_ratio: 0.40,
            },
            OcrLineInfo {
                text: "Reroll Cost: 1,000".to_string(),
                y_ratio: 0.85,
                x_ratio: 0.25,
            },
            OcrLineInfo {
                text: "1,250".to_string(),
                y_ratio: 0.35,
                x_ratio: 0.12,
            },
        ];

        let tooltip_lines = vec![
            OcrLineInfo {
                text: "Omen of Whittling".to_string(),
                y_ratio: 0.20,
                x_ratio: 0.55,
            },
            OcrLineInfo {
                text: "+42 to maximum Life".to_string(),
                y_ratio: 0.32,
                x_ratio: 0.55,
            },
            OcrLineInfo {
                text: "Cost: 4,25O Tribute".to_string(),
                y_ratio: 0.52,
                x_ratio: 0.55,
            },
            OcrLineInfo {
                text: "Deferral Cost: 638 Tribute".to_string(),
                y_ratio: 0.58,
                x_ratio: 0.55,
            },
        ];

        let res = extract_ritual_from_ocr_lines(
            &panel_lines,
            &tooltip_lines,
            panel_rect,
            tooltip_rect,
            cursor_x,
            cursor_y,
        );

        assert!(res.detected);
        assert_eq!(res.tribute_cost, Some(4250));
        assert_eq!(res.defer_cost, Some(638));
        assert_eq!(res.available_tribute, Some(5420));
    }

    #[test]
    fn extracts_space_separated_thousands_and_slot_price_near_cursor() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let panel_rect = compute_ritual_panel_rect(hud);
        // Cursor hovering over slot at (500, 420)
        let cursor_x = 500;
        let cursor_y = 420;
        let tooltip_rect = compute_ritual_tooltip_rect(hud, hud, cursor_x, cursor_y);

        // Slot price sits right below cursor (~500, 460) -> inside panel_rect (57,86..1190,950):
        // x_ratio = (500 - 58) / 1132 = 0.39, y_ratio = (460 - 86) / 864 = 0.433
        // Distant slot price at (200, 460) -> x_ratio = 0.125
        let panel_lines = vec![
            OcrLineInfo {
                text: "RLTUAL FAV0URS".to_string(),
                y_ratio: 0.05,
                x_ratio: 0.35,
            },
            OcrLineInfo {
                text: "Available Tribute: 3 200".to_string(),
                y_ratio: 0.12,
                x_ratio: 0.40,
            },
            OcrLineInfo {
                text: "1 850".to_string(),
                y_ratio: 0.433,
                x_ratio: 0.125,
            },
            OcrLineInfo {
                text: "l2 400".to_string(),
                y_ratio: 0.433,
                x_ratio: 0.39,
            },
            OcrLineInfo {
                text: "DEFER".to_string(),
                y_ratio: 0.86,
                x_ratio: 0.20,
            },
        ];

        let res = extract_ritual_from_ocr_lines(
            &panel_lines,
            &[],
            panel_rect,
            tooltip_rect,
            cursor_x,
            cursor_y,
        );

        assert!(res.detected);
        assert_eq!(res.tribute_cost, Some(12400));
        assert_eq!(res.available_tribute, Some(3200));
        assert_eq!(res.defer_cost, None);
    }

    #[test]
    fn rejects_non_ritual_screen_and_out_of_range_numbers() {
        let hud = WindowRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        let panel_rect = compute_ritual_panel_rect(hud);
        let tooltip_rect = compute_ritual_tooltip_rect(hud, hud, 500, 420);

        let stash_lines = vec![
            OcrLineInfo {
                text: "STASH".to_string(),
                y_ratio: 0.05,
                x_ratio: 0.25,
            },
            OcrLineInfo {
                text: "4,250".to_string(),
                y_ratio: 0.40,
                x_ratio: 0.30,
            },
        ];

        let not_ritual = extract_ritual_from_ocr_lines(
            &stash_lines,
            &[],
            panel_rect,
            tooltip_rect,
            500,
            420,
        );
        assert!(!not_ritual.detected);

        let ritual_aberrant = vec![
            OcrLineInfo {
                text: "RITUAL".to_string(),
                y_ratio: 0.05,
                x_ratio: 0.25,
            },
            OcrLineInfo {
                text: "Cost: 5 Tribute".to_string(), // < 10 -> filtered
                y_ratio: 0.45,
                x_ratio: 0.30,
            },
            OcrLineInfo {
                text: "Cost: 250,000 Tribute".to_string(), // > 100_000 -> filtered
                y_ratio: 0.52,
                x_ratio: 0.30,
            },
        ];

        let res_aberrant = extract_ritual_from_ocr_lines(
            &ritual_aberrant,
            &[],
            panel_rect,
            tooltip_rect,
            500,
            420,
        );
        assert!(res_aberrant.detected);
        assert_eq!(res_aberrant.tribute_cost, None);
    }
}
