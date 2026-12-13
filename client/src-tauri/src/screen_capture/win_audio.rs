use std::ffi::c_void;
use std::mem::{ManuallyDrop, size_of};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Condvar, Mutex};
use windows::Win32::Media::Audio::{
    AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
    AUDCLNT_STREAMFLAGS_LOOPBACK, AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
    AUDIOCLIENT_ACTIVATION_PARAMS, AUDIOCLIENT_ACTIVATION_PARAMS_0,
    AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK, AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS,
    ActivateAudioInterfaceAsync, IActivateAudioInterfaceAsyncOperation,
    IActivateAudioInterfaceCompletionHandler, IActivateAudioInterfaceCompletionHandler_Impl,
    IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, MMDeviceEnumerator,
    PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE,
    PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE, WAVEFORMATEX, eConsole, eRender,
};
use windows::Win32::System::Com::StructuredStorage::{
    PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
};
use windows::Win32::System::Com::{
    BLOB, CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemAlloc,
    CoTaskMemFree, CoUninitialize,
};
use windows::Win32::System::Variant::VT_BLOB;
use windows_core::{Interface, Ref, Result as WinResult, implement, w};

const WAVE_FORMAT_IEEE_FLOAT: u16 = 3;

type ActivationSignal = Arc<(
    Mutex<Option<WinResult<windows_core::AgileReference<IAudioClient>>>>,
    Condvar,
)>;

#[implement(IActivateAudioInterfaceCompletionHandler)]
struct ActivationHandler {
    signal: ActivationSignal,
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
                        Some(obj) => obj
                            .cast::<IAudioClient>()
                            .and_then(|c| windows_core::AgileReference::new(&c)),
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

fn activate_process_loopback_client(
    target_pid: u32,
    include_only: bool,
) -> WinResult<IAudioClient> {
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
    outcome.and_then(|agile| agile.resolve())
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
            .Initialize(
                AUDCLNT_SHAREMODE_SHARED,
                stream_flags,
                400_000,
                0,
                &fmt,
                None,
            )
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
