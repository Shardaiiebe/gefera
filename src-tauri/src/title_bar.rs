//! Snap layouts for the custom title bar. Windows 11 shows the flyout when the window under the cursor
//! answers `WM_NCHITTEST` with `HTMAXBUTTON` (Microsoft Learn, "Support snap layouts for desktop apps on
//! Windows 11"). The hit test goes to the window beneath the cursor (Microsoft Learn, `WM_NCHITTEST`), and
//! WebView2's own window covers the page, so, like Tauri's resize strip, this is a same-thread child window
//! over the page, cut by a region to the maximise button. Restored, the same child also covers a top resize
//! band with corners, taller than Tauri's strip (tao#1170).

use std::{ffi::c_void, sync::OnceLock};

use tauri::{
  Runtime, Window,
  ipc::Channel,
  plugin::{Builder, TauriPlugin},
};
use windows::{
  Win32::{
    Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM},
    Graphics::Gdi::{CombineRgn, CreateRectRgn, DeleteObject, HGDIOBJ, RGN_OR, SetWindowRgn},
    System::{LibraryLoader::GetModuleHandleW, Threading::GetCurrentThreadId},
    UI::{
      HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi},
      Input::KeyboardAndMouse::{TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent},
      Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
      WindowsAndMessaging::{
        CREATESTRUCTW, CreateWindowExW, DefWindowProcW, DestroyWindow, FindWindowExW, GWLP_USERDATA,
        GetClientRect, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, HTMAXBUTTON, HTTOP,
        HTTOPLEFT, HTTOPRIGHT, HTTRANSPARENT, HWND_TOP, IDC_ARROW, IDC_SIZENESW, IDC_SIZENS, IDC_SIZENWSE,
        IsIconic, IsZoomed, LoadCursorW, PostMessageW, RegisterClassExW, SC_MAXIMIZE, SC_RESTORE,
        SM_CXPADDEDBORDER, SM_CYSIZEFRAME, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SetCursor,
        SetWindowLongPtrW, SetWindowPos, USER_DEFAULT_SCREEN_DPI, WINDOW_EX_STYLE, WM_DPICHANGED,
        WM_NCCREATE, WM_NCDESTROY, WM_NCHITTEST, WM_NCLBUTTONDBLCLK, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP,
        WM_NCMOUSELEAVE, WM_NCMOUSEMOVE, WM_SETCURSOR, WM_SIZE, WM_SYSCOMMAND, WNDCLASSEXW, WS_CHILD,
        WS_CLIPSIBLINGS, WS_VISIBLE,
      },
    },
  },
  core::{Error, PCWSTR, w},
};

const CLASS_NAME: PCWSTR = w!("GEFERA_TITLE_BAR_OVERLAY");
const WINDOW_NAME: PCWSTR = w!("GEFERA_MAXIMIZE_BUTTON");
const SUBCLASS_ID: usize = 0x4745;
const CORNER_CSS_PX: f64 = 16.0;

static CLASS: OnceLock<Result<(), String>> = OnceLock::new();

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rect {
  pub left: i32,
  pub top: i32,
  pub right: i32,
  pub bottom: i32,
}

impl Rect {
  fn contains(self, x: i32, y: i32) -> bool {
    (self.left..self.right).contains(&x) && (self.top..self.bottom).contains(&y)
  }
}

/// The maximise button as the page lays it out: CSS pixels, anchored to the window's right edge.
#[derive(Clone, Copy, Debug)]
pub struct ButtonPlace {
  pub right: f64,
  pub width: f64,
  pub height: f64,
}

/// Where the overlay answers the hit test, in the window's client pixels: `HTTOP` in the band, the corner
/// codes in its first and last `corner` pixels, `HTMAXBUTTON` in the button, which starts below the band.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Layout {
  pub band: Rect,
  pub corner: i32,
  pub button: Rect,
}

/// CSS pixels to client pixels: WebView2 scales the page by the window's DPI over 96.
pub fn scaled(css_px: f64, dpi: u32) -> i32 {
  (css_px * f64::from(dpi) / f64::from(USER_DEFAULT_SCREEN_DPI)).round() as i32
}

/// `band` is the height of the top resize band; 0 while maximised, so the button reaches the screen top.
pub fn layout(client_width: i32, dpi: u32, place: ButtonPlace, band: i32) -> Layout {
  let left = (client_width - scaled(place.right + place.width, dpi)).max(0);
  let right = (client_width - scaled(place.right, dpi)).max(left);
  let bottom = scaled(place.height, dpi);
  Layout {
    band: Rect {
      left: 0,
      top: 0,
      right: client_width.max(0),
      bottom: band,
    },
    corner: scaled(CORNER_CSS_PX, dpi),
    button: Rect {
      left,
      top: band.min(bottom),
      right,
      bottom,
    },
  }
}

