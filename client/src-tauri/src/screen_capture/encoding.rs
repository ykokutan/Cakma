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
        let b1 = if i + 1 < bytes.len() {
            bytes[i + 1] as u32
        } else {
            0
        };
        let b2 = if i + 2 < bytes.len() {
            bytes[i + 2] as u32
        } else {
            0
        };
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
    if !out_w.is_multiple_of(2) {
        out_w = (out_w - 1).max(2);
    }
    if !out_h.is_multiple_of(2) {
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
        for (dst, src) in rgba
            .as_chunks_mut::<4>()
            .0
            .iter_mut()
            .zip(bgra[..expected].as_chunks::<4>().0.iter())
        {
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
