use serde::Serialize;
use std::sync::Mutex;

#[cfg(desktop)]
use std::sync::atomic::{AtomicU64, Ordering};
#[cfg(desktop)]
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

pub const TRAY_POPUP_WIDTH: i32 = 292;
pub const TRAY_POPUP_HEIGHT_BASE: i32 = 368;
pub const TRAY_POPUP_HEIGHT_VOICE: i32 = 434;

#[cfg(desktop)]
static LAST_SHOWN_MS: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraySnapshot {
    pub in_voice: bool,
    pub is_muted: bool,
    pub is_deafened: bool,
    pub status: String,
    pub channel_name: Option<String>,
}

impl Default for TraySnapshot {
    fn default() -> Self {
        Self {
            in_voice: false,
            is_muted: false,
            is_deafened: false,
            status: "online".to_string(),
            channel_name: None,
        }
    }
}

pub struct TrayPopupState(pub Mutex<TraySnapshot>);

impl Default for TrayPopupState {
    fn default() -> Self {
        Self(Mutex::new(TraySnapshot::default()))
    }
}

#[derive(Debug, Clone, Copy)]
pub struct TrayPopupBounds {
    pub click_x: i32,
    pub click_y: i32,
    pub popup_w: i32,
    pub popup_h: i32,
    pub mon_x: i32,
    pub mon_y: i32,
    pub mon_w: i32,
    pub mon_h: i32,
}

/// Computes a clamped logical `(x, y)` origin for the tray popup near the click point,
/// placing it above a bottom taskbar and flipping downward if near the top edge.
pub fn compute_tray_popup_position(b: TrayPopupBounds) -> (i32, i32) {
    let margin = 10;
    let max_x = (b.mon_x + b.mon_w - b.popup_w - margin).max(b.mon_x + margin);
    let max_y = (b.mon_y + b.mon_h - b.popup_h - margin).max(b.mon_y + margin);

    let desired_x = b.click_x - b.popup_w + 24;
    let clamped_x = desired_x.clamp(b.mon_x + margin, max_x);

    let above_y = b.click_y - b.popup_h - 10;
    let desired_y = if above_y >= b.mon_y + margin {
        above_y
    } else {
        b.click_y + 12
    };
    let clamped_y = desired_y.clamp(b.mon_y + margin, max_y);

    (clamped_x, clamped_y)
}

#[cfg(desktop)]
fn now_epoch_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(desktop)]
pub fn ensure_tray_menu_window(app: &tauri::AppHandle) -> Result<tauri::WebviewWindow, String> {
    if let Some(win) = app.get_webview_window("tray-menu") {
        return Ok(win);
    }

    let win = WebviewWindowBuilder::new(app, "tray-menu", WebviewUrl::App("tray-menu.html".into()))
        .title("Çakma Menü")
        .inner_size(TRAY_POPUP_WIDTH as f64, TRAY_POPUP_HEIGHT_BASE as f64)
        .transparent(true)
        .background_color(tauri::window::Color(0, 0, 0, 0))
        .shadow(false)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;

    let win_handle = win.clone();
    win.on_window_event(move |event| match event {
        WindowEvent::Focused(false) => {
            let elapsed = now_epoch_ms().saturating_sub(LAST_SHOWN_MS.load(Ordering::Relaxed));
            if elapsed > 140 {
                let _ = win_handle.hide();
            }
        }
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = win_handle.hide();
        }
        _ => {}
    });

    Ok(win)
}

#[cfg(desktop)]
pub fn hide_tray_menu(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("tray-menu") {
        let _ = win.hide();
    }
}

#[cfg(desktop)]
pub fn sync_tray_popup_snapshot(app: &tauri::AppHandle, snapshot: TraySnapshot) {
    if let Some(state) = app.try_state::<TrayPopupState>()
        && let Ok(mut guard) = state.0.lock()
    {
        *guard = snapshot.clone();
    }
    if let Some(win) = app.get_webview_window("tray-menu") {
        let _ = win.emit("tray-state-updated", snapshot);
    }
}