pub fn hit_code(x: i32, y: i32, layout: Layout) -> isize {
  let code = if layout.button.contains(x, y) {
    HTMAXBUTTON
  } else if !layout.band.contains(x, y) {
    return HTTRANSPARENT as isize;
  } else if x < layout.corner {
    HTTOPLEFT
  } else if x >= layout.band.right - layout.corner {
    HTTOPRIGHT
  } else {
    HTTOP
  };
  code as isize
}

/// The sizing border of a standard window: `SM_CYSIZEFRAME` plus `SM_CXPADDEDBORDER` (Microsoft Learn,
/// GetSystemMetrics), 8 px at 96 DPI with the default border settings.
fn band_height(dpi: u32) -> i32 {
  unsafe { GetSystemMetricsForDpi(SM_CYSIZEFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi) }
}

struct Overlay {
  parent: HWND,
  place: ButtonPlace,
  layout: Layout,
  on_hover: Channel<bool>,
  hover: bool,
  pressed: bool,
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new("title-bar")
    .invoke_handler(tauri::generate_handler![set_maximize_button])
    .build()
}

#[tauri::command]
fn set_maximize_button<R: Runtime>(
  window: Window<R>,
  right: f64,
  width: f64,
  height: f64,
  on_hover: Channel<bool>,
) -> Result<(), String> {
  if ![right, width, height]
    .iter()
    .all(|value| value.is_finite() && *value >= 0.0)
  {
    return Err(format!("maximise button place out of range: {right} {width} {height}"));
  }
  let parent = window.hwnd().map_err(|error| error.to_string())?;
  attach(parent, ButtonPlace { right, width, height }, on_hover)
}

fn attach(parent: HWND, place: ButtonPlace, on_hover: Channel<bool>) -> Result<(), String> {
  // The child and the subclass must belong to the thread that owns the window (Microsoft Learn,
  // SetWindowSubclass: no subclassing across threads). Sync commands run on it; this makes a change visible.
  if unsafe { GetWindowThreadProcessId(parent, None) } != unsafe { GetCurrentThreadId() } {
    return Err("the maximise button overlay was not attached on the window's thread".into());
  }
  if let Ok(child) = unsafe { FindWindowExW(Some(parent), None, CLASS_NAME, WINDOW_NAME) }
    && let Some(overlay) = unsafe { overlay_of(child) }
  {
    unsafe {
      (*overlay).place = place;
      (*overlay).on_hover = on_hover;
      rebuild(child);
    }
    if unsafe { (*overlay).hover } {
      send_hover(overlay, true);
    }
    return Ok(());
  }
  let module = unsafe { GetModuleHandleW(None) }.map_err(|error| error.to_string())?;
  let instance = HINSTANCE(module.0);
  CLASS.get_or_init(|| register_class(instance)).clone()?;
  // WM_NCCREATE takes the box out; if creation fails before that, it drops here.
  let mut pending = Some(Box::new(Overlay {
    parent,
    place,
    layout: Layout::default(),
    on_hover,
    hover: false,
    pressed: false,
  }));
  let child = unsafe {
    CreateWindowExW(
      WINDOW_EX_STYLE::default(),
      CLASS_NAME,
      WINDOW_NAME,
      WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
      0,
      0,
      0,
      0,
      Some(parent),
      None,
      Some(instance),
      Some((&raw mut pending).cast_const().cast::<c_void>()),
    )
  }
  .map_err(|error| error.to_string())?;
  if let Err(error) =
    unsafe { SetWindowSubclass(parent, Some(parent_proc), SUBCLASS_ID, child.0 as usize) }.ok()
  {
    let _ = unsafe { DestroyWindow(child) };
    return Err(error.to_string());
  }
  unsafe { rebuild(child) };
  Ok(())
}

fn register_class(instance: HINSTANCE) -> Result<(), String> {
  let class = WNDCLASSEXW {
    cbSize: size_of::<WNDCLASSEXW>() as u32,
    lpfnWndProc: Some(child_proc),
    hInstance: instance,
    hCursor: unsafe { LoadCursorW(None, IDC_ARROW) }.unwrap_or_default(),
    lpszClassName: CLASS_NAME,
    ..Default::default()
  };
  if unsafe { RegisterClassExW(&class) } == 0 {
    return Err(Error::from_thread().to_string());
  }
  Ok(())
}

