use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};

#[derive(serde::Serialize, Clone, Debug)]
pub struct DesktopMonitorSource {
    pub index: usize,
    pub name: String,
    pub width: i32,
    pub height: i32,
    pub is_primary: bool,
    pub thumbnail_data_url: Option<String>,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct DesktopWindowSource {
    pub hwnd: isize,
    pub title: String,
    pub is_minimized: bool,
    pub pid: u32,
    pub process_name: String,
    pub width: i32,
    pub height: i32,
    pub thumbnail_data_url: Option<String>,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct DesktopCaptureCatalog {
    pub supported: bool,
    pub monitors: Vec<DesktopMonitorSource>,
    pub windows: Vec<DesktopWindowSource>,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct NativeCaptureStartResult {
    pub session_id: String,
    pub width: u32,
    pub height: u32,
    pub audio_active: bool,
    pub audio_mode: String,
    pub capture_backend: String,
}

pub(crate) fn resolve_capture_audio_mode(
    want_audio: bool,
    source_type: &str,
    app_audio_only: bool,
    target_pid: u32,
    audio_active: bool,
) -> String {
    if !want_audio || !audio_active {
        return "none".to_string();
    }
    if source_type == "window" && app_audio_only && target_pid > 0 {
        return "process-loopback".to_string();
    }
    "system-loopback".to_string()
}

pub(crate) fn compute_adaptive_jpeg_quality(encode_ms: u128, target_fps: u32) -> u32 {
    let budget_ms = (1000u128 / (target_fps.clamp(5, 60) as u128)).max(16);
    if encode_ms * 10 > budget_ms * 9 {
        62
    } else if encode_ms * 10 > budget_ms * 6 {
        72
    } else {
        82
    }
}

#[derive(serde::Deserialize, Clone, Debug)]
pub struct CaptureSourceTarget {
    pub source_type: String,
    pub monitor_index: Option<usize>,
    pub hwnd: Option<isize>,
    pub pid: Option<u32>,
}

pub(crate) fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    if bytes.is_empty() {
        return String::new();
    }
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    let mut i = 0;
    while i < bytes.len() {
        let b0 = bytes[i] as u32;
        let b1 = if i + 1 < bytes.len() { bytes[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < bytes.len() { bytes[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if i + 1 < bytes.len() {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < bytes.len() {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

pub(crate) fn compute_scaled_capture_dims(
    src_w: u32,
    src_h: u32,
    max_w: Option<u32>,
    max_h: Option<u32>,
) -> (u32, u32) {
    let sw = src_w.max(2);
    let sh = src_h.max(2);
    let scale_w = max_w
        .filter(|&w| w > 0 && w < sw)
        .map(|w| w as f64 / sw as f64)
        .unwrap_or(1.0);
    let scale_h = max_h
        .filter(|&h| h > 0 && h < sh)
        .map(|h| h as f64 / sh as f64)
        .unwrap_or(1.0);
    let scale = scale_w.min(scale_h).clamp(0.01, 1.0);

    let mut out_w = ((sw as f64 * scale).round() as u32).clamp(2, sw);
    let mut out_h = ((sh as f64 * scale).round() as u32).clamp(2, sh);
    if out_w % 2 != 0 {
        out_w = (out_w - 1).max(2);
    }
    if out_h % 2 != 0 {
        out_h = (out_h - 1).max(2);
    }
    (out_w, out_h)
}

pub(crate) fn pack_video_frame_packet(
    seq: u32,
    width: u16,
    height: u16,
    jpeg_bytes: &[u8],
) -> Vec<u8> {
    let mut packet = Vec::with_capacity(8 + jpeg_bytes.len());
    packet.extend_from_slice(&seq.to_le_bytes());
    packet.extend_from_slice(&width.to_le_bytes());
    packet.extend_from_slice(&height.to_le_bytes());
    packet.extend_from_slice(jpeg_bytes);
    packet
}

pub(crate) fn pack_raw_rgba_frame_packet(
    seq: u32,
    width: u16,
    height: u16,
    rgba_bytes: &[u8],
) -> Vec<u8> {
    let mut packet = Vec::with_capacity(12 + rgba_bytes.len());
    packet.extend_from_slice(b"RAW1");
    packet.extend_from_slice(&seq.to_le_bytes());
    packet.extend_from_slice(&width.to_le_bytes());
    packet.extend_from_slice(&height.to_le_bytes());
    packet.extend_from_slice(rgba_bytes);
    packet
}

pub(crate) fn convert_bgra_to_rgba_scaled(
    src_w: u32,
    src_h: u32,
    bgra: &[u8],
    max_w: Option<u32>,
    max_h: Option<u32>,
) -> Result<(u16, u16, Vec<u8>), String> {
    let expected = (src_w as usize) * (src_h as usize) * 4;
    if bgra.len() < expected || src_w < 2 || src_h < 2 {
        return Err("Geçersiz BGRA kare boyutu".to_string());
    }
    let (dst_w, dst_h) = compute_scaled_capture_dims(src_w, src_h, max_w, max_h);
    let mut rgba = vec![0u8; (dst_w as usize) * (dst_h as usize) * 4];
    if dst_w == src_w && dst_h == src_h {
        for (dst, src) in rgba.chunks_exact_mut(4).zip(bgra[..expected].chunks_exact(4)) {
            dst[0] = src[2];
            dst[1] = src[1];
            dst[2] = src[0];
            dst[3] = 255;
        }
    } else {
        for y in 0..dst_h {
            let sy = ((y as u64 * src_h as u64) / dst_h as u64) as usize;
            let src_row_off = sy * (src_w as usize) * 4;
            let dst_row_off = (y as usize) * (dst_w as usize) * 4;
            for x in 0..dst_w {
                let sx = ((x as u64 * src_w as u64) / dst_w as u64) as usize;
                let s_idx = src_row_off + sx * 4;
                let d_idx = dst_row_off + (x as usize) * 4;
                rgba[d_idx] = bgra[s_idx + 2];
                rgba[d_idx + 1] = bgra[s_idx + 1];
                rgba[d_idx + 2] = bgra[s_idx];
                rgba[d_idx + 3] = 255;
            }
        }
    }
    Ok((dst_w as u16, dst_h as u16, rgba))
}

struct LatestFrameState {
    seq: u32,
    width: u16,
    height: u16,
    jpeg: Vec<u8>,
    is_raw: bool,
    ended: bool,
}

struct CaptureSession {
    stop_flag: Arc<AtomicBool>,
    fps: Arc<AtomicU32>,
    max_width: Arc<AtomicU32>,
    max_height: Arc<AtomicU32>,
    frame_signal: Arc<(Mutex<LatestFrameState>, Condvar)>,
    audio_samples: Arc<Mutex<Vec<u8>>>,
}

static SESSION_COUNTER: AtomicU64 = AtomicU64::new(1);

fn capture_sessions() -> &'static Mutex<HashMap<String, Arc<CaptureSession>>> {
    static SESSIONS: OnceLock<Mutex<HashMap<String, Arc<CaptureSession>>>> = OnceLock::new();
    SESSIONS.get_or_init(|| Mutex::new(HashMap::new()))
}

#[cfg(target_os = "windows")]
pub(crate) mod win_cap {
    use super::{compute_scaled_capture_dims, encode_base64};
    use std::ffi::c_void;
    use std::mem::{ManuallyDrop, size_of, zeroed};
    use std::sync::atomic::AtomicBool;
    use std::sync::{Arc, Condvar, Mutex, OnceLock};
    use windows::Win32::Foundation::{HGLOBAL, HWND};
    use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
    use windows::Win32::Media::Audio::{
        AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, AUDCLNT_STREAMFLAGS_LOOPBACK,
        AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, AUDIOCLIENT_ACTIVATION_PARAMS,
        AUDIOCLIENT_ACTIVATION_PARAMS_0, AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
        AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS, ActivateAudioInterfaceAsync,
        IActivateAudioInterfaceAsyncOperation, IActivateAudioInterfaceCompletionHandler,
        IActivateAudioInterfaceCompletionHandler_Impl, IAudioCaptureClient, IAudioClient,
        IMMDeviceEnumerator, MMDeviceEnumerator,
        PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE,
        PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE, WAVEFORMATEX, eConsole, eRender,
    };
    use windows::Win32::System::Com::StructuredStorage::{
        CreateStreamOnHGlobal, PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
    };
    use windows::Win32::System::Com::{
        BLOB, CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
        CoTaskMemAlloc, CoTaskMemFree, CoUninitialize, STREAM_SEEK_CUR, STREAM_SEEK_SET,
    };
    use windows::Win32::System::Variant::VT_BLOB;
    use windows_core::{GUID, Interface, Ref, Result as WinResult, implement, w};

    const SRCCOPY: u32 = 0x00CC0020;
    const CAPTUREBLT: u32 = 0x40000000;
    const HALFTONE: i32 = 4;
    const DIB_RGB_COLORS: u32 = 0;
    const BI_RGB: u32 = 0;
    const PW_RENDERFULLCONTENT: u32 = 2;
    const CURSOR_SHOWING: u32 = 1;
    const DI_NORMAL: u32 = 0x0003;
    const PIXEL_FORMAT_32BPP_RGB: i32 = 0x22009;
    const ENCODER_PARAM_VALUE_TYPE_LONG: u32 = 4;
    const WAVE_FORMAT_IEEE_FLOAT: u16 = 3;

    #[repr(C)]
    #[derive(Clone, Copy)]
    pub struct Rect {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct CursorInfo {
        cb_size: u32,
        flags: u32,
        h_cursor: isize,
        pt_screen_pos: Point,
    }

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [u32; 1],
    }

    #[repr(C)]
    struct GdiplusStartupInput {
        gdiplus_version: u32,
        debug_event_callback: usize,
        suppress_background_thread: i32,
        suppress_external_codecs: i32,
    }

    #[repr(C)]
    struct EncoderParameter {
        guid: GUID,
        number_of_values: u32,
        value_type: u32,
        value: *mut c_void,
    }

    #[repr(C)]
    struct EncoderParameters {
        count: u32,
        parameter: [EncoderParameter; 1],
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetDC(hwnd: isize) -> isize;
        fn GetWindowDC(hwnd: isize) -> isize;
        fn ReleaseDC(hwnd: isize, hdc: isize) -> i32;
        fn GetWindowRect(hwnd: isize, rect: *mut Rect) -> i32;
        fn IsWindow(hwnd: isize) -> i32;
        fn IsIconic(hwnd: isize) -> i32;
        fn IsHungAppWindow(hwnd: isize) -> i32;
        fn PrintWindow(hwnd: isize, hdc_blt: isize, n_flags: u32) -> i32;
        fn GetCursorInfo(pci: *mut CursorInfo) -> i32;
        fn DrawIconEx(
            hdc: isize,
            x_left: i32,
            y_top: i32,
            h_icon: isize,
            cx_width: i32,
            cy_width: i32,
            istep_if_ani_cur: u32,
            hbr_flicker_free_draw: isize,
            di_flags: u32,
        ) -> i32;
    }

    #[link(name = "gdi32")]
    unsafe extern "system" {
        fn CreateCompatibleDC(hdc: isize) -> isize;
        fn DeleteDC(hdc: isize) -> i32;
        fn CreateDIBSection(
            hdc: isize,
            lpbmi: *const BitmapInfo,
            usage: u32,
            ppv_bits: *mut *mut c_void,
            h_section: isize,
            offset: u32,
        ) -> isize;
        fn SelectObject(hdc: isize, h: isize) -> isize;
        fn DeleteObject(ho: isize) -> i32;
        fn BitBlt(
            hdc: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            hdc_src: isize,
            x1: i32,
            y1: i32,
            rop: u32,
        ) -> i32;
        fn StretchBlt(
            hdc_dest: isize,
            x_dest: i32,
            y_dest: i32,
            w_dest: i32,
            h_dest: i32,
            hdc_src: isize,
            x_src: i32,
            y_src: i32,
            w_src: i32,
            h_src: i32,
            rop: u32,
        ) -> i32;
        fn SetStretchBltMode(hdc: isize, mode: i32) -> i32;
        fn GdiFlush() -> i32;
    }

    #[link(name = "gdiplus")]
    unsafe extern "system" {
        fn GdiplusStartup(
            token: *mut usize,
            input: *const GdiplusStartupInput,
            output: *mut c_void,
        ) -> i32;
        fn GdipCreateBitmapFromScan0(
            width: i32,
            height: i32,
            stride: i32,
            format: i32,
            scan0: *mut u8,
            bitmap: *mut *mut c_void,
        ) -> i32;
        fn GdipDisposeImage(image: *mut c_void) -> i32;
        fn GdipSaveImageToStream(
            image: *mut c_void,
            stream: *mut c_void,
            clsid_encoder: *const GUID,
            encoder_params: *const EncoderParameters,
        ) -> i32;
    }

    const JPEG_ENCODER_CLSID: GUID = GUID::from_u128(0x557CF401_1A04_11D3_9A73_0000F81EF32E);
    const ENCODER_QUALITY_GUID: GUID = GUID::from_u128(0x1D5BE4B5_FA4A_452D_9CDD_5DB35105E7EB);

    fn ensure_gdiplus_init() -> bool {
        static TOKEN: OnceLock<usize> = OnceLock::new();
        let token = *TOKEN.get_or_init(|| unsafe {
            let mut t: usize = 0;
            let input = GdiplusStartupInput {
                gdiplus_version: 1,
                debug_event_callback: 0,
                suppress_background_thread: 0,
                suppress_external_codecs: 0,
            };
            if GdiplusStartup(&mut t, &input, std::ptr::null_mut()) == 0 {
                t
            } else {
                0
            }
        });
        token != 0
    }

    struct DibSurface {
        hdc: isize,
        hbmp: isize,
        prev_obj: isize,
        bits: *mut u8,
        width: u32,
        height: u32,
    }

    impl DibSurface {
        fn new(ref_dc: isize, width: u32, height: u32) -> Option<Self> {
            unsafe {
                let hdc = CreateCompatibleDC(ref_dc);
                if hdc == 0 {
                    return None;
                }
                let bmi = BitmapInfo {
                    bmi_header: BitmapInfoHeader {
                        bi_size: size_of::<BitmapInfoHeader>() as u32,
                        bi_width: width as i32,
                        bi_height: -(height as i32),
                        bi_planes: 1,
                        bi_bit_count: 32,
                        bi_compression: BI_RGB,
                        bi_size_image: 0,
                        bi_x_pels_per_meter: 0,
                        bi_y_pels_per_meter: 0,
                        bi_clr_used: 0,
                        bi_clr_important: 0,
                    },
                    bmi_colors: [0],
                };
                let mut bits_raw: *mut c_void = std::ptr::null_mut();
                let hbmp = CreateDIBSection(hdc, &bmi, DIB_RGB_COLORS, &mut bits_raw, 0, 0);
                if hbmp == 0 || bits_raw.is_null() {
                    if hbmp != 0 {
                        DeleteObject(hbmp);
                    }
                    DeleteDC(hdc);
                    return None;
                }
                let prev_obj = SelectObject(hdc, hbmp);
                Some(Self {
                    hdc,
                    hbmp,
                    prev_obj,
                    bits: bits_raw as *mut u8,
                    width,
                    height,
                })
            }
        }

        fn encode_jpeg(&self, quality: u32) -> Result<Vec<u8>, String> {
            if !ensure_gdiplus_init() {
                return Err("GDI+ başlatılamadı".to_string());
            }
            unsafe {
                GdiFlush();
                let mut gp_bitmap: *mut c_void = std::ptr::null_mut();
                let status = GdipCreateBitmapFromScan0(
                    self.width as i32,
                    self.height as i32,
                    (self.width * 4) as i32,
                    PIXEL_FORMAT_32BPP_RGB,
                    self.bits,
                    &mut gp_bitmap,
                );
                if status != 0 || gp_bitmap.is_null() {
                    return Err(format!("GdipCreateBitmapFromScan0 hatası: {}", status));
                }

                let stream = CreateStreamOnHGlobal(HGLOBAL::default(), true).map_err(|e| {
                    GdipDisposeImage(gp_bitmap);
                    format!("CreateStreamOnHGlobal hatası: {}", e)
                })?;

                let mut q = quality.clamp(25, 95);
                let params = EncoderParameters {
                    count: 1,
                    parameter: [EncoderParameter {
                        guid: ENCODER_QUALITY_GUID,
                        number_of_values: 1,
                        value_type: ENCODER_PARAM_VALUE_TYPE_LONG,
                        value: &mut q as *mut u32 as *mut c_void,
                    }],
                };

                let save_status = GdipSaveImageToStream(
                    gp_bitmap,
                    stream.as_raw(),
                    &JPEG_ENCODER_CLSID,
                    &params,
                );
                GdipDisposeImage(gp_bitmap);
                if save_status != 0 {
                    return Err(format!("JPEG kodlama hatası: {}", save_status));
                }

                let mut end_pos: u64 = 0;
                stream
                    .Seek(0, STREAM_SEEK_CUR, Some(&mut end_pos))
                    .map_err(|e| format!("Stream seek hatası: {}", e))?;
                if end_pos == 0 || end_pos > 16 * 1024 * 1024 {
                    return Err("Geçersiz JPEG boyutu".to_string());
                }
                stream
                    .Seek(0, STREAM_SEEK_SET, None)
                    .map_err(|e| format!("Stream rewind hatası: {}", e))?;

                let mut buf = vec![0u8; end_pos as usize];
                let mut read_bytes: u32 = 0;
                let hr = stream.Read(
                    buf.as_mut_ptr() as *mut c_void,
                    end_pos as u32,
                    Some(&mut read_bytes),
                );
                if hr.is_err() {
                    return Err("Stream okuma hatası".to_string());
                }
                buf.truncate(read_bytes as usize);
                Ok(buf)
            }
        }
    }

    impl Drop for DibSurface {
        fn drop(&mut self) {
            unsafe {
                if self.prev_obj != 0 {
                    SelectObject(self.hdc, self.prev_obj);
                }
                if self.hbmp != 0 {
                    DeleteObject(self.hbmp);
                }
                if self.hdc != 0 {
                    DeleteDC(self.hdc);
                }
            }
        }
    }

    pub fn is_window_cloaked(hwnd: isize) -> bool {
        unsafe {
            let mut cloaked: u32 = 0;
            let hr = DwmGetWindowAttribute(
                HWND(hwnd as *mut c_void),
                DWMWA_CLOAKED,
                &mut cloaked as *mut u32 as *mut c_void,
                size_of::<u32>() as u32,
            );
            hr.is_ok() && cloaked != 0
        }
    }

    pub fn get_window_dims(hwnd: isize) -> Option<Rect> {
        unsafe {
            if IsWindow(hwnd) == 0 {
                return None;
            }
            let mut rect: Rect = zeroed();
            if GetWindowRect(hwnd, &mut rect) == 0 {
                return None;
            }
            Some(rect)
        }
    }

    fn draw_cursor_into_surface(
        surface: &DibSurface,
        origin_x: i32,
        origin_y: i32,
        src_w: u32,
        src_h: u32,
    ) {
        unsafe {
            let mut ci = CursorInfo {
                cb_size: size_of::<CursorInfo>() as u32,
                flags: 0,
                h_cursor: 0,
                pt_screen_pos: Point { x: 0, y: 0 },
            };
            if GetCursorInfo(&mut ci) == 0 || (ci.flags & CURSOR_SHOWING) == 0 || ci.h_cursor == 0 {
                return;
            }
            let rel_x = ci.pt_screen_pos.x - origin_x;
            let rel_y = ci.pt_screen_pos.y - origin_y;
            if rel_x < -16 || rel_y < -16 || rel_x >= src_w as i32 + 16 || rel_y >= src_h as i32 + 16
            {
                return;
            }
            let scaled_x = ((rel_x as f64) * (surface.width as f64 / src_w.max(1) as f64)).round() as i32;
            let scaled_y = ((rel_y as f64) * (surface.height as f64 / src_h.max(1) as f64)).round() as i32;
            DrawIconEx(
                surface.hdc,
                scaled_x,
                scaled_y,
                ci.h_cursor,
                0,
                0,
                0,
                0,
                DI_NORMAL,
            );
        }
    }

    pub struct ReusableCaptureScratch {
        src_surface: Option<DibSurface>,
        dst_surface: Option<DibSurface>,
    }

    impl ReusableCaptureScratch {
        pub fn new() -> Self {
            Self {
                src_surface: None,
                dst_surface: None,
            }
        }

        fn ensure_dst(&mut self, ref_dc: isize, w: u32, h: u32) -> Option<&DibSurface> {
            let recreate = match &self.dst_surface {
                Some(s) => s.width != w || s.height != h,
                None => true,
            };
            if recreate {
                self.dst_surface = DibSurface::new(ref_dc, w, h);
            }
            self.dst_surface.as_ref()
        }

        fn ensure_src(&mut self, ref_dc: isize, w: u32, h: u32) -> Option<&DibSurface> {
            let recreate = match &self.src_surface {
                Some(s) => s.width != w || s.height != h,
                None => true,
            };
            if recreate {
                self.src_surface = DibSurface::new(ref_dc, w, h);
            }
            self.src_surface.as_ref()
        }

        pub fn capture_monitor(
            &mut self,
            x: i32,
            y: i32,
            src_w: u32,
            src_h: u32,
            max_w: Option<u32>,
            max_h: Option<u32>,
            quality: u32,
            draw_cursor: bool,
        ) -> Result<(u16, u16, Vec<u8>), String> {
            let (dst_w, dst_h) = compute_scaled_capture_dims(src_w, src_h, max_w, max_h);
            unsafe {
                let screen_dc = GetDC(0);
                if screen_dc == 0 {
                    return Err("Ekran DC alınamadı".to_string());
                }

                let same_dims = dst_w == src_w && dst_h == src_h;
                if self.ensure_src(screen_dc, src_w, src_h).is_none()
                    || (!same_dims && self.ensure_dst(screen_dc, dst_w, dst_h).is_none())
                {
                    ReleaseDC(0, screen_dc);
                    return Err("DIB yüzey oluşturulamadı".to_string());
                }

                let src_surf = self.src_surface.as_ref().unwrap();
                let mut ok = BitBlt(
                    src_surf.hdc,
                    0,
                    0,
                    src_w as i32,
                    src_h as i32,
                    screen_dc,
                    x,
                    y,
                    SRCCOPY | CAPTUREBLT,
                );
                if ok == 0 {
                    ok = BitBlt(
                        src_surf.hdc,
                        0,
                        0,
                        src_w as i32,
                        src_h as i32,
                        screen_dc,
                        x,
                        y,
                        SRCCOPY,
                    );
                }
                let last_err = if ok == 0 {
                    Some(std::io::Error::last_os_error())
                } else {
                    None
                };
                ReleaseDC(0, screen_dc);
                if ok == 0 {
                    return Err(format!(
                        "Ekran kopyalama başarısız ({})",
                        last_err.map(|e| e.to_string()).unwrap_or_default()
                    ));
                }

                if same_dims {
                    if draw_cursor {
                        draw_cursor_into_surface(src_surf, x, y, src_w, src_h);
                    }
                    let jpeg = src_surf.encode_jpeg(quality)?;
                    return Ok((dst_w as u16, dst_h as u16, jpeg));
                }

                let dst_surf = self.dst_surface.as_ref().unwrap();
                SetStretchBltMode(dst_surf.hdc, HALFTONE);
                let scaled_ok = StretchBlt(
                    dst_surf.hdc,
                    0,
                    0,
                    dst_w as i32,
                    dst_h as i32,
                    src_surf.hdc,
                    0,
                    0,
                    src_w as i32,
                    src_h as i32,
                    SRCCOPY,
                );
                if scaled_ok == 0 {
                    return Err("Ekran ölçekleme başarısız".to_string());
                }
                if draw_cursor {
                    draw_cursor_into_surface(dst_surf, x, y, src_w, src_h);
                }
                let jpeg = dst_surf.encode_jpeg(quality)?;
                Ok((dst_w as u16, dst_h as u16, jpeg))
            }
        }

        pub fn capture_window(
            &mut self,
            hwnd: isize,
            max_w: Option<u32>,
            max_h: Option<u32>,
            quality: u32,
            draw_cursor: bool,
        ) -> Result<(u16, u16, Vec<u8>), String> {
            unsafe {
                if IsWindow(hwnd) == 0 {
                    return Err("WINDOW_CLOSED".to_string());
                }
                if IsIconic(hwnd) != 0 {
                    return Err("WINDOW_MINIMIZED".to_string());
                }
                if IsHungAppWindow(hwnd) != 0 {
                    return Err("WINDOW_HUNG".to_string());
                }
                let mut rect: Rect = zeroed();
                if GetWindowRect(hwnd, &mut rect) == 0 {
                    return Err("WINDOW_RECT_FAILED".to_string());
                }
                let src_w = (rect.right - rect.left).max(0) as u32;
                let src_h = (rect.bottom - rect.top).max(0) as u32;
                if src_w < 16 || src_h < 16 {
                    return Err("WINDOW_TOO_SMALL".to_string());
                }

                let (dst_w, dst_h) = compute_scaled_capture_dims(src_w, src_h, max_w, max_h);
                let screen_dc = GetDC(0);
                if screen_dc == 0 {
                    return Err("Ekran DC alınamadı".to_string());
                }

                let same_dims = dst_w == src_w && dst_h == src_h;
                if self.ensure_src(screen_dc, src_w, src_h).is_none()
                    || (!same_dims && self.ensure_dst(screen_dc, dst_w, dst_h).is_none())
                {
                    ReleaseDC(0, screen_dc);
                    return Err("Pencere DIB yüzeyi oluşturulamadı".to_string());
                }
                ReleaseDC(0, screen_dc);

                let src_surf = self.src_surface.as_ref().unwrap();
                let mut rendered = PrintWindow(hwnd, src_surf.hdc, PW_RENDERFULLCONTENT) != 0;
                if !rendered {
                    let win_dc = GetWindowDC(hwnd);
                    if win_dc != 0 {
                        rendered = BitBlt(
                            src_surf.hdc,
                            0,
                            0,
                            src_w as i32,
                            src_h as i32,
                            win_dc,
                            0,
                            0,
                            SRCCOPY | CAPTUREBLT,
                        ) != 0;
                        ReleaseDC(hwnd, win_dc);
                    }
                }
                if !rendered {
                    return Err("Pencere içeriği okunamadı".to_string());
                }

                if same_dims {
                    if draw_cursor {
                        draw_cursor_into_surface(src_surf, rect.left, rect.top, src_w, src_h);
                    }
                    let jpeg = src_surf.encode_jpeg(quality)?;
                    return Ok((dst_w as u16, dst_h as u16, jpeg));
                }

                let dst_surf = self.dst_surface.as_ref().unwrap();
                SetStretchBltMode(dst_surf.hdc, HALFTONE);
                let ok = StretchBlt(
                    dst_surf.hdc,
                    0,
                    0,
                    dst_w as i32,
                    dst_h as i32,
                    src_surf.hdc,
                    0,
                    0,
                    src_w as i32,
                    src_h as i32,
                    SRCCOPY,
                );
                if ok == 0 {
                    return Err("Pencere ölçekleme başarısız".to_string());
                }
                if draw_cursor {
                    draw_cursor_into_surface(dst_surf, rect.left, rect.top, src_w, src_h);
                }
                let jpeg = dst_surf.encode_jpeg(quality)?;
                Ok((dst_w as u16, dst_h as u16, jpeg))
            }
        }

        pub fn encode_bgra_slice_to_jpeg(
            &mut self,
            src_w: u32,
            src_h: u32,
            bgra: &[u8],
            max_w: Option<u32>,
            max_h: Option<u32>,
            quality: u32,
        ) -> Result<(u16, u16, Vec<u8>), String> {
            let expected_len = (src_w as usize) * (src_h as usize) * 4;
            if bgra.len() < expected_len || src_w < 2 || src_h < 2 {
                return Err("Geçersiz BGRA kare boyutu".to_string());
            }
            let (dst_w, dst_h) = compute_scaled_capture_dims(src_w, src_h, max_w, max_h);
            unsafe {
                let same_dims = dst_w == src_w && dst_h == src_h;
                if self.ensure_src(0, src_w, src_h).is_none()
                    || (!same_dims && self.ensure_dst(0, dst_w, dst_h).is_none())
                {
                    return Err("BGRA DIB yüzeyi oluşturulamadı".to_string());
                }

                let src_surf = self.src_surface.as_ref().unwrap();
                std::ptr::copy_nonoverlapping(bgra.as_ptr(), src_surf.bits, expected_len);

                if same_dims {
                    let jpeg = src_surf.encode_jpeg(quality)?;
                    return Ok((dst_w as u16, dst_h as u16, jpeg));
                }

                let dst_surf = self.dst_surface.as_ref().unwrap();
                SetStretchBltMode(dst_surf.hdc, HALFTONE);
                let ok = StretchBlt(
                    dst_surf.hdc,
                    0,
                    0,
                    dst_w as i32,
                    dst_h as i32,
                    src_surf.hdc,
                    0,
                    0,
                    src_w as i32,
                    src_h as i32,
                    SRCCOPY,
                );
                if ok == 0 {
                    return Err("WGC ölçekleme başarısız".to_string());
                }
                let jpeg = dst_surf.encode_jpeg(quality)?;
                Ok((dst_w as u16, dst_h as u16, jpeg))
            }
        }
    }

    pub fn data_url_from_jpeg(jpeg: &[u8]) -> String {
        format!("data:image/jpeg;base64,{}", encode_base64(jpeg))
    }

    #[cfg(test)]
    pub(crate) fn smoke_test_gdiplus_jpeg() -> Result<Vec<u8>, String> {
        let surf = DibSurface::new(0, 64, 64)
            .ok_or_else(|| "DIB yüzey oluşturulamadı".to_string())?;
        surf.encode_jpeg(75)
    }

    #[implement(IActivateAudioInterfaceCompletionHandler)]
    struct ActivationHandler {
        signal: Arc<(Mutex<Option<WinResult<IAudioClient>>>, Condvar)>,
    }

    impl IActivateAudioInterfaceCompletionHandler_Impl for ActivationHandler_Impl {
        fn ActivateCompleted(
            &self,
            activateoperation: Ref<'_, IActivateAudioInterfaceAsyncOperation>,
        ) -> WinResult<()> {
            let outcome = match activateoperation.as_ref() {
                Some(op) => unsafe {
                    let mut hr = windows_core::HRESULT(0);
                    let mut unk = None;
                    let call_res = op.GetActivateResult(&mut hr, &mut unk);
                    match call_res {
                        Ok(()) if hr.is_ok() => match unk {
                            Some(obj) => obj.cast::<IAudioClient>(),
                            None => Err(windows_core::Error::from_hresult(hr)),
                        },
                        Ok(()) => Err(windows_core::Error::from_hresult(hr)),
                        Err(e) => Err(e),
                    }
                },
                None => Err(windows_core::Error::from_hresult(windows_core::HRESULT(-1))),
            };

            let (lock, cvar) = &*self.signal;
            if let Ok(mut guard) = lock.lock() {
                *guard = Some(outcome);
                cvar.notify_all();
            }
            Ok(())
        }
    }

    fn activate_process_loopback_client(target_pid: u32, include_only: bool) -> WinResult<IAudioClient> {
        let params = AUDIOCLIENT_ACTIVATION_PARAMS {
            ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
            Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
                ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                    TargetProcessId: target_pid,
                    ProcessLoopbackMode: if include_only {
                        PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE
                    } else {
                        PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE
                    },
                },
            },
        };

        let blob_ptr = unsafe { CoTaskMemAlloc(size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>()) };
        if blob_ptr.is_null() {
            return Err(windows_core::Error::from_hresult(windows_core::HRESULT(-1)));
        }
        unsafe {
            std::ptr::write(blob_ptr as *mut AUDIOCLIENT_ACTIVATION_PARAMS, params);
        }

        let propvar = ManuallyDrop::new(PROPVARIANT {
            Anonymous: PROPVARIANT_0 {
                Anonymous: ManuallyDrop::new(PROPVARIANT_0_0 {
                    vt: VT_BLOB,
                    wReserved1: 0,
                    wReserved2: 0,
                    wReserved3: 0,
                    Anonymous: PROPVARIANT_0_0_0 {
                        blob: BLOB {
                            cbSize: size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32,
                            pBlobData: blob_ptr as *mut u8,
                        },
                    },
                }),
            },
        });

        let signal = Arc::new((Mutex::new(None), Condvar::new()));
        let handler: IActivateAudioInterfaceCompletionHandler = ActivationHandler {
            signal: Arc::clone(&signal),
        }
        .into();

        let async_res = unsafe {
            ActivateAudioInterfaceAsync(
                w!("VAD\\Process_Loopback"),
                &IAudioClient::IID,
                Some(&*propvar),
                &handler,
            )
        };
        let _op = match async_res {
            Ok(op) => op,
            Err(err) => {
                unsafe { CoTaskMemFree(Some(blob_ptr as *const c_void)) };
                return Err(err);
            }
        };

        let (lock, cvar) = &*signal;
        let mut completed = false;
        let outcome = match lock.lock() {
            Ok(mut guard) => loop {
                if let Some(res) = guard.take() {
                    completed = true;
                    break res;
                }
                match cvar.wait_timeout(guard, std::time::Duration::from_millis(1500)) {
                    Ok((next_guard, timeout)) => {
                        guard = next_guard;
                        if timeout.timed_out() && guard.is_none() {
                            break Err(windows_core::Error::from_hresult(windows_core::HRESULT(-1)));
                        }
                    }
                    Err(_) => {
                        break Err(windows_core::Error::from_hresult(windows_core::HRESULT(-1)));
                    }
                }
            },
            Err(_) => Err(windows_core::Error::from_hresult(windows_core::HRESULT(-1))),
        };

        if completed {
            unsafe { CoTaskMemFree(Some(blob_ptr as *const c_void)) };
        }
        outcome
    }

    fn activate_default_loopback_client() -> WinResult<IAudioClient> {
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole)?;
            device.Activate::<IAudioClient>(CLSCTX_ALL, None)
        }
    }

    pub fn spawn_wasapi_loopback_thread(
        source_type: String,
        target_pid: u32,
        app_audio_only: bool,
        stop_flag: Arc<AtomicBool>,
        audio_samples: Arc<Mutex<Vec<u8>>>,
    ) -> bool {
        let ready = Arc::new((Mutex::new(None::<bool>), Condvar::new()));
        let ready_clone = Arc::clone(&ready);

        std::thread::spawn(move || unsafe {
            let com_hr = CoInitializeEx(None, COINIT_MULTITHREADED);
            let initialized_com = com_hr.is_ok();

            let client_res = if source_type == "window" && app_audio_only && target_pid > 0 {
                activate_process_loopback_client(target_pid, true)
                    .or_else(|_| activate_default_loopback_client())
            } else {
                activate_process_loopback_client(std::process::id(), false)
                    .or_else(|_| activate_default_loopback_client())
            };

            let client = match client_res {
                Ok(c) => c,
                Err(_) => {
                    let (lk, cv) = &*ready_clone;
                    if let Ok(mut g) = lk.lock() {
                        *g = Some(false);
                        cv.notify_all();
                    }
                    if initialized_com {
                        CoUninitialize();
                    }
                    return;
                }
            };

            let fmt = WAVEFORMATEX {
                wFormatTag: WAVE_FORMAT_IEEE_FLOAT,
                nChannels: 2,
                nSamplesPerSec: 48_000,
                nAvgBytesPerSec: 384_000,
                nBlockAlign: 8,
                wBitsPerSample: 32,
                cbSize: 0,
            };

            let stream_flags = AUDCLNT_STREAMFLAGS_LOOPBACK
                | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM
                | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;

            if client
                .Initialize(AUDCLNT_SHAREMODE_SHARED, stream_flags, 400_000, 0, &fmt, None)
                .is_err()
            {
                let (lk, cv) = &*ready_clone;
                if let Ok(mut g) = lk.lock() {
                    *g = Some(false);
                    cv.notify_all();
                }
                if initialized_com {
                    CoUninitialize();
                }
                return;
            }

            let capture_client: IAudioCaptureClient = match client.GetService() {
                Ok(cc) => cc,
                Err(_) => {
                    let (lk, cv) = &*ready_clone;
                    if let Ok(mut g) = lk.lock() {
                        *g = Some(false);
                        cv.notify_all();
                    }
                    if initialized_com {
                        CoUninitialize();
                    }
                    return;
                }
            };

            if client.Start().is_err() {
                let (lk, cv) = &*ready_clone;
                if let Ok(mut g) = lk.lock() {
                    *g = Some(false);
                    cv.notify_all();
                }
                if initialized_com {
                    CoUninitialize();
                }
                return;
            }

            {
                let (lk, cv) = &*ready_clone;
                if let Ok(mut g) = lk.lock() {
                    *g = Some(true);
                    cv.notify_all();
                }
            }

            while !stop_flag.load(std::sync::atomic::Ordering::Relaxed) {
                while let Ok(pkt_frames) = capture_client.GetNextPacketSize() {
                    if pkt_frames == 0 {
                        break;
                    }
                    let mut data_ptr: *mut u8 = std::ptr::null_mut();
                    let mut num_frames: u32 = 0;
                    let mut flags: u32 = 0;
                    if capture_client
                        .GetBuffer(&mut data_ptr, &mut num_frames, &mut flags, None, None)
                        .is_err()
                    {
                        break;
                    }

                    let byte_count = (num_frames as usize) * 8;
                    if byte_count > 0
                        && let Ok(mut buf) = audio_samples.lock()
                    {
                        if (flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32)) != 0 || data_ptr.is_null() {
                            let new_len = buf.len() + byte_count;
                            buf.resize(new_len, 0u8);
                        } else {
                            let slice = std::slice::from_raw_parts(data_ptr as *const u8, byte_count);
                            buf.extend_from_slice(slice);
                        }
                        if buf.len() > 384_000 {
                            let excess = buf.len() - 384_000;
                            buf.drain(..excess);
                        }
                    }

                    let _ = capture_client.ReleaseBuffer(num_frames);
                }
                std::thread::sleep(std::time::Duration::from_millis(10));
            }

            let _ = client.Stop();
            if initialized_com {
                CoUninitialize();
            }
        });

        let (lk, cv) = &*ready;
        if let Ok(mut guard) = lk.lock() {
            while guard.is_none() {
                if let Ok((next_g, to)) = cv.wait_timeout(guard, std::time::Duration::from_millis(1500))
                {
                    guard = next_g;
                    if to.timed_out() && guard.is_none() {
                        return false;
                    }
                } else {
                    return false;
                }
            }
            guard.unwrap_or(false)
        } else {
            false
        }
    }
}

#[tauri::command]
pub async fn list_desktop_capture_sources() -> DesktopCaptureCatalog {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(|| {
            let monitors_raw = crate::remote_assist::get_display_monitors();
            let windows_raw = crate::platform::list_capturable_windows();
            let mut scratch = win_cap::ReusableCaptureScratch::new();

            let monitors = monitors_raw
                .into_iter()
                .map(|m| {
                    let thumb = scratch
                        .capture_monitor(
                            m.x,
                            m.y,
                            m.width.max(2) as u32,
                            m.height.max(2) as u32,
                            Some(320),
                            Some(180),
                            68,
                            false,
                        )
                        .ok()
                        .map(|(_, _, jpg)| win_cap::data_url_from_jpeg(&jpg));

                    DesktopMonitorSource {
                        index: m.index,
                        name: m.name,
                        width: m.width,
                        height: m.height,
                        is_primary: m.is_primary,
                        thumbnail_data_url: thumb,
                    }
                })
                .collect();

            let windows = windows_raw
                .into_iter()
                .filter_map(|w| {
                    if win_cap::is_window_cloaked(w.hwnd) {
                        return None;
                    }
                    let rect = win_cap::get_window_dims(w.hwnd)?;
                    let width = (rect.right - rect.left).max(0);
                    let height = (rect.bottom - rect.top).max(0);
                    if !w.is_minimized && (width < 48 || height < 48) {
                        return None;
                    }
                    let thumb = if w.is_minimized {
                        None
                    } else {
                        scratch
                            .capture_window(w.hwnd, Some(320), Some(180), 68, false)
                            .ok()
                            .map(|(_, _, jpg)| win_cap::data_url_from_jpeg(&jpg))
                    };
                    Some(DesktopWindowSource {
                        hwnd: w.hwnd,
                        title: w.title,
                        is_minimized: w.is_minimized,
                        pid: w.pid,
                        process_name: w.process_name,
                        width,
                        height,
                        thumbnail_data_url: thumb,
                    })
                })
                .collect();

            DesktopCaptureCatalog {
                supported: true,
                monitors,
                windows,
            }
        })
        .await
        .unwrap_or(DesktopCaptureCatalog {
            supported: true,
            monitors: Vec::new(),
            windows: Vec::new(),
        })
    }

    #[cfg(not(target_os = "windows"))]
    {
        DesktopCaptureCatalog {
            supported: false,
            monitors: Vec::new(),
            windows: Vec::new(),
        }
    }
}

#[tauri::command]
pub async fn capture_desktop_source_still(target: CaptureSourceTarget) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || {
            let mut scratch = win_cap::ReusableCaptureScratch::new();
            let (_, _, jpg) = if target.source_type == "window" {
                let hwnd = target.hwnd.ok_or_else(|| "Pencere seçilmedi".to_string())?;
                scratch.capture_window(hwnd, Some(1920), Some(1080), 90, true)?
            } else {
                let monitors = crate::remote_assist::get_display_monitors();
                let idx = target.monitor_index.unwrap_or(0);
                let mon = monitors
                    .iter()
                    .find(|m| m.index == idx)
                    .or_else(|| monitors.first())
                    .ok_or_else(|| "Ekran bulunamadı".to_string())?;
                scratch.capture_monitor(
                    mon.x,
                    mon.y,
                    mon.width.max(2) as u32,
                    mon.height.max(2) as u32,
                    Some(1920),
                    Some(1080),
                    90,
                    true,
                )?
            };
            Ok(win_cap::data_url_from_jpeg(&jpg))
        })
        .await
        .map_err(|e| format!("Ekran yakalama görevi hatası: {}", e))?
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = target;
        Err("Yerel masaüstü yakalama yalnızca Windows üzerinde desteklenir.".to_string())
    }
}

