use tauri::{
  Runtime,
  plugin::{Builder, TauriPlugin},
};

// The set_theme command has no Rust handler, so Tauri passes it on to SystemBarsPlugin.kt.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new("system-bars")
    .setup(|_app, api| {
      api.register_android_plugin("com.shardaiiebe.gefera", "SystemBarsPlugin")?;
      Ok(())
    })
    .build()
}
