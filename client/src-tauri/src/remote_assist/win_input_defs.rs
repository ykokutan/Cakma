use super::DisplayMonitorInfo;

pub(crate) mod win_input {
    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct Rect {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct MonitorInfoExW {
        pub cb_size: u32,
        pub rc_monitor: Rect,
        pub rc_work: Rect,
        pub dw_flags: u32,
        pub sz_device: [u16; 32],
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct MouseInput {
        pub dx: i32,
        pub dy: i32,
        pub mouse_data: i32,
        pub dw_flags: u32,
        pub time: u32,
        pub dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct KeybdInput {
        pub w_vk: u16,
        pub w_scan: u16,
        pub dw_flags: u32,
        pub time: u32,
        pub dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct HardwareInput {
        pub u_msg: u32,
        pub w_param_l: u16,
        pub w_param_h: u16,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub union InputUnion {
        pub mi: MouseInput,
        pub ki: KeybdInput,
        pub hi: HardwareInput,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    pub struct Input {
        pub r#type: u32,
        pub union_val: InputUnion,
    }

    pub type MonitorEnumProc = unsafe extern "system" fn(isize, isize, *const Rect, isize) -> i32;

    #[link(name = "user32")]
    unsafe extern "system" {
        pub fn GetSystemMetrics(nIndex: i32) -> i32;
        pub fn SetCursorPos(x: i32, y: i32) -> i32;
        pub fn SendInput(cInputs: u32, pInputs: *const Input, cbSize: i32) -> u32;
        pub fn EnumDisplayMonitors(
            hdc: isize,
            lprc_clip: *const Rect,
            lpfn_enum: MonitorEnumProc,
            dw_data: isize,
        ) -> i32;
        pub fn GetMonitorInfoW(hmonitor: isize, lpmi: *mut MonitorInfoExW) -> i32;
        pub fn VkKeyScanW(ch: u16) -> i16;
        pub fn GetAsyncKeyState(vKey: i32) -> i16;
    }

    pub const INPUT_MOUSE: u32 = 0;
    pub const INPUT_KEYBOARD: u32 = 1;
    pub const SM_CXSCREEN: i32 = 0;
    pub const SM_CYSCREEN: i32 = 1;
    pub const SM_XVIRTUALSCREEN: i32 = 76;
    pub const SM_YVIRTUALSCREEN: i32 = 77;
    pub const SM_CXVIRTUALSCREEN: i32 = 78;
    pub const SM_CYVIRTUALSCREEN: i32 = 79;
    pub const MOUSEEVENTF_MOVE: u32 = 0x0001;
    pub const MOUSEEVENTF_LEFTDOWN: u32 = 0x0002;
    pub const MOUSEEVENTF_LEFTUP: u32 = 0x0004;
    pub const MOUSEEVENTF_RIGHTDOWN: u32 = 0x0008;
    pub const MOUSEEVENTF_RIGHTUP: u32 = 0x0010;
    pub const MOUSEEVENTF_MIDDLEDOWN: u32 = 0x0020;
    pub const MOUSEEVENTF_MIDDLEUP: u32 = 0x0040;
    pub const MOUSEEVENTF_WHEEL: u32 = 0x0800;
    pub const MOUSEEVENTF_HWHEEL: u32 = 0x01000;
    pub const MOUSEEVENTF_VIRTUALDESK: u32 = 0x4000;
    pub const MOUSEEVENTF_ABSOLUTE: u32 = 0x8000;
    pub const KEYEVENTF_EXTENDEDKEY: u32 = 0x0001;
    pub const KEYEVENTF_KEYUP: u32 = 0x0002;
    pub const KEYEVENTF_UNICODE: u32 = 0x0004;
    pub const MONITORINFOF_PRIMARY: u32 = 1;
}

#[cfg(target_os = "windows")]
pub(super) unsafe extern "system" fn enum_monitors_proc(
    hmonitor: isize,
    _hdc: isize,
    _rect: *const win_input::Rect,
    dw_data: isize,
) -> i32 {
    unsafe {
        let list = &mut *(dw_data as *mut Vec<DisplayMonitorInfo>);
        let mut info = win_input::MonitorInfoExW {
            cb_size: std::mem::size_of::<win_input::MonitorInfoExW>() as u32,
            rc_monitor: win_input::Rect {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            rc_work: win_input::Rect {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            dw_flags: 0,
            sz_device: [0; 32],
        };
        if win_input::GetMonitorInfoW(hmonitor, &mut info as *mut win_input::MonitorInfoExW) != 0 {
            let is_primary = (info.dw_flags & win_input::MONITORINFOF_PRIMARY) != 0;
            let idx = list.len();
            let raw_len = info
                .sz_device
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(info.sz_device.len());
            let dev_name = String::from_utf16_lossy(&info.sz_device[..raw_len]);
            let width = (info.rc_monitor.right - info.rc_monitor.left).max(1);
            let height = (info.rc_monitor.bottom - info.rc_monitor.top).max(1);
            let label = if is_primary {
                format!("Monitör {} (Ana) {}x{}", idx + 1, width, height)
            } else if !dev_name.is_empty() {
                format!(
                    "Monitör {} ({}) {}x{}",
                    idx + 1,
                    dev_name.trim_start_matches("\\\\.\\"),
                    width,
                    height
                )
            } else {
                format!("Monitör {} {}x{}", idx + 1, width, height)
            };
            list.push(DisplayMonitorInfo {
                index: idx,
                name: label,
                x: info.rc_monitor.left,
                y: info.rc_monitor.top,
                width,
                height,
                is_primary,
            });
        }
    }
    1
}
