#[cfg(target_os = "windows")]
mod imp {
    use windows::Graphics::Capture::{
        Direct3D11CaptureFramePool, GraphicsCaptureItem, GraphicsCaptureSession,
    };
    use windows::Graphics::DirectX::Direct3D11::IDirect3DDevice;
    use windows::Graphics::DirectX::DirectXPixelFormat;
    use windows::Graphics::SizeInt32;
    use windows::Win32::Foundation::{HWND, POINT};
    use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_HARDWARE, D3D_FEATURE_LEVEL_11_0};
    use windows::Win32::Graphics::Direct3D11::{
        D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAP_READ,
        D3D11_MAPPED_SUBRESOURCE, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
        D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Resource, ID3D11Texture2D,
    };
    use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
    use windows::Win32::Graphics::Dxgi::IDXGIDevice;
    use windows::Win32::Graphics::Gdi::{HMONITOR, MONITOR_DEFAULTTONEAREST, MonitorFromPoint};
    use windows::Win32::System::WinRT::Direct3D11::{
        CreateDirect3D11DeviceFromDXGIDevice, IDirect3DDxgiInterfaceAccess,
    };
    use windows::Win32::System::WinRT::Graphics::Capture::IGraphicsCaptureItemInterop;
    use windows::Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize};
    use windows_core::Interface;

    pub struct WgcCapturer {
        d3d_device: ID3D11Device,
        d3d_context: ID3D11DeviceContext,
        winrt_device: IDirect3DDevice,
        item: GraphicsCaptureItem,
        frame_pool: Direct3D11CaptureFramePool,
        session: GraphicsCaptureSession,
        last_size: SizeInt32,
        staging: Option<(u32, u32, ID3D11Texture2D)>,
        ro_initialized: bool,
    }

    impl WgcCapturer {
        fn init_common(
            ro_initialized: bool,
            create_item: impl FnOnce(
                &IGraphicsCaptureItemInterop,
            ) -> windows_core::Result<GraphicsCaptureItem>,
        ) -> Result<Self, String> {
            unsafe {
                let mut device: Option<ID3D11Device> = None;
                let mut context: Option<ID3D11DeviceContext> = None;
                let levels = [D3D_FEATURE_LEVEL_11_0];
                D3D11CreateDevice(
                    None,
                    D3D_DRIVER_TYPE_HARDWARE,
                    Default::default(),
                    D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                    Some(&levels),
                    D3D11_SDK_VERSION,
                    Some(&mut device),
                    None,
                    Some(&mut context),
                )
                .map_err(|e| format!("D3D11CreateDevice hatası: {}", e))?;

                let d3d_device = device.ok_or_else(|| "ID3D11Device boş".to_string())?;
                let d3d_context = context.ok_or_else(|| "ID3D11DeviceContext boş".to_string())?;

                let dxgi_device: IDXGIDevice = d3d_device
                    .cast()
                    .map_err(|e| format!("IDXGIDevice cast hatası: {}", e))?;
                let inspectable = CreateDirect3D11DeviceFromDXGIDevice(&dxgi_device)
                    .map_err(|e| format!("CreateDirect3D11DeviceFromDXGIDevice hatası: {}", e))?;
                let winrt_device: IDirect3DDevice = inspectable
                    .cast()
                    .map_err(|e| format!("IDirect3DDevice cast hatası: {}", e))?;

                let interop =
                    windows_core::factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()
                        .map_err(|e| format!("IGraphicsCaptureItemInterop hatası: {}", e))?;
                let item = create_item(&interop)
                    .map_err(|e| format!("GraphicsCaptureItem oluşturulamadı: {}", e))?;

                let item_size = item
                    .Size()
                    .map_err(|e| format!("CaptureItem Size okunamadı: {}", e))?;
                if item_size.Width <= 0 || item_size.Height <= 0 {
                    return Err("CaptureItem boyutu geçersiz".to_string());
                }

                let frame_pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
                    &winrt_device,
                    DirectXPixelFormat::B8G8R8A8UIntNormalized,
                    2,
                    item_size,
                )
                .map_err(|e| format!("CreateFreeThreaded hatası: {}", e))?;

                let session = frame_pool
                    .CreateCaptureSession(&item)
                    .map_err(|e| format!("CreateCaptureSession hatası: {}", e))?;

                // Hide yellow Windows 11 capture border & keep cursor visible when supported
                let _ = session.SetIsBorderRequired(false);
                let _ = session.SetIsCursorCaptureEnabled(true);

                session
                    .StartCapture()
                    .map_err(|e| format!("WGC StartCapture hatası: {}", e))?;

                Ok(Self {
                    d3d_device,
                    d3d_context,
                    winrt_device,
                    item,
                    frame_pool,
                    session,
                    last_size: item_size,
                    staging: None,
                    ro_initialized,
                })
            }
        }

        pub fn for_monitor(mon_x: i32, mon_y: i32) -> Result<Self, String> {
            unsafe {
                let ro_res = RoInitialize(RO_INIT_MULTITHREADED);
                let ro_initialized = ro_res.is_ok();
                let hmon: HMONITOR = MonitorFromPoint(
                    POINT {
                        x: mon_x + 8,
                        y: mon_y + 8,
                    },
                    MONITOR_DEFAULTTONEAREST,
                );
                if hmon.is_invalid() {
                    if ro_initialized {
                        RoUninitialize();
                    }
                    return Err("HMONITOR alınamadı".to_string());
                }
                match Self::init_common(ro_initialized, |interop| interop.CreateForMonitor(hmon)) {
                    Ok(c) => Ok(c),
                    Err(e) => {
                        if ro_initialized {
                            RoUninitialize();
                        }
                        Err(e)
                    }
                }
            }
        }

        pub fn for_window(hwnd_raw: isize) -> Result<Self, String> {
            unsafe {
                let ro_res = RoInitialize(RO_INIT_MULTITHREADED);
                let ro_initialized = ro_res.is_ok();
                let hwnd = HWND(hwnd_raw as *mut core::ffi::c_void);
                match Self::init_common(ro_initialized, |interop| interop.CreateForWindow(hwnd)) {
                    Ok(c) => Ok(c),
                    Err(e) => {
                        if ro_initialized {
                            RoUninitialize();
                        }
                        Err(e)
                    }
                }
            }
        }

        fn ensure_staging_texture(&mut self, w: u32, h: u32) -> Result<ID3D11Texture2D, String> {
            if let Some((sw, sh, ref tex)) = self.staging
                && sw == w
                && sh == h
            {
                return Ok(tex.clone());
            }

            let desc = D3D11_TEXTURE2D_DESC {
                Width: w,
                Height: h,
                MipLevels: 1,
                ArraySize: 1,
                Format: DXGI_FORMAT_B8G8R8A8_UNORM,
                SampleDesc: DXGI_SAMPLE_DESC {
                    Count: 1,
                    Quality: 0,
                },
                Usage: D3D11_USAGE_STAGING,
                BindFlags: 0,
                CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
                MiscFlags: 0,
            };

            let mut staging_opt: Option<ID3D11Texture2D> = None;
            unsafe {
                self.d3d_device
                    .CreateTexture2D(&desc, None, Some(&mut staging_opt))
                    .map_err(|e| format!("Staging Texture2D oluşturulamadı: {}", e))?;
            }
            let tex = staging_opt.ok_or_else(|| "Staging Texture2D boş".to_string())?;
            self.staging = Some((w, h, tex.clone()));
            Ok(tex)
        }

        pub fn capture_next_bgra(&mut self) -> Result<Option<(u32, u32, Vec<u8>)>, String> {
            let mut latest_frame = None;
            while let Ok(frame) = self.frame_pool.TryGetNextFrame() {
                latest_frame = Some(frame);
            }
            let Some(frame) = latest_frame else {
                return Ok(None);
            };

            let content_size = frame
                .ContentSize()
                .map_err(|e| format!("ContentSize hatası: {}", e))?;
            if content_size.Width <= 0 || content_size.Height <= 0 {
                let _ = frame.Close();
                return Ok(None);
            }

            if content_size.Width != self.last_size.Width
                || content_size.Height != self.last_size.Height
            {
                self.last_size = content_size;
                let _ = self.frame_pool.Recreate(
                    &self.winrt_device,
                    DirectXPixelFormat::B8G8R8A8UIntNormalized,
                    2,
                    content_size,
                );
            }

            let surface = match frame.Surface() {
                Ok(s) => s,
                Err(e) => {
                    let _ = frame.Close();
                    return Err(format!("Surface alınamadı: {}", e));
                }
            };

            let access: IDirect3DDxgiInterfaceAccess = match surface.cast() {
                Ok(a) => a,
                Err(e) => {
                    let _ = frame.Close();
                    return Err(format!("IDirect3DDxgiInterfaceAccess hatası: {}", e));
                }
            };

            let src_tex: ID3D11Texture2D = unsafe {
                match access.GetInterface() {
                    Ok(t) => t,
                    Err(e) => {
                        let _ = frame.Close();
                        return Err(format!("ID3D11Texture2D alınamadı: {}", e));
                    }
                }
            };

            let mut src_desc = D3D11_TEXTURE2D_DESC::default();
            unsafe { src_tex.GetDesc(&mut src_desc) };
            let width = src_desc.Width.max(2);
            let height = src_desc.Height.max(2);

            let staging = match self.ensure_staging_texture(width, height) {
                Ok(s) => s,
                Err(e) => {
                    let _ = frame.Close();
                    return Err(e);
                }
            };

            let dst_res: ID3D11Resource = staging
                .cast()
                .map_err(|e| format!("Staging Resource cast hatası: {}", e))?;
            let src_res: ID3D11Resource = src_tex
                .cast()
                .map_err(|e| format!("Source Resource cast hatası: {}", e))?;

            unsafe {
                self.d3d_context.CopyResource(&dst_res, &src_res);
            }
            let _ = frame.Close();

            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            unsafe {
                self.d3d_context
                    .Map(&dst_res, 0, D3D11_MAP_READ, 0, Some(&mut mapped))
                    .map_err(|e| format!("D3D11 Map hatası: {}", e))?;
            }

            let row_bytes = (width as usize) * 4;
            let pitch = mapped.RowPitch as usize;
            let mut out = vec![0u8; row_bytes * (height as usize)];

            unsafe {
                let src_base = mapped.pData as *const u8;
                if pitch == row_bytes {
                    std::ptr::copy_nonoverlapping(src_base, out.as_mut_ptr(), out.len());
                } else {
                    for y in 0..(height as usize) {
                        std::ptr::copy_nonoverlapping(
                            src_base.add(y * pitch),
                            out.as_mut_ptr().add(y * row_bytes),
                            row_bytes,
                        );
                    }
                }
                self.d3d_context.Unmap(&dst_res, 0);
            }

            Ok(Some((width, height, out)))
        }
    }

    impl Drop for WgcCapturer {
        fn drop(&mut self) {
            self.staging = None;
            let _ = self.session.Close();
            let _ = self.frame_pool.Close();
            let _ = &self.item;
            unsafe {
                if self.ro_initialized {
                    RoUninitialize();
                }
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use imp::WgcCapturer;
