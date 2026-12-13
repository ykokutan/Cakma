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
        10, 20, 30, 0, 40, 50, 60, 0, 70, 80, 90, 0, 100, 110, 120, 0,
    ];
    let (w, h, rgba) = convert_bgra_to_rgba_scaled(2, 2, &bgra, None, None).expect("bgra->rgba");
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
        MonitorCaptureRequest, ReusableCaptureScratch, smoke_test_gdiplus_jpeg,
        spawn_wasapi_loopback_thread,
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
    let synthetic_jpeg = smoke_test_gdiplus_jpeg().expect("GDI+ JPEG encoding should succeed");
    assert!(synthetic_jpeg.len() > 100);
    assert_eq!(&synthetic_jpeg[..2], &[0xFF, 0xD8]);

    // 3. Verify monitor BitBlt when running inside an interactive desktop session
    let monitors = crate::remote_assist::get_display_monitors();
    if let Some(mon) = monitors.first() {
        let mut scratch = ReusableCaptureScratch::new();
        match scratch.capture_monitor(MonitorCaptureRequest {
            x: mon.x,
            y: mon.y,
            src_w: mon.width.max(2) as u32,
            src_h: mon.height.max(2) as u32,
            max_w: Some(640),
            max_h: Some(360),
            quality: 75,
            draw_cursor: true,
        }) {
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