#[tauri::command]
pub async fn start_native_capture(
    target: CaptureSourceTarget,
    max_width: Option<u32>,
    max_height: Option<u32>,
    fps: Option<u32>,
    audio_enabled: Option<bool>,
    app_audio_only: Option<bool>,
    prefer_raw_frames: Option<bool>,
) -> Result<NativeCaptureStartResult, String> {
    #[cfg(target_os = "windows")]
    {
        let source_type = target.source_type.clone();
        let monitor_index = target.monitor_index.unwrap_or(0);
        let hwnd = target.hwnd;
        let initial_pid = target.pid.unwrap_or(0);
        let init_fps = fps.unwrap_or(30).clamp(5, 60);
        let init_max_w = max_width.unwrap_or(0);
        let init_max_h = max_height.unwrap_or(0);
        let want_audio = audio_enabled.unwrap_or(false);
        let only_app_audio = app_audio_only.unwrap_or(true);
        let want_raw = prefer_raw_frames.unwrap_or(false);

        let (mon_x, mon_y, mon_w, mon_h, resolved_w, resolved_h) = if source_type == "window" {
            let h = hwnd.ok_or_else(|| "Pencere ID eksik".to_string())?;
            let rect = win_cap::get_window_dims(h).ok_or_else(|| "Seçili pencere artık açık değil.".to_string())?;
            let rw = (rect.right - rect.left).max(2) as u32;
            let rh = (rect.bottom - rect.top).max(2) as u32;
            let (sw, sh) = compute_scaled_capture_dims(
                rw,
                rh,
                (init_max_w > 0).then_some(init_max_w),
                (init_max_h > 0).then_some(init_max_h),
            );
            (0, 0, rw, rh, sw, sh)
        } else {
            let monitors = crate::remote_assist::get_display_monitors();
            let mon = monitors
                .iter()
                .find(|m| m.index == monitor_index)
                .or_else(|| monitors.first())
                .ok_or_else(|| "Monitör bulunamadı.".to_string())?;
            let mw = mon.width.max(2) as u32;
            let mh = mon.height.max(2) as u32;
            let (sw, sh) = compute_scaled_capture_dims(
                mw,
                mh,
                (init_max_w > 0).then_some(init_max_w),
                (init_max_h > 0).then_some(init_max_h),
            );
            (mon.x, mon.y, mw, mh, sw, sh)
        };

        let seq_num = SESSION_COUNTER.fetch_add(1, Ordering::Relaxed);
        let session_id = format!("cap-{}", seq_num);

        let stop_flag = Arc::new(AtomicBool::new(false));
        let fps_atomic = Arc::new(AtomicU32::new(init_fps));
        let max_w_atomic = Arc::new(AtomicU32::new(init_max_w));
        let max_h_atomic = Arc::new(AtomicU32::new(init_max_h));
        let frame_signal = Arc::new((
            Mutex::new(LatestFrameState {
                seq: 0,
                width: resolved_w as u16,
                height: resolved_h as u16,
                jpeg: Vec::new(),
                is_raw: false,
                ended: false,
            }),
            Condvar::new(),
        ));
        let audio_samples = Arc::new(Mutex::new(Vec::<u8>::new()));

        let audio_active = if want_audio {
            win_cap::spawn_wasapi_loopback_thread(
                source_type.clone(),
                initial_pid,
                only_app_audio,
                Arc::clone(&stop_flag),
                Arc::clone(&audio_samples),
            )
        } else {
            false
        };

        let session = Arc::new(CaptureSession {
            stop_flag: Arc::clone(&stop_flag),
            fps: Arc::clone(&fps_atomic),
            max_width: Arc::clone(&max_w_atomic),
            max_height: Arc::clone(&max_h_atomic),
            frame_signal: Arc::clone(&frame_signal),
            audio_samples,
        });

        if let Ok(mut map) = capture_sessions().lock() {
            map.insert(session_id.clone(), Arc::clone(&session));
        }

        let (backend_tx, backend_rx) = std::sync::mpsc::sync_channel::<String>(1);
        let thread_source_type = source_type.clone();
        let thread_stop = Arc::clone(&stop_flag);
        let thread_fps = Arc::clone(&fps_atomic);
        let thread_max_w = Arc::clone(&max_w_atomic);
        let thread_max_h = Arc::clone(&max_h_atomic);
        let thread_signal = Arc::clone(&frame_signal);

        std::thread::spawn(move || {
            let mut scratch = win_cap::ReusableCaptureScratch::new();
            let mut seq: u32 = 0;

            let mut wgc_opt = if thread_source_type == "window" {
                hwnd.and_then(|h| crate::wgc_capture::WgcCapturer::for_window(h).ok())
            } else {
                crate::wgc_capture::WgcCapturer::for_monitor(mon_x, mon_y).ok()
            };

            let initial_backend = if wgc_opt.is_some() {
                "wgc-d3d11".to_string()
            } else {
                "gdi-dwm".to_string()
            };
            let _ = backend_tx.send(initial_backend);

            let mut wgc_warmup_empty: u32 = 0;
            let mut wgc_consecutive_err: u32 = 0;
            let mut adaptive_quality: u32 = 82;

            while !thread_stop.load(Ordering::Relaxed) {
                let tick_start = std::time::Instant::now();
                let target_fps = thread_fps.load(Ordering::Relaxed).clamp(5, 60);
                let mw = thread_max_w.load(Ordering::Relaxed);
                let mh = thread_max_h.load(Ordering::Relaxed);
                let opt_w = (mw > 0).then_some(mw);
                let opt_h = (mh > 0).then_some(mh);

                let mut frame_res: Option<Result<(u16, u16, Vec<u8>, bool), String>> = None;

                if let Some(ref mut wgc) = wgc_opt {
                    match wgc.capture_next_bgra() {
                        Ok(Some((bw, bh, bgra))) => {
                            wgc_warmup_empty = 0;
                            wgc_consecutive_err = 0;
                            if want_raw {
                                frame_res = Some(
                                    convert_bgra_to_rgba_scaled(bw, bh, &bgra, opt_w, opt_h)
                                        .map(|(w, h, buf)| (w, h, buf, true)),
                                );
                            } else {
                                frame_res = Some(
                                    scratch
                                        .encode_bgra_slice_to_jpeg(
                                            bw,
                                            bh,
                                            &bgra,
                                            opt_w,
                                            opt_h,
                                            adaptive_quality,
                                        )
                                        .map(|(w, h, jpg)| (w, h, jpg, false)),
                                );
                            }
                        }
                        Ok(None) => {
                            if seq == 0 {
                                wgc_warmup_empty += 1;
                                if wgc_warmup_empty > 15 {
                                    wgc_opt = None;
                                }
                            }
                        }
                        Err(_) => {
                            wgc_consecutive_err += 1;
                            if wgc_consecutive_err > 20 {
                                wgc_opt = None;
                            }
                        }
                    }
                }

                if wgc_opt.is_none() && frame_res.is_none() {
                    let gdi_res = if thread_source_type == "window" {
                        match hwnd {
                            Some(h) => scratch.capture_window(h, opt_w, opt_h, adaptive_quality, true),
                            None => Err("WINDOW_CLOSED".to_string()),
                        }
                    } else {
                        scratch.capture_monitor(
                            mon_x,
                            mon_y,
                            mon_w,
                            mon_h,
                            opt_w,
                            opt_h,
                            adaptive_quality,
                            true,
                        )
                    };
                    frame_res = Some(gdi_res.map(|(w, h, jpg)| (w, h, jpg, false)));
                }

                if let Some(res) = frame_res {
                    match res {
                        Ok((w, h, jpg, is_raw_frame)) => {
                            seq = seq.wrapping_add(1);
                            let (lk, cv) = &*thread_signal;
                            if let Ok(mut st) = lk.lock() {
                                st.seq = seq;
                                st.width = w;
                                st.height = h;
                                st.jpeg = jpg;
                                st.is_raw = is_raw_frame;
                                cv.notify_all();
                            }
                            if !is_raw_frame {
                                adaptive_quality = compute_adaptive_jpeg_quality(
                                    tick_start.elapsed().as_millis(),
                                    target_fps,
                                );
                            }
                        }
                        Err(ref code) if code == "WINDOW_CLOSED" => {
                            let (lk, cv) = &*thread_signal;
                            if let Ok(mut st) = lk.lock() {
                                st.ended = true;
                                cv.notify_all();
                            }
                            thread_stop.store(true, Ordering::Relaxed);
                            break;
                        }
                        Err(_) => {
                            // Minimized or transient failure: hold last frame without closing stream
                        }
                    }
                }

                let frame_budget = std::time::Duration::from_micros(1_000_000 / target_fps as u64);
                let elapsed = tick_start.elapsed();
                if elapsed < frame_budget {
                    std::thread::sleep(frame_budget - elapsed);
                }
            }

            let (lk, cv) = &*thread_signal;
            if let Ok(mut st) = lk.lock() {
                st.ended = true;
                cv.notify_all();
            }
        });

        let capture_backend = backend_rx
            .recv_timeout(std::time::Duration::from_millis(800))
            .unwrap_or_else(|_| "gdi-dwm".to_string());

        let audio_mode = resolve_capture_audio_mode(
            want_audio,
            &source_type,
            only_app_audio,
            initial_pid,
            audio_active,
        );

        Ok(NativeCaptureStartResult {
            session_id,
            width: resolved_w,
            height: resolved_h,
            audio_active,
            audio_mode,
            capture_backend,
        })
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (
            target,
            max_width,
            max_height,
            fps,
            audio_enabled,
            app_audio_only,
            prefer_raw_frames,
        );
        Err("Yerel ekran yakalama yalnızca Windows'ta desteklenir.".to_string())
    }
}