#[cfg(desktop)]
pub fn show_tray_menu_at(app: &tauri::AppHandle, click_pos: tauri::PhysicalPosition<f64>) {
    let Ok(win) = ensure_tray_menu_window(app) else {
        return;
    };

    let snapshot = app
        .try_state::<TrayPopupState>()
        .and_then(|s| s.0.lock().ok().map(|g| g.clone()))
        .unwrap_or_default();

    let popup_h = if snapshot.in_voice {
        TRAY_POPUP_HEIGHT_VOICE
    } else {
        TRAY_POPUP_HEIGHT_BASE
    };

    let monitor = app
        .available_monitors()
        .ok()
        .and_then(|list| {
            let cx = click_pos.x.round() as i32;
            let cy = click_pos.y.round() as i32;
            list.into_iter().find(|m| {
                let p = m.position();
                let s = m.size();
                cx >= p.x && cx < p.x + s.width as i32 && cy >= p.y && cy < p.y + s.height as i32
            })
        })
        .or_else(|| app.primary_monitor().ok().flatten());

    let (click_lx, click_ly, mon_x, mon_y, mon_w, mon_h) = if let Some(mon) = monitor {
        let scale = mon.scale_factor().max(0.5);
        let p = mon.position();
        let s = mon.size();
        (
            (click_pos.x / scale).round() as i32,
            (click_pos.y / scale).round() as i32,
            (p.x as f64 / scale).round() as i32,
            (p.y as f64 / scale).round() as i32,
            (s.width as f64 / scale).round() as i32,
            (s.height as f64 / scale).round() as i32,
        )
    } else {
        (
            click_pos.x.round() as i32,
            click_pos.y.round() as i32,
            0,
            0,
            1920,
            1080,
        )
    };

    let (target_x, target_y) = compute_tray_popup_position(TrayPopupBounds {
        click_x: click_lx,
        click_y: click_ly,
        popup_w: TRAY_POPUP_WIDTH,
        popup_h,
        mon_x,
        mon_y,
        mon_w,
        mon_h,
    });

    let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize::new(
        TRAY_POPUP_WIDTH as f64,
        popup_h as f64,
    )));
    let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
        target_x as f64,
        target_y as f64,
    )));
    let _ = win.emit("tray-state-updated", snapshot);
    LAST_SHOWN_MS.store(now_epoch_ms(), Ordering::Relaxed);
    let _ = win.show();
    let _ = win.set_focus();
}

#[tauri::command]
pub fn get_tray_popup_state(app: tauri::AppHandle) -> TraySnapshot {
    #[cfg(desktop)]
    {
        app.try_state::<TrayPopupState>()
            .and_then(|s| s.0.lock().ok().map(|g| g.clone()))
            .unwrap_or_default()
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        TraySnapshot::default()
    }
}

#[tauri::command]
pub fn hide_tray_menu_command(app: tauri::AppHandle) {
    #[cfg(desktop)]
    hide_tray_menu(&app);
    #[cfg(not(desktop))]
    let _ = app;
}

#[tauri::command]
pub fn tray_menu_action(app: tauri::AppHandle, action: String) {
    #[cfg(desktop)]
    {
        hide_tray_menu(&app);
        match action.as_str() {
            "show" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "toggle_mute" => {
                let _ = app.emit("tray-toggle-mute", ());
            }
            "toggle_deafen" => {
                let _ = app.emit("tray-toggle-deafen", ());
            }
            "leave_voice" => {
                let _ = app.emit("tray-leave-voice", ());
            }
            "toggle_overlay" => {
                let _ = app.emit("tray-toggle-overlay", ());
            }
            "open_settings" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                let _ = app.emit("tray-open-settings", ());
            }
            "status_online" => {
                let _ = app.emit("tray-set-status", "online");
            }
            "status_idle" => {
                let _ = app.emit("tray-set-status", "idle");
            }
            "status_dnd" => {
                let _ = app.emit("tray-set-status", "dnd");
            }
            "status_offline" => {
                let _ = app.emit("tray-set-status", "offline");
            }
            "quit" => {
                crate::remote_assist::close_remote_assist_windows(&app);
                app.exit(0);
            }
            _ => {}
        }
    }
    #[cfg(not(desktop))]
    let _ = (app, action);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_popup_above_bottom_right_windows_taskbar_and_clamps() {
        let (x, y) = compute_tray_popup_position(TrayPopupBounds {
            click_x: 1850,
            click_y: 1055,
            popup_w: 292,
            popup_h: 368,
            mon_x: 0,
            mon_y: 0,
            mon_w: 1920,
            mon_h: 1080,
        });
        assert!(
            x >= 10 && x + 292 <= 1910,
            "x={x} should stay within screen"
        );
        assert_eq!(y, 1055 - 368 - 10);
    }

    #[test]
    fn flips_below_when_click_is_near_top_edge() {
        let (x, y) = compute_tray_popup_position(TrayPopupBounds {
            click_x: 200,
            click_y: 18,
            popup_w: 292,
            popup_h: 368,
            mon_x: 0,
            mon_y: 0,
            mon_w: 1920,
            mon_h: 1080,
        });
        assert_eq!(x, 10);
        assert_eq!(y, 30);
    }

    #[test]
    fn clamps_cleanly_on_secondary_monitor_offset() {
        let (x, y) = compute_tray_popup_position(TrayPopupBounds {
            click_x: -10,
            click_y: 1070,
            popup_w: 292,
            popup_h: 434,
            mon_x: -1920,
            mon_y: 0,
            mon_w: 1920,
            mon_h: 1080,
        });
        assert_eq!(x, -1920 + 1920 - 292 - 10);
        assert_eq!(y, 1070 - 434 - 10);
    }
}
