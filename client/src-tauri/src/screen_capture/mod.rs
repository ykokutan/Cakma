use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};

mod encoding;
pub use encoding::{
    CaptureSourceTarget, DesktopCaptureCatalog, DesktopMonitorSource, DesktopWindowSource,
    NativeCaptureStartResult,
};
pub(crate) use encoding::{
    compute_adaptive_jpeg_quality, compute_scaled_capture_dims, convert_bgra_to_rgba_scaled,
    encode_base64, pack_raw_rgba_frame_packet, pack_video_frame_packet, resolve_capture_audio_mode,
};

type CaptureFrameResult = Result<(u16, u16, Vec<u8>, bool), String>;

#[cfg(target_os = "windows")]
mod win_audio;
#[cfg(target_os = "windows")]
mod win_capture;
#[cfg(target_os = "windows")]
pub(crate) mod win_cap {
    pub use super::win_audio::*;
    pub use super::win_capture::*;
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
                        .capture_monitor(win_cap::MonitorCaptureRequest {
                            x: m.x,
                            y: m.y,
                            src_w: m.width.max(2) as u32,
                            src_h: m.height.max(2) as u32,
                            max_w: Some(320),
                            max_h: Some(180),
                            quality: 68,
                            draw_cursor: false,
                        })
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
                scratch.capture_monitor(win_cap::MonitorCaptureRequest {
                    x: mon.x,
                    y: mon.y,
                    src_w: mon.width.max(2) as u32,
                    src_h: mon.height.max(2) as u32,
                    max_w: Some(1920),
                    max_h: Some(1080),
                    quality: 90,
                    draw_cursor: true,
                })?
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
            let rect = win_cap::get_window_dims(h)
                .ok_or_else(|| "Seçili pencere artık açık değil.".to_string())?;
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

                let mut frame_res: Option<CaptureFrameResult> = None;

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
                            Some(h) => {
                                scratch.capture_window(h, opt_w, opt_h, adaptive_quality, true)
                            }
                            None => Err("WINDOW_CLOSED".to_string()),
                        }
                    } else {
                        scratch.capture_monitor(win_cap::MonitorCaptureRequest {
                            x: mon_x,
                            y: mon_y,
                            src_w: mon_w,
                            src_h: mon_h,
                            max_w: opt_w,
                            max_h: opt_h,
                            quality: adaptive_quality,
                            draw_cursor: true,
                        })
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
mod tests;
