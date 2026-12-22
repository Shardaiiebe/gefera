fn main() {
  // tauri-build embeds this icon in the exe but doesn't watch it for changes.
  println!("cargo:rerun-if-changed=icons/icon.ico");
  let print = tauri_build::InlinedPlugin::new().commands(&["print_pdf"]);
  let system_bars = tauri_build::InlinedPlugin::new().commands(&["set_theme"]);
  let title_bar = tauri_build::InlinedPlugin::new().commands(&["set_maximize_button"]);
  tauri_build::try_build(
    tauri_build::Attributes::new()
      .plugin("print", print)
      .plugin("system-bars", system_bars)
      .plugin("title-bar", title_bar),
  )
  .expect("failed to run tauri-build");
}
