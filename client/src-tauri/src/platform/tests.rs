use super::{
    clamp_ptt_release_delay_ms, current_platform_capabilities,
    format_linux_autostart_desktop_entry, format_tray_tooltip, get_audio_capture_capabilities,
    is_capturable_window_title, map_ptt_key_to_vk, render_taskbar_voice_overlay_rgba,
    render_tray_badge_rgba,
};

#[test]
fn reports_consistent_platform_capabilities() {
    let caps = current_platform_capabilities();
    assert!(!caps.os.is_empty());
    assert!(!caps.arch.is_empty());
    assert_eq!(caps.global_ptt, cfg!(target_os = "windows"));
    assert_eq!(caps.global_shortcuts, cfg!(desktop));
    assert_eq!(caps.remote_assist_input, cfg!(target_os = "windows"));
    assert_eq!(
        caps.autostart,
        cfg!(target_os = "windows") || cfg!(target_os = "linux")
    );
    assert_eq!(
        caps.game_detection,
        cfg!(target_os = "windows") || cfg!(target_os = "macos")
    );
}

#[test]
fn maps_mouse_buttons_and_clamps_ptt_release_delay() {
    assert_eq!(map_ptt_key_to_vk("Mouse4"), Some(0x05));
    assert_eq!(map_ptt_key_to_vk("XButton1"), Some(0x05));
    assert_eq!(map_ptt_key_to_vk("mouse5"), Some(0x06));
    assert_eq!(map_ptt_key_to_vk("XButton2"), Some(0x06));
    assert_eq!(map_ptt_key_to_vk("MouseMiddle"), Some(0x04));

    assert_eq!(clamp_ptt_release_delay_ms(None), 0);
    assert_eq!(clamp_ptt_release_delay_ms(Some(250)), 250);
    assert_eq!(clamp_ptt_release_delay_ms(Some(9000)), 1500);
}

#[test]
fn formats_linux_autostart_desktop_entry() {
    let entry = format_linux_autostart_desktop_entry("/usr/bin/cakma");
    assert!(entry.contains("[Desktop Entry]"));
    assert!(entry.contains("Type=Application"));
    assert!(entry.contains("Exec=\"/usr/bin/cakma\""));
    assert!(entry.contains("X-GNOME-Autostart-enabled=true"));
}

#[test]
fn formats_tray_tooltip_states() {
    assert_eq!(
        format_tray_tooltip(true, false, false, "online", Some("Lobi")),
        "Çakma — #Lobi (Ses Aktif)"
    );
    assert_eq!(
        format_tray_tooltip(true, true, false, "online", Some("Lobi")),
        "Çakma — #Lobi (Mikrofon Kapalı)"
    );
    assert_eq!(
        format_tray_tooltip(true, true, true, "online", None),
        "Çakma — #Ses Odası (Sağırlaştırıldı)"
    );
    assert_eq!(
        format_tray_tooltip(false, false, false, "dnd", None),
        "Çakma (Rahatsız Etme)"
    );
}

#[test]
fn renders_tray_badge_dot_in_corner() {
    let base = vec![0u8; 32 * 32 * 4];
    let dot = [16, 185, 129, 255];
    let out = render_tray_badge_rgba(&base, 32, 32, dot);
    assert_eq!(out.len(), base.len());
    // Corner badge center area (~x=23, y=23) should receive the emerald dot pixels
    let mut found_dot = false;
    for chunk in out.as_chunks::<4>().0 {
        if *chunk == dot {
            found_dot = true;
            break;
        }
    }
    assert!(found_dot);
}

#[test]
fn renders_taskbar_voice_overlay_icon_with_badge() {
    let dot = [239, 68, 68, 255];
    let rgba = render_taskbar_voice_overlay_rgba(dot);
    assert_eq!(rgba.len(), 16 * 16 * 4);
    assert!(rgba.as_chunks::<4>().0.contains(&dot));
}

#[test]
fn filters_capturable_window_titles() {
    assert!(!is_capturable_window_title(""));
    assert!(!is_capturable_window_title("   "));
    assert!(!is_capturable_window_title("Program Manager"));
    assert!(!is_capturable_window_title("Settings"));
    assert!(!is_capturable_window_title("Çakma"));
    assert!(is_capturable_window_title("Visual Studio Code"));
    assert!(is_capturable_window_title("VALORANT"));
}

#[test]
fn reports_audio_capture_capabilities() {
    let caps = get_audio_capture_capabilities();
    assert!(!caps.os_platform.is_empty());
    assert!(!caps.backend.is_empty());
    #[cfg(target_os = "windows")]
    assert!(caps.process_loopback_supported);
}