unsafe fn overlay_of(child: HWND) -> Option<*mut Overlay> {
  let overlay = unsafe { GetWindowLongPtrW(child, GWLP_USERDATA) } as *mut Overlay;
  (!overlay.is_null()).then_some(overlay)
}

/// Cuts the overlay to the band and the button at the window's current size, DPI and state, and keeps it
/// above the webview and Tauri's own strip, which Tauri raises to the top on every `WM_SIZE` before this runs.
unsafe fn rebuild(child: HWND) {
  let Some(overlay) = (unsafe { overlay_of(child) }) else {
    return;
  };
  let (parent, place) = unsafe { ((*overlay).parent, (*overlay).place) };
  let mut client = RECT::default();
  if unsafe { GetClientRect(parent, &mut client) }.is_err() {
    return;
  }
  let dpi = match unsafe { GetDpiForWindow(parent) } {
    0 => USER_DEFAULT_SCREEN_DPI,
    dpi => dpi,
  };
  let band = if unsafe { IsZoomed(parent).as_bool() || IsIconic(parent).as_bool() } {
    0
  } else {
    band_height(dpi)
  };
  let layout = layout(client.right, dpi, place, band);
  unsafe { (*overlay).layout = layout };
  unsafe {
    cut(child, layout.band, layout.button);
    let _ = SetWindowPos(
      child,
      Some(HWND_TOP),
      0,
      0,
      client.right,
      client.bottom,
      SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER,
    );
  }
}

// Without both regions the old region stays: SetWindowRgn with none would let the overlay cover the whole
// client area.
unsafe fn cut(child: HWND, band: Rect, button: Rect) {
  unsafe {
    let region = CreateRectRgn(band.left, band.top, band.right, band.bottom);
    let button_region = CreateRectRgn(button.left, button.top, button.right, button.bottom);
    if region.is_invalid() || button_region.is_invalid() {
      for made in [region, button_region].into_iter().filter(|made| !made.is_invalid()) {
        let _ = DeleteObject(HGDIOBJ(made.0));
      }
      return;
    }
    let _ = CombineRgn(Some(region), Some(region), Some(button_region), RGN_OR);
    let _ = DeleteObject(HGDIOBJ(button_region.0));
    // After a successful SetWindowRgn the system owns the region (Microsoft Learn, SetWindowRgn).
    if SetWindowRgn(child, Some(region), true) == 0 {
      let _ = DeleteObject(HGDIOBJ(region.0));
    }
  }
}

unsafe extern "system" fn parent_proc(
  parent: HWND,
  msg: u32,
  wparam: WPARAM,
  lparam: LPARAM,
  _id: usize,
  child: usize,
) -> LRESULT {
  if msg == WM_NCDESTROY {
    let _ = unsafe { RemoveWindowSubclass(parent, Some(parent_proc), SUBCLASS_ID) };
  }
  let result = unsafe { DefSubclassProc(parent, msg, wparam, lparam) };
  if matches!(msg, WM_SIZE | WM_DPICHANGED) {
    unsafe { rebuild(HWND(child as *mut c_void)) };
  }
  result
}

unsafe extern "system" fn child_proc(child: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
  match msg {
    WM_NCCREATE => {
      let create = lparam.0 as *const CREATESTRUCTW;
      let pending = unsafe { (*create).lpCreateParams } as *mut Option<Box<Overlay>>;
      if let Some(overlay) = unsafe { pending.as_mut() }.and_then(Option::take) {
        unsafe { SetWindowLongPtrW(child, GWLP_USERDATA, Box::into_raw(overlay) as isize) };
      }
    }
    WM_NCDESTROY => {
      if let Some(overlay) = unsafe { overlay_of(child) } {
        unsafe {
          SetWindowLongPtrW(child, GWLP_USERDATA, 0);
          drop(Box::from_raw(overlay));
        }
      }
    }
    _ => {
      if let Some(overlay) = unsafe { overlay_of(child) }
        && let Some(result) = unsafe { on_mouse(child, overlay, msg, wparam, lparam) }
      {
        return result;
      }
    }
  }
  unsafe { DefWindowProcW(child, msg, wparam, lparam) }
}

