fn main() {
    // Google Play requires 64-bit Android native libraries targeting API 35+ to align ELF LOAD
    // segments to 16 KB (2^14) so devices with 16 KB memory pages can load them.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android")
        && std::env::var("CARGO_CFG_TARGET_POINTER_WIDTH").as_deref() == Ok("64")
    {
        println!("cargo:rustc-cdylib-link-arg=-Wl,-z,max-page-size=16384");
    }
    tauri_build::build()
}
