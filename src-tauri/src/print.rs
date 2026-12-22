use tauri::{
  Runtime,
  plugin::{Builder, TauriPlugin},
};

// The print_pdf command has no Rust handler, so Tauri passes it on to PrintPlugin.kt.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new("print")
    .setup(|_app, api| {
      api.register_android_plugin("com.shardaiiebe.gefera", "PrintPlugin")?;
      Ok(())
    })
    .build()
}