#[tauri::command]
pub fn update_native_capture(
    session_id: String,
    max_width: Option<u32>,
    max_height: Option<u32>,
    fps: Option<u32>,
) -> bool {
    let session = capture_sessions()
        .lock()
        .ok()
        .and_then(|map| map.get(&session_id).cloned());

    if let Some(s) = session {
        if let Some(f) = fps {
            s.fps.store(f.clamp(5, 60), Ordering::Relaxed);
        }
        if let Some(w) = max_width {
            s.max_width.store(w, Ordering::Relaxed);
        }
        if let Some(h) = max_height {
            s.max_height.store(h, Ordering::Relaxed);
        }
        true
    } else {
        false
    }
}

#[tauri::command]
pub async fn poll_native_capture_frame(
    session_id: String,
    last_seq: u32,
) -> Result<tauri::ipc::Response, String> {
    let session = capture_sessions()
        .lock()
        .ok()
        .and_then(|map| map.get(&session_id).cloned())
        .ok_or_else(|| "CAPTURE_ENDED".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let (lk, cv) = &*session.frame_signal;
        let mut guard = lk.lock().map_err(|_| "CAPTURE_ENDED".to_string())?;

        if !guard.ended && guard.seq == last_seq {
            let (next_guard, _to) = cv
                .wait_timeout(guard, std::time::Duration::from_millis(35))
                .map_err(|_| "CAPTURE_ENDED".to_string())?;
            guard = next_guard;
        }

        if guard.ended && guard.seq == last_seq {
            return Err("CAPTURE_ENDED".to_string());
        }
        if guard.seq == last_seq || guard.jpeg.is_empty() {
            return Ok(tauri::ipc::Response::new(Vec::new()));
        }

        let packet = if guard.is_raw {
            pack_raw_rgba_frame_packet(guard.seq, guard.width, guard.height, &guard.jpeg)
        } else {
            pack_video_frame_packet(guard.seq, guard.width, guard.height, &guard.jpeg)
        };
        Ok(tauri::ipc::Response::new(packet))
    })
    .await
    .map_err(|e| format!("Frame poll hatası: {}", e))?
}

