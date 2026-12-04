mod overlay;
mod platform;
mod remote_assist;
mod screen_capture;
mod tray_menu;
mod wgc_capture;
mod window_state;

#[cfg(desktop)]
use std::sync::atomic::Ordering;
#[cfg(desktop)]
use tauri::{
    Emitter, Manager, WindowEvent,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

#[cfg(all(any(target_os = "macos", target_os = "linux"), not(debug_assertions)))]
fn pick_localhost_port() -> u16 {
    if let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:17420") {
        return listener.local_addr().map(|a| a.port()).unwrap_or(17420);
    }
    if let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:0") {
        return listener.local_addr().map(|a| a.port()).unwrap_or(17420);
    }
    17420
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if let Some(url) = window_state::extract_deep_link_from_args(std::env::args())
        && let Ok(mut g) = window_state::pending_deep_link_store().lock()
    {
        *g = Some(url);
    }

    #[cfg(all(any(target_os = "macos", target_os = "linux"), not(debug_assertions)))]
    let localhost_port = pick_localhost_port();

    let mut builder = tauri::Builder::default();

    #[cfg(all(any(target_os = "macos", target_os = "linux"), not(debug_assertions)))]
    {
        builder = builder.plugin(tauri_plugin_localhost::Builder::new(localhost_port).build());
    }

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                if let Some(url) = window_state::extract_deep_link_from_args(argv) {
                    if let Ok(mut g) = window_state::pending_deep_link_store().lock() {
                        *g = Some(url.clone());
                    }
                    let _ = app.emit("deep-link-url", url);
                }
            }))
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_global_shortcut::Builder::new().build());
    }

    builder =
        builder
            .plugin(tauri_plugin_process::init())
            .invoke_handler(tauri::generate_handler![
                platform::detect_running_game,
                platform::detect_running_game_with_rules,
                platform::list_running_processes,
                platform::request_window_attention,
                platform::get_autostart,
                platform::set_autostart,
                platform::focus_main_window,
                platform::set_taskbar_badge,
                platform::set_global_ptt,
                platform::get_platform_capabilities,
                platform::update_tray_state,
                platform::list_capturable_windows,
                platform::get_audio_capture_capabilities,
                screen_capture::list_desktop_capture_sources,
                screen_capture::capture_desktop_source_still,
                screen_capture::start_native_capture,
                screen_capture::update_native_capture,
                screen_capture::poll_native_capture_frame,
                screen_capture::poll_native_capture_audio,
                screen_capture::stop_native_capture,
                overlay::toggle_overlay_window,
                overlay::set_overlay_window,
                overlay::get_overlay_window_state,
                overlay::position_overlay_window,
                overlay::set_overlay_ignore_cursor,
                overlay::resize_overlay_window,
                overlay::set_overlay_interactive_mode,
                remote_assist::simulate_remote_input,
                remote_assist::get_display_monitors,
                remote_assist::set_remote_assist_killswitch,
                remote_assist::set_remote_assist_safe_mode,
                remote_assist::get_remote_assist_safe_mode,
                remote_assist::set_remote_assist_host_hud,
                remote_assist::push_remote_assist_overlay_event,
                window_state::get_close_to_tray,
                window_state::set_close_to_tray,
                window_state::take_pending_deep_link,
                tray_menu::get_tray_popup_state,
                tray_menu::tray_menu_action,
                tray_menu::hide_tray_menu_command
            ]);

    builder = builder.setup(move |app| {
        if cfg!(debug_assertions) {
            app.handle().plugin(
                tauri_plugin_log::Builder::default()
                    .level(log::LevelFilter::Info)
                    .build(),
            )?;
        }

        #[cfg(target_os = "windows")]
        window_state::register_cakma_protocol_windows();

        #[cfg(desktop)]
        {
            let saved_state = window_state::load_window_state(app.handle());
            window_state::CLOSE_TO_TRAY.store(saved_state.close_to_tray, Ordering::Relaxed);
            if let Some(win) = app.get_webview_window("main") {
                let w = saved_state.width.clamp(940, 7680);
                let h = saved_state.height.clamp(500, 4320);
                let _ = win.set_size(tauri::Size::Physical(tauri::PhysicalSize::new(w, h)));
                if let (Some(x), Some(y)) = (saved_state.x, saved_state.y)
                    && (-3200..=6400).contains(&x)
                    && (-1600..=3600).contains(&y)
                {
                    let _ = win.set_position(tauri::Position::Physical(
                        tauri::PhysicalPosition::new(x, y),
                    ));
                }
                if saved_state.maximized {
                    let _ = win.maximize();
                }
            }
        }

        #[cfg(desktop)]
        {
            app.manage(tray_menu::TrayPopupState::default());
            let _ = tray_menu::ensure_tray_menu_window(app.handle());

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .tooltip("Çakma")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button,
                        button_state: MouseButtonState::Up,
                        position,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        match button {
                            MouseButton::Left => {
                                tray_menu::hide_tray_menu(app);
                                if let Some(win) = app.get_webview_window("main") {
                                    let _ = win.unminimize();
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                }
                            }
                            MouseButton::Right => {
                                tray_menu::show_tray_menu_at(app, position);
                            }
                            _ => {}
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(app)?;
        }

        #[cfg(all(any(target_os = "macos", target_os = "linux"), not(debug_assertions)))]
        if let Some(win) = app.get_webview_window("main")
            && let Ok(url) = format!("http://localhost:{localhost_port}").parse::<tauri::Url>()
        {
            let _ = win.navigate(url);
        }

        Ok(())
    });

    #[cfg(desktop)]
    {
        builder = builder.on_window_event(|window, event| {
            if window.label() == "main" {
                match event {
                    WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                        if let Some(win) = window.app_handle().get_webview_window("main")
                            && !win.is_minimized().unwrap_or(false)
                        {
                            let now_ms = std::time::SystemTime::now()
                                .duration_since(std::time::UNIX_EPOCH)
                                .map(|d| d.as_millis() as u64)
                                .unwrap_or(0);
                            let prev_ms = window_state::LAST_WIN_SAVE_MS.load(Ordering::Relaxed);
                            if now_ms.saturating_sub(prev_ms) >= 350 {
                                window_state::LAST_WIN_SAVE_MS.store(now_ms, Ordering::Relaxed);
                                window_state::capture_and_persist_window_state(&win);
                            }
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        if let Some(win) = window.app_handle().get_webview_window("main") {
                            window_state::capture_and_persist_window_state(&win);
                        }
                        if window_state::CLOSE_TO_TRAY.load(Ordering::Relaxed) {
                            api.prevent_close();
                            let _ = window.hide();
                        } else {
                            window.app_handle().exit(0);
                        }
                    }
                    _ => {}
                }
            }
        });
    }

    builder
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
