use super::CapturableWindowInfo;

pub(crate) fn format_tray_tooltip(
    in_voice: bool,
    is_muted: bool,
    is_deafened: bool,
    status: &str,
    channel_name: Option<&str>,
) -> String {
    if in_voice {
        let ch = channel_name
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Ses Odası");
        let audio_state = if is_deafened {
            "Sağırlaştırıldı"
        } else if is_muted {
            "Mikrofon Kapalı"
        } else {
            "Ses Aktif"
        };
        return format!("Çakma — #{} ({})", ch, audio_state);
    }

    let status_label = match status.trim().to_ascii_lowercase().as_str() {
        "idle" => "Boşta",
        "dnd" => "Rahatsız Etme",
        "offline" => "Çevrimdışı",
        _ => "Çevrimiçi",
    };
    format!("Çakma ({})", status_label)
}

pub(crate) fn render_tray_badge_rgba(
    base_rgba: &[u8],
    width: u32,
    height: u32,
    dot_rgba: [u8; 4],
) -> Vec<u8> {
    let expected_len = (width as usize)
        .saturating_mul(height as usize)
        .saturating_mul(4);
    let mut out = base_rgba.to_vec();
    if out.len() < expected_len || width < 8 || height < 8 {
        return out;
    }

    let w = width as f32;
    let h = height as f32;
    let r = (w.min(h) * 0.24).max(3.0);
    let cx = w - r - 1.0;
    let cy = h - r - 1.0;

    for y in 0..height {
        for x in 0..width {
            let dx = x as f32 - cx;
            let dy = y as f32 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            if dist <= r + 1.1 {
                let idx = ((y * width + x) * 4) as usize;
                if dist >= r - 0.8 {
                    // Crisp dark outline ring around the status badge
                    out[idx] = 15;
                    out[idx + 1] = 18;
                    out[idx + 2] = 28;
                    out[idx + 3] = 255;
                } else {
                    out[idx] = dot_rgba[0];
                    out[idx + 1] = dot_rgba[1];
                    out[idx + 2] = dot_rgba[2];
                    out[idx + 3] = dot_rgba[3];
                }
            }
        }
    }

    out
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub(crate) fn render_taskbar_voice_overlay_rgba(dot_rgba: [u8; 4]) -> Vec<u8> {
    let size: usize = 16;
    let mut rgba = vec![0u8; size * size * 4];
    let cx = 7.5_f32;
    let cy = 7.5_f32;
    for y in 0..size {
        for x in 0..size {
            let dx = x as f32 - cx;
            let dy = y as f32 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            let idx = (y * size + x) * 4;
            if dist <= 7.2 {
                if dist >= 5.6 {
                    // Crisp dark halo border so badge stands out on light/dark taskbars
                    rgba[idx] = 15;
                    rgba[idx + 1] = 18;
                    rgba[idx + 2] = 28;
                    rgba[idx + 3] = 255;
                } else {
                    rgba[idx] = dot_rgba[0];
                    rgba[idx + 1] = dot_rgba[1];
                    rgba[idx + 2] = dot_rgba[2];
                    rgba[idx + 3] = dot_rgba[3];
                }
            }
        }
    }
    rgba
}

pub(crate) fn is_capturable_window_title(title: &str) -> bool {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "program manager"
            | "settings"
            | "microsoft text input application"
            | "windows input experience"
            | "task switching"
            | "start"
            | "search"
    ) || trimmed.eq_ignore_ascii_case("çakma")
        || trimmed.eq_ignore_ascii_case("cakma")
        || trimmed.to_lowercase() == "çakma"
    {
        return false;
    }
    true
}

#[cfg(target_os = "windows")]
pub(super) mod win_windows {
    pub type WndEnumProc = unsafe extern "system" fn(isize, isize) -> i32;
    pub const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;

    #[link(name = "user32")]
    unsafe extern "system" {
        pub fn EnumWindows(lp_enum_func: WndEnumProc, l_param: isize) -> i32;
        pub fn IsWindowVisible(h_wnd: isize) -> i32;
        pub fn IsIconic(h_wnd: isize) -> i32;
        pub fn GetWindowTextLengthW(h_wnd: isize) -> i32;
        pub fn GetWindowTextW(h_wnd: isize, lp_string: *mut u16, n_max_count: i32) -> i32;
        pub fn GetWindowThreadProcessId(h_wnd: isize, lpdw_process_id: *mut u32) -> u32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        pub fn OpenProcess(
            dw_desired_access: u32,
            b_inherit_handle: i32,
            dw_process_id: u32,
        ) -> isize;
        pub fn QueryFullProcessImageNameW(
            h_process: isize,
            dw_flags: u32,
            lp_exe_name: *mut u16,
            lpdw_size: *mut u32,
        ) -> i32;
        pub fn CloseHandle(h_object: isize) -> i32;
    }
}

#[cfg(target_os = "windows")]
unsafe fn resolve_window_process_info(hwnd: isize) -> (u32, String) {
    unsafe {
        let mut pid: u32 = 0;
        win_windows::GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return (0, String::new());
        }
        let handle =
            win_windows::OpenProcess(win_windows::PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle == 0 {
            return (pid, String::new());
        }
        let mut buf = [0u16; 260];
        let mut len = buf.len() as u32;
        let ok = win_windows::QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        win_windows::CloseHandle(handle);
        if ok == 0 || len == 0 {
            return (pid, String::new());
        }
        let full_path = String::from_utf16_lossy(&buf[..len as usize]);
        let exe_name = full_path
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or("")
            .trim()
            .to_string();
        (pid, exe_name)
    }
}

#[cfg(target_os = "windows")]
pub(super) unsafe extern "system" fn enum_capturable_windows_proc(
    hwnd: isize,
    l_param: isize,
) -> i32 {
    unsafe {
        if win_windows::IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let len = win_windows::GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return 1;
        }
        let list = &mut *(l_param as *mut Vec<CapturableWindowInfo>);
        if list.len() >= 24 {
            return 0;
        }
        let buf_len = (len as usize).min(255) + 1;
        let mut buf = vec![0u16; buf_len];
        let copied = win_windows::GetWindowTextW(hwnd, buf.as_mut_ptr(), buf_len as i32);
        if copied > 0 {
            let title = String::from_utf16_lossy(&buf[..copied as usize])
                .trim()
                .to_string();
            if is_capturable_window_title(&title) {
                let is_minimized = win_windows::IsIconic(hwnd) != 0;
                let (pid, process_name) = resolve_window_process_info(hwnd);
                list.push(CapturableWindowInfo {
                    hwnd,
                    title,
                    is_minimized,
                    pid,
                    process_name,
                });
            }
        }
    }
    1
}