#[tauri::command]
pub fn poll_native_capture_audio(session_id: String) -> tauri::ipc::Response {
    let session = capture_sessions()
        .lock()
        .ok()
        .and_then(|map| map.get(&session_id).cloned());

    let Some(s) = session else {
        return tauri::ipc::Response::new(Vec::new());
    };

    let Ok(mut samples) = s.audio_samples.lock() else {
        return tauri::ipc::Response::new(Vec::new());
    };
    if samples.is_empty() {
        return tauri::ipc::Response::new(Vec::new());
    }

    let bytes = std::mem::take(&mut *samples);
    tauri::ipc::Response::new(bytes)
}

#[tauri::command]
pub fn stop_native_capture(session_id: String) {
    let removed = capture_sessions()
        .lock()
        .ok()
        .and_then(|mut map| map.remove(&session_id));

    if let Some(s) = removed {
        s.stop_flag.store(true, Ordering::Relaxed);
        let (lk, cv) = &*s.frame_signal;
        if let Ok(mut st) = lk.lock() {
            st.ended = true;
            cv.notify_all();
        }
    }
}

#[cfg(test)]
mod screen_capture_tests {
    use super::{compute_scaled_capture_dims, encode_base64, pack_video_frame_packet};

    #[test]
    fn computes_aspect_preserving_even_capture_dimensions() {
        assert_eq!(
            compute_scaled_capture_dims(2560, 1440, Some(1920), Some(1080)),
            (1920, 1080)
        );
        // Never upscales smaller source windows
        assert_eq!(
            compute_scaled_capture_dims(801, 601, Some(1920), Some(1080)),
            (800, 600)
        );
        // Thumbnail scaling keeps aspect ratio with even bounds
        assert_eq!(
            compute_scaled_capture_dims(1920, 1080, Some(320), Some(180)),
            (320, 180)
        );
    }