// Over the overlay every mouse message is a non-client one with the hit code in wparam. None of the left
// button's go to DefWindowProc, which would track a caption button or a sizing border this child doesn't have.
unsafe fn on_mouse(
  child: HWND,
  overlay: *mut Overlay,
  msg: u32,
  wparam: WPARAM,
  lparam: LPARAM,
) -> Option<LRESULT> {
  let over_button = wparam.0 == HTMAXBUTTON as usize;
  match msg {
    WM_NCHITTEST => {
      let mut rect = RECT::default();
      unsafe { GetWindowRect(child, &mut rect) }.ok()?;
      let (x, y) = screen_point(lparam);
      let layout = unsafe { (*overlay).layout };
      Some(LRESULT(hit_code(x - rect.left, y - rect.top, layout)))
    }
    WM_NCMOUSEMOVE => {
      if !over_button {
        unsafe { leave_button(overlay) };
      } else if !unsafe { (*overlay).hover } {
        unsafe { (*overlay).hover = true };
        unsafe { track_leave(child) };
        send_hover(overlay, true);
      }
      Some(LRESULT(0))
    }
    WM_NCMOUSELEAVE => {
      unsafe { leave_button(overlay) };
      Some(LRESULT(0))
    }
    WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => {
      if over_button {
        unsafe { (*overlay).pressed = true };
      } else if sizing_cursor(wparam.0 as u32).is_some() {
        // The window's own DefWindowProc starts the sizing (Microsoft Learn, WM_NCLBUTTONDOWN). Posted, so
        // its modal loop runs from the event loop, not inside this call. lparam is already the packed point.
        let parent = unsafe { (*overlay).parent };
        let _ = unsafe { PostMessageW(Some(parent), msg, wparam, lparam) };
      }
      Some(LRESULT(0))
    }
    WM_NCLBUTTONUP => {
      if over_button && unsafe { (*overlay).pressed } {
        unsafe { (*overlay).pressed = false };
        let parent = unsafe { (*overlay).parent };
        let command = if unsafe { IsZoomed(parent) }.as_bool() {
          SC_RESTORE
        } else {
          SC_MAXIMIZE
        };
        let _ = unsafe { PostMessageW(Some(parent), WM_SYSCOMMAND, WPARAM(command as usize), LPARAM(0)) };
      }
      Some(LRESULT(0))
    }
    // DefWindowProc is only documented to set an arrow outside the client area (Microsoft Learn,
    // WM_SETCURSOR), so the sizing cursors are set here. The hit code is the low word of lparam.
    WM_SETCURSOR => {
      let cursor = sizing_cursor(u32::from(lparam.0 as u16))?;
      unsafe { SetCursor(LoadCursorW(None, cursor).ok()) };
      Some(LRESULT(1))
    }
    _ => None,
  }
}

fn sizing_cursor(hit_code: u32) -> Option<PCWSTR> {
  match hit_code {
    HTTOP => Some(IDC_SIZENS),
    HTTOPLEFT => Some(IDC_SIZENWSE),
    HTTOPRIGHT => Some(IDC_SIZENESW),
    _ => None,
  }
}

// Also on a move into the band: TME_LEAVE only fires when the mouse leaves the whole overlay.
unsafe fn leave_button(overlay: *mut Overlay) {
  unsafe { (*overlay).pressed = false };
  if unsafe { (*overlay).hover } {
    unsafe { (*overlay).hover = false };
    send_hover(overlay, false);
  }
}

fn send_hover(overlay: *mut Overlay, hover: bool) {
  let channel = unsafe { (*overlay).on_hover.clone() };
  let _ = channel.send(hover);
}

// TME_LEAVE | TME_NONCLIENT: one WM_NCMOUSELEAVE when the mouse leaves the overlay (Microsoft Learn,
// TRACKMOUSEEVENT).
unsafe fn track_leave(child: HWND) {
  let mut track = TRACKMOUSEEVENT {
    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
    dwFlags: TME_LEAVE | TME_NONCLIENT,
    hwndTrack: child,
    dwHoverTime: 0,
  };
  let _ = unsafe { TrackMouseEvent(&mut track) };
}

// GET_X_LPARAM and GET_Y_LPARAM: signed words, negative left of or above the primary monitor.
fn screen_point(lparam: LPARAM) -> (i32, i32) {
  let bits = lparam.0 as u32;
  (i32::from(bits as u16 as i16), i32::from((bits >> 16) as u16 as i16))
}

#[cfg(test)]
mod tests {
  use std::sync::{Arc, Mutex};

  use tauri::ipc::InvokeResponseBody;
  use windows::Win32::Graphics::Gdi::{GetWindowRgn, PtInRegion};
  use windows::Win32::UI::HiDpi::{DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetThreadDpiAwarenessContext};
  use windows::Win32::UI::WindowsAndMessaging::{
    GetTopWindow, MSG, PM_REMOVE, PeekMessageW, SWP_NOSIZE, SWP_NOZORDER, SendMessageW, WINDOW_STYLE, WS_MAXIMIZE, WS_OVERLAPPEDWINDOW,
  };

