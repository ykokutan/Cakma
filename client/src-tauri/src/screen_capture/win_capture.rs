use super::{compute_scaled_capture_dims, encode_base64};
use std::ffi::c_void;
use std::mem::{size_of, zeroed};
use std::sync::OnceLock;
use windows::Win32::Foundation::{HGLOBAL, HWND};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::System::Com::StructuredStorage::CreateStreamOnHGlobal;
use windows::Win32::System::Com::{STREAM_SEEK_CUR, STREAM_SEEK_SET};

use windows_core::{GUID, Interface};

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

            let save_status =
                GdipSaveImageToStream(gp_bitmap, stream.as_raw(), &JPEG_ENCODER_CLSID, &params);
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
        if rel_x < -16 || rel_y < -16 || rel_x >= src_w as i32 + 16 || rel_y >= src_h as i32 + 16 {
            return;
        }
        let scaled_x =
            ((rel_x as f64) * (surface.width as f64 / src_w.max(1) as f64)).round() as i32;
        let scaled_y =
            ((rel_y as f64) * (surface.height as f64 / src_h.max(1) as f64)).round() as i32;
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

pub struct MonitorCaptureRequest {
    pub x: i32,
    pub y: i32,
    pub src_w: u32,
    pub src_h: u32,
    pub max_w: Option<u32>,
    pub max_h: Option<u32>,
    pub quality: u32,
    pub draw_cursor: bool,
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
        req: MonitorCaptureRequest,
    ) -> Result<(u16, u16, Vec<u8>), String> {
        let MonitorCaptureRequest {
            x,
            y,
            src_w,
            src_h,
            max_w,
            max_h,
            quality,
            draw_cursor,
        } = req;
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

            let src_surf = self
                .src_surface
                .as_ref()
                .ok_or_else(|| "Kaynak DIB yüzeyi oluşturulamadı".to_string())?;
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

            let dst_surf = self
                .dst_surface
                .as_ref()
                .ok_or_else(|| "Hedef DIB yüzeyi oluşturulamadı".to_string())?;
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

            let src_surf = self
                .src_surface
                .as_ref()
                .ok_or_else(|| "Kaynak DIB yüzeyi oluşturulamadı".to_string())?;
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

            let dst_surf = self
                .dst_surface
                .as_ref()
                .ok_or_else(|| "Hedef DIB yüzeyi oluşturulamadı".to_string())?;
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

            let src_surf = self
                .src_surface
                .as_ref()
                .ok_or_else(|| "Kaynak DIB yüzeyi oluşturulamadı".to_string())?;
            std::ptr::copy_nonoverlapping(bgra.as_ptr(), src_surf.bits, expected_len);

            if same_dims {
                let jpeg = src_surf.encode_jpeg(quality)?;
                return Ok((dst_w as u16, dst_h as u16, jpeg));
            }

            let dst_surf = self
                .dst_surface
                .as_ref()
                .ok_or_else(|| "Hedef DIB yüzeyi oluşturulamadı".to_string())?;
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
    let surf = DibSurface::new(0, 64, 64).ok_or_else(|| "DIB yüzey oluşturulamadı".to_string())?;
    surf.encode_jpeg(75)
}