    #[test]
    fn encodes_standard_base64_accurately() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"foobar"), "Zm9vYmFy");
    }

    #[test]
    fn packs_video_frame_packet_header_and_payload() {
        let pkt = pack_video_frame_packet(42, 1280, 720, &[0xFF, 0xD8, 0xFF, 0xE0]);
        assert_eq!(pkt.len(), 12);
        assert_eq!(u32::from_le_bytes([pkt[0], pkt[1], pkt[2], pkt[3]]), 42);
        assert_eq!(u16::from_le_bytes([pkt[4], pkt[5]]), 1280);
        assert_eq!(u16::from_le_bytes([pkt[6], pkt[7]]), 720);
        assert_eq!(&pkt[8..], &[0xFF, 0xD8, 0xFF, 0xE0]);
    }

    #[test]
    fn computes_adaptive_jpeg_quality_for_frame_budget() {
        use super::compute_adaptive_jpeg_quality;
        assert_eq!(compute_adaptive_jpeg_quality(5, 60), 82);
        assert_eq!(compute_adaptive_jpeg_quality(12, 60), 72);
        assert_eq!(compute_adaptive_jpeg_quality(20, 60), 62);
        assert_eq!(compute_adaptive_jpeg_quality(15, 30), 82);
        assert_eq!(compute_adaptive_jpeg_quality(25, 30), 72);
    }

    #[test]
    fn converts_bgra_to_rgba_and_packs_raw1_frame_packet() {
        use super::{convert_bgra_to_rgba_scaled, pack_raw_rgba_frame_packet};
        // 2x2 BGRA buffer: B=10, G=20, R=30, A=0 -> RGBA: R=30, G=20, B=10, A=255
        let bgra = [
            10, 20, 30, 0,
            40, 50, 60, 0,
            70, 80, 90, 0,
            100, 110, 120, 0,
        ];
        let (w, h, rgba) = convert_bgra_to_rgba_scaled(2, 2, &bgra, None, None).unwrap();
        assert_eq!((w, h), (2, 2));
        assert_eq!(&rgba[0..4], &[30, 20, 10, 255]);
        assert_eq!(&rgba[4..8], &[60, 50, 40, 255]);

        let pkt = pack_raw_rgba_frame_packet(9, w, h, &rgba);
        assert_eq!(&pkt[0..4], b"RAW1");
        assert_eq!(u32::from_le_bytes([pkt[4], pkt[5], pkt[6], pkt[7]]), 9);
        assert_eq!(u16::from_le_bytes([pkt[8], pkt[9]]), 2);
        assert_eq!(u16::from_le_bytes([pkt[10], pkt[11]]), 2);
        assert_eq!(pkt.len(), 12 + rgba.len());
    }

    #[test]
    fn resolves_wasapi_capture_audio_mode() {
        assert_eq!(
            super::resolve_capture_audio_mode(false, "window", true, 4242, true),
            "none"
        );
        assert_eq!(
            super::resolve_capture_audio_mode(true, "window", true, 4242, false),
            "none"
        );
        assert_eq!(
            super::resolve_capture_audio_mode(true, "window", true, 4242, true),
            "process-loopback"
        );
        assert_eq!(
            super::resolve_capture_audio_mode(true, "monitor", false, 0, true),
            "system-loopback"
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn live_windows_capture_and_wasapi_smoke_test() {
        use super::win_cap::{
            ReusableCaptureScratch, smoke_test_gdiplus_jpeg, spawn_wasapi_loopback_thread,
        };
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::sync::{Arc, Mutex};

        // 1. Exercise WASAPI Process Loopback (monitor exclude-self + window include-pid)
        // Ensures CoTaskMemAlloc/ManuallyDrop PROPVARIANT never triggers STATUS_HEAP_CORRUPTION (0xC0000374)
        for (source_type, pid, app_only) in [
            ("monitor".to_string(), 0u32, false),
            ("window".to_string(), std::process::id(), true),
        ] {
            let stop_flag = Arc::new(AtomicBool::new(false));
            let audio_buf = Arc::new(Mutex::new(Vec::<u8>::new()));
            let _active = spawn_wasapi_loopback_thread(
                source_type,
                pid,
                app_only,
                Arc::clone(&stop_flag),
                Arc::clone(&audio_buf),
            );
            std::thread::sleep(std::time::Duration::from_millis(80));
            stop_flag.store(true, Ordering::Relaxed);
            std::thread::sleep(std::time::Duration::from_millis(50));
        }

        // 2. Verify GDI+ DIB -> COM IStream -> JPEG encoder works unconditionally (even headless)
        let synthetic_jpeg =
            smoke_test_gdiplus_jpeg().expect("GDI+ JPEG encoding should succeed");
        assert!(synthetic_jpeg.len() > 100);
        assert_eq!(&synthetic_jpeg[..2], &[0xFF, 0xD8]);

        // 3. Verify monitor BitBlt when running inside an interactive desktop session
        let monitors = crate::remote_assist::get_display_monitors();
        if let Some(mon) = monitors.first() {
            let mut scratch = ReusableCaptureScratch::new();
            match scratch.capture_monitor(
                mon.x,
                mon.y,
                mon.width.max(2) as u32,
                mon.height.max(2) as u32,
                Some(640),
                Some(360),
                75,
                true,
            ) {
                Ok((_w, _h, jpeg)) => {
                    assert!(jpeg.len() > 100);
                    assert_eq!(&jpeg[..2], &[0xFF, 0xD8]);
                }
                Err(err) => {
                    eprintln!("Non-interactive desktop BitBlt skipped: {}", err);
                }
            }
        }
    }
}
