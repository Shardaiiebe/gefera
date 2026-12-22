#[cfg(target_os = "android")]
mod print;
#[cfg(target_os = "android")]
mod system_bars;
#[cfg(windows)]
mod title_bar;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init());
  #[cfg(target_os = "android")]
  let builder = builder.plugin(system_bars::init()).plugin(print::init());
  #[cfg(windows)]
  let builder = builder.plugin(title_bar::init());
  builder
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