  use super::*;

  const PLACE: ButtonPlace = ButtonPlace {
    right: 46.0,
    width: 46.0,
    height: 32.0,
  };

  #[test]
  fn scales_css_pixels_by_the_dpi() {
    assert_eq!(scaled(46.0, 96), 46);
    assert_eq!(scaled(46.0, 144), 69);
    assert_eq!(scaled(92.0, 144), 138);
    assert_eq!(scaled(46.0, 120), 58);
    assert_eq!(scaled(32.0, 120), 40);
    assert_eq!(scaled(46.0, 192), 92);
  }

  #[test]
  fn lays_the_button_out_from_the_right_edge() {
    assert_eq!(
      layout(800, 96, PLACE, 4).button,
      Rect {
        left: 708,
        top: 4,
        right: 754,
        bottom: 32
      }
    );
  }

  #[test]
  fn scales_the_layout_with_the_dpi() {
    assert_eq!(
      layout(1200, 144, PLACE, 6).button,
      Rect {
        left: 1062,
        top: 6,
        right: 1131,
        bottom: 48
      }
    );
    assert_eq!(
      layout(1000, 120, PLACE, 5).button,
      Rect {
        left: 885,
        top: 5,
        right: 942,
        bottom: 40
      }
    );
  }

  #[test]
  fn the_maximised_button_reaches_the_top() {
    assert_eq!(layout(1920, 96, PLACE, 0).button.top, 0);
  }

  #[test]
  fn a_narrow_window_keeps_the_button_inside_the_client_area() {
    assert_eq!(
      layout(60, 96, PLACE, 4).button,
      Rect {
        left: 0,
        top: 4,
        right: 14,
        bottom: 32
      }
    );
    let button = layout(30, 96, PLACE, 4).button;
    assert_eq!(button.left, button.right);
    assert_eq!(hit_code(5, 10, layout(30, 96, PLACE, 4)), HTTRANSPARENT as isize);
  }

  #[test]
  fn a_band_taller_than_the_button_leaves_no_button() {
    let button = layout(800, 96, PLACE, 40).button;
    assert!(button.top >= button.bottom);
    assert_eq!(hit_code(720, 20, layout(800, 96, PLACE, 40)), HTTOP as isize);
  }

  #[test]
  fn hit_codes_follow_the_button_edges() {
    let layout = layout(800, 96, PLACE, 4);
    let max = HTMAXBUTTON as isize;
    let through = HTTRANSPARENT as isize;
    assert_eq!(hit_code(708, 4, layout), max);
    assert_eq!(hit_code(753, 31, layout), max);
    assert_eq!(hit_code(730, 20, layout), max);
    assert_eq!(hit_code(707, 20, layout), through);
    assert_eq!(hit_code(754, 20, layout), through);
    assert_eq!(hit_code(730, 3, layout), HTTOP as isize);
    assert_eq!(hit_code(730, 32, layout), through);
    assert_eq!(hit_code(-5, -5, layout), through);
  }

  #[test]
  fn the_band_answers_top_and_its_ends_the_corners() {
    let layout = layout(800, 96, PLACE, 8);
    let (top, top_left, top_right) = (HTTOP as isize, HTTOPLEFT as isize, HTTOPRIGHT as isize);
    assert_eq!(hit_code(0, 0, layout), top_left);
    assert_eq!(hit_code(15, 7, layout), top_left);
    assert_eq!(hit_code(16, 0, layout), top);
    assert_eq!(hit_code(783, 7, layout), top);
    assert_eq!(hit_code(784, 0, layout), top_right);
    assert_eq!(hit_code(799, 7, layout), top_right);
    assert_eq!(hit_code(730, 7, layout), top);
    assert_eq!(hit_code(730, 8, layout), HTMAXBUTTON as isize);
    assert_eq!(hit_code(400, 8, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(0, 8, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(800, 0, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(400, -1, layout), HTTRANSPARENT as isize);
  }

  #[test]
  fn the_band_and_corners_scale_with_the_dpi() {
    let layout = layout(1200, 144, PLACE, 11);
    assert_eq!(layout.corner, 24);
    assert_eq!(hit_code(23, 10, layout), HTTOPLEFT as isize);
    assert_eq!(hit_code(24, 10, layout), HTTOP as isize);
    assert_eq!(hit_code(1175, 0, layout), HTTOP as isize);
    assert_eq!(hit_code(1176, 0, layout), HTTOPRIGHT as isize);
    assert_eq!(hit_code(1100, 10, layout), HTTOP as isize);
    assert_eq!(hit_code(1100, 11, layout), HTMAXBUTTON as isize);
    assert_eq!(hit_code(600, 11, layout), HTTRANSPARENT as isize);
  }

  #[test]
  fn a_maximised_window_has_no_band() {
    let layout = layout(1920, 96, PLACE, 0);
    assert_eq!(hit_code(0, 0, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(960, 0, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(1919, 0, layout), HTTRANSPARENT as isize);
    assert_eq!(hit_code(1850, 0, layout), HTMAXBUTTON as isize);
  }

  #[test]
  fn only_the_resize_codes_have_a_sizing_cursor() {
    assert_eq!(sizing_cursor(HTTOP), Some(IDC_SIZENS));
    assert_eq!(sizing_cursor(HTTOPLEFT), Some(IDC_SIZENWSE));
    assert_eq!(sizing_cursor(HTTOPRIGHT), Some(IDC_SIZENESW));
    assert_eq!(sizing_cursor(HTMAXBUTTON), None);
    assert_eq!(sizing_cursor(HTTRANSPARENT as u32), None);
  }

  #[test]
  fn screen_points_are_signed_words() {
    assert_eq!(screen_point(LPARAM(0x0020_0010)), (16, 32));
    assert_eq!(screen_point(LPARAM(0xFFF0_FFF0_u32 as isize)), (-16, -16));
  }

  struct TestWindow(HWND);

  impl Drop for TestWindow {
    fn drop(&mut self) {
      unsafe { DestroyWindow(self.0).unwrap() };
    }
  }

  fn recording_channel() -> (Channel<bool>, Arc<Mutex<Vec<String>>>) {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let log = Arc::clone(&seen);
    let channel = Channel::<bool>::new(move |body| {
      if let InvokeResponseBody::Json(json) = body {
        log.lock().unwrap().push(json);
      }
      Ok(())
    });
    (channel, seen)
  }

  // Per-monitor aware like the app (Tauri's manifest), so the window has the monitor's real DPI.
  fn test_window(style: WINDOW_STYLE) -> TestWindow {
    unsafe { SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
    let parent = unsafe {
      CreateWindowExW(
        WINDOW_EX_STYLE::default(),
        w!("STATIC"),
        w!("Gefera overlay test"),
        style,
        -2000,
        -2000,
        400,
        300,
        None,
        None,
        None,
        None,
      )
      .unwrap()
    };
    TestWindow(parent)
  }

  fn packed(x: i32, y: i32) -> LPARAM {
    LPARAM(((y as u16 as isize) << 16) | (x as u16 as isize))
  }

  fn hit_test_at(child: HWND, x: i32, y: i32) -> isize {
    unsafe { SendMessageW(child, WM_NCHITTEST, None, Some(packed(x, y))) }.0
  }

  fn send(child: HWND, msg: u32, hit_code: u32, point: LPARAM) {
    unsafe { SendMessageW(child, msg, Some(WPARAM(hit_code as usize)), Some(point)) };
  }

  fn posted_to(parent: HWND, msg: u32) -> Option<(usize, isize)> {
    let mut posted = MSG::default();
    unsafe { PeekMessageW(&mut posted, Some(parent), msg, msg, PM_REMOVE) }
      .as_bool()
      .then_some((posted.wParam.0, posted.lParam.0))
  }

  fn overlay_at(parent: HWND, child: HWND) -> (RECT, Layout) {
    let mut rect = RECT::default();
    unsafe { GetWindowRect(child, &mut rect).unwrap() };
    let mut client = RECT::default();
    unsafe { GetClientRect(parent, &mut client).unwrap() };
    let dpi = unsafe { GetDpiForWindow(parent) };
    let band = if unsafe { IsZoomed(parent) }.as_bool() {
      0
    } else {
      band_height(dpi)
    };
    (rect, layout(client.right, dpi, PLACE, band))
  }

  #[test]
  fn the_overlay_answers_the_hit_test_reports_hover_and_follows_the_size() {
    let window = test_window(WS_OVERLAPPEDWINDOW);
    let parent = window.0;
    let (channel, seen) = recording_channel();
    attach(parent, PLACE, channel).unwrap();
    let child = unsafe { FindWindowExW(Some(parent), None, CLASS_NAME, WINDOW_NAME) }.unwrap();

    let (rect, Layout { band, corner, button }) = overlay_at(parent, child);
    assert!(band.bottom > 0 && band.bottom < button.bottom);
    let (x, y) = ((button.left + button.right) / 2, (button.top + button.bottom) / 2);
    let at = |x: i32, y: i32| hit_test_at(child, rect.left + x, rect.top + y);
    assert_eq!(at(x, y), HTMAXBUTTON as isize);
    assert_eq!(at(x, band.bottom), HTMAXBUTTON as isize);
    assert_eq!(at(x, band.bottom - 1), HTTOP as isize);
    assert_eq!(at(corner, 0), HTTOP as isize);
    assert_eq!(at(0, 0), HTTOPLEFT as isize);
    assert_eq!(at(corner - 1, band.bottom - 1), HTTOPLEFT as isize);
    assert_eq!(at(band.right - 1, 0), HTTOPRIGHT as isize);
    assert_eq!(at(band.right - corner, band.bottom - 1), HTTOPRIGHT as isize);
    assert_eq!(at(band.right - corner - 1, 0), HTTOP as isize);
    assert_eq!(at(0, band.bottom), HTTRANSPARENT as isize);
    assert_eq!(at(button.right + 10, y), HTTRANSPARENT as isize);
    assert_eq!(at(x, button.bottom), HTTRANSPARENT as isize);
    let region = unsafe { CreateRectRgn(0, 0, 0, 0) };
    assert_ne!(unsafe { GetWindowRgn(child, region) }.0, 0);
    let in_region = |x: i32, y: i32| unsafe { PtInRegion(region, x, y) }.as_bool();
    assert!(in_region(x, y));
    assert!(in_region(x, band.bottom - 1));
    assert!(in_region(0, 0));
    assert!(in_region(band.right - 1, band.bottom - 1));
    assert!(!in_region(0, band.bottom));
    assert!(!in_region(button.left - 1, y));
    unsafe { DeleteObject(HGDIOBJ(region.0)).unwrap() };

    let point = packed(rect.left + x, rect.top + y);
    send(child, WM_NCMOUSEMOVE, HTMAXBUTTON, point);
    send(child, WM_NCMOUSEMOVE, HTMAXBUTTON, point);
    unsafe { SendMessageW(child, WM_NCMOUSELEAVE, None, None) };
    assert_eq!(*seen.lock().unwrap(), vec!["true".to_string(), "false".to_string()]);

    send(child, WM_NCMOUSEMOVE, HTMAXBUTTON, point);
    let (reloaded, seen_after_reload) = recording_channel();
    attach(parent, PLACE, reloaded).unwrap();
    assert_eq!(*seen_after_reload.lock().unwrap(), vec!["true".to_string()]);
    send(child, WM_NCLBUTTONDBLCLK, HTMAXBUTTON, point);
    assert!(unsafe { (*overlay_of(child).unwrap()).pressed });
    assert_eq!(posted_to(parent, WM_NCLBUTTONDBLCLK), None);

    let in_band = packed(rect.left + x, rect.top);
    send(child, WM_NCMOUSEMOVE, HTTOP, in_band);
    send(child, WM_NCMOUSEMOVE, HTTOP, in_band);
    assert!(!unsafe { (*overlay_of(child).unwrap()).pressed });
    assert_eq!(*seen_after_reload.lock().unwrap(), vec!["true".to_string(), "false".to_string()]);
    send(child, WM_NCLBUTTONUP, HTMAXBUTTON, point);
    assert_eq!(posted_to(parent, WM_SYSCOMMAND), None);
    unsafe { SendMessageW(child, WM_NCMOUSELEAVE, None, None) };
    assert_eq!(seen_after_reload.lock().unwrap().len(), 2);

    unsafe {
      SetWindowPos(parent, None, 0, 0, 600, 300, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE).unwrap();
    }
    let (rect, wider) = overlay_at(parent, child);
    assert!(wider.button.left > button.left);
    let (x2, y2) = ((wider.button.left + wider.button.right) / 2, (wider.button.top + wider.button.bottom) / 2);
    let at = |x: i32, y: i32| hit_test_at(child, rect.left + x, rect.top + y);
    assert_eq!(at(x2, y2), HTMAXBUTTON as isize);
    assert_eq!(at(x, y), HTTRANSPARENT as isize);
    assert_eq!(at(band.right - 1, 0), HTTOP as isize);
    assert_eq!(at(wider.band.right - 1, 0), HTTOPRIGHT as isize);
  }

  // Like Tauri's resize strip (tauri-runtime-wry undecorated_resizing.rs): raises itself on its parent's WM_SIZE.
  unsafe extern "system" fn raise_on_size(
    parent: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    id: usize,
    sibling: usize,
  ) -> LRESULT {
    match msg {
      WM_SIZE => {
        let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
        let _ = unsafe { SetWindowPos(HWND(sibling as *mut c_void), Some(HWND_TOP), 0, 0, 0, 0, flags) };
      }
      WM_NCDESTROY => {
        let _ = unsafe { RemoveWindowSubclass(parent, Some(raise_on_size), id) };
      }
      _ => {}
    }
    unsafe { DefSubclassProc(parent, msg, wparam, lparam) }
  }

  #[test]
  fn the_overlay_stays_above_a_sibling_that_raises_itself_on_resize() {
    let window = test_window(WS_OVERLAPPEDWINDOW);
    let parent = window.0;
    let sibling = unsafe {
      CreateWindowExW(
        WINDOW_EX_STYLE::default(),
        w!("STATIC"),
        PCWSTR::null(),
        WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
        0,
        0,
        400,
        300,
        Some(parent),
        None,
        None,
        None,
      )
      .unwrap()
    };
    unsafe { SetWindowSubclass(parent, Some(raise_on_size), 1, sibling.0 as usize) }
      .ok()
      .unwrap();
    attach(parent, PLACE, recording_channel().0).unwrap();
    let child = unsafe { FindWindowExW(Some(parent), None, CLASS_NAME, WINDOW_NAME) }.unwrap();

    unsafe {
      SetWindowPos(parent, None, 0, 0, 600, 300, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE).unwrap();
    }
    assert_eq!(unsafe { GetTopWindow(Some(parent)) }.unwrap(), child);
  }

  #[test]
  fn a_press_in_the_band_goes_to_the_window_with_its_code_and_point() {
    let window = test_window(WS_OVERLAPPEDWINDOW);
    let parent = window.0;
    attach(parent, PLACE, recording_channel().0).unwrap();
    let child = unsafe { FindWindowExW(Some(parent), None, CLASS_NAME, WINDOW_NAME) }.unwrap();
    let (rect, Layout { band, button, .. }) = overlay_at(parent, child);

    for (msg, code, x) in [
      (WM_NCLBUTTONDOWN, HTTOP, band.right / 2),
      (WM_NCLBUTTONDOWN, HTTOPLEFT, 0),
      (WM_NCLBUTTONDOWN, HTTOPRIGHT, band.right - 1),
      (WM_NCLBUTTONDBLCLK, HTTOP, band.right / 2),
    ] {
      let point = packed(rect.left + x, rect.top);
      send(child, msg, code, point);
      assert_eq!(posted_to(parent, msg), Some((code as usize, point.0)));
      assert_eq!(posted_to(parent, msg), None);
    }

    send(child, WM_NCLBUTTONDOWN, HTMAXBUTTON, packed(rect.left + button.left, rect.top + button.top));
    assert_eq!(posted_to(parent, WM_NCLBUTTONDOWN), None);
    assert_eq!(unsafe { SendMessageW(child, WM_SETCURSOR, None, Some(LPARAM(HTTOP as isize))) }.0, 1);
  }

  #[test]
  fn a_maximised_window_gets_the_button_at_the_top_and_no_band() {
    let window = test_window(WS_OVERLAPPEDWINDOW | WS_MAXIMIZE);
    let parent = window.0;
    assert!(unsafe { IsZoomed(parent) }.as_bool());
    attach(parent, PLACE, recording_channel().0).unwrap();
    let child = unsafe { FindWindowExW(Some(parent), None, CLASS_NAME, WINDOW_NAME) }.unwrap();
    let (rect, Layout { band, button, .. }) = overlay_at(parent, child);
    assert_eq!((band.bottom, button.top), (0, 0));

    let at = |x: i32, y: i32| hit_test_at(child, rect.left + x, rect.top + y);
    assert_eq!(at(0, 0), HTTRANSPARENT as isize);
    assert_eq!(at(band.right / 2, 0), HTTRANSPARENT as isize);
    assert_eq!(at(band.right - 1, 0), HTTRANSPARENT as isize);
    assert_eq!(at(button.left, 0), HTMAXBUTTON as isize);
    let region = unsafe { CreateRectRgn(0, 0, 0, 0) };
    assert_ne!(unsafe { GetWindowRgn(child, region) }.0, 0);
    assert!(unsafe { PtInRegion(region, button.left, 0) }.as_bool());
    assert!(!unsafe { PtInRegion(region, 0, 0) }.as_bool());
    unsafe { DeleteObject(HGDIOBJ(region.0)).unwrap() };
  }
}
