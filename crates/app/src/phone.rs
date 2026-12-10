//! The vault's folder on a phone (docs/adr/0027-phones.md). On iOS it is kept out of iCloud and
//! device backups, and its files are unreadable while the phone is locked; the `backups` folder
//! beside it, which stage 3 fills with finished backups, is left for the system to back up. On
//! Android the app's own storage is private already, and the backup rules are in the manifest
//! (crates/app/mobile/android). A phone's own vault backs itself up into that folder
//! (docs/adr/0028-a-phones-own-vault.md).

use std::path::{Path, PathBuf};

/// Whether this build's own vault backs itself up where the phone's backup takes it.
pub const OWN_BACKUPS: bool = cfg!(mobile);

/// What the backups folder may hold in all: Android's own backup takes at most 25 MB of an app,
/// and drops all of it when there is more. iCloud has no such limit.
pub const BUDGET: Option<u64> = if cfg!(target_os = "android") {
    Some(24 * 1024 * 1024)
} else {
    None
};

/// The folder beside the vault's that the phone's own backup takes.
pub fn backups_folder(vault_dir: &Path) -> PathBuf {
    vault_dir.with_file_name("backups")
}

/// Keeps only the file name component of `name`, rejecting path separators, `.` / `..`, and
/// control characters.
#[cfg(any(target_os = "android", test))]
pub(crate) fn safe_file_name(name: &str, fallback: &str) -> String {
    let base = name
        .rsplit(['/', '\\'])
        .find(|part| !part.is_empty())
        .unwrap_or("")
        .trim();
    if base.is_empty() || base == "." || base == ".." || base.chars().any(char::is_control) {
        fallback.to_owned()
    } else {
        base.to_owned()
    }
}

/// Extracts a safe display file name from a `content://` or `file://` URI.
#[cfg(any(target_os = "android", test))]
pub(crate) fn display_name_from_url(url: &str, fallback: &str) -> String {
    let without_query = url.split(['?', '#']).next().unwrap_or(url);
    let decoded = percent_encoding::percent_decode_str(without_query).decode_utf8_lossy();
    let tail = decoded.rsplit(['/', ':']).find(|part| !part.is_empty()).unwrap_or("");
    safe_file_name(tail, fallback)
}

/// Reads at most `max_bytes` from `reader`, failing with `"too-large"` if it exceeds the limit.
#[cfg(any(target_os = "android", test))]
pub(crate) fn read_bounded<R: std::io::Read>(
    reader: R,
    max_bytes: u64,
    too_large_message: &str,
) -> crate::CommandResult<Vec<u8>> {
    use std::io::Read;
    let mut buf = Vec::new();
    reader
        .take(max_bytes.saturating_add(1))
        .read_to_end(&mut buf)
        .map_err(crate::file_error)?;
    if buf.len() as u64 > max_bytes {
        return Err(crate::CommandError::new("too-large", too_large_message));
    }
    Ok(buf)
}

/// Copies at most `max_bytes` from `reader` into `writer`, failing with `"too-large"` if exceeded.
#[cfg(any(target_os = "android", test))]
pub(crate) fn copy_bounded<R: std::io::Read, W: std::io::Write>(
    mut reader: R,
    writer: &mut W,
    max_bytes: u64,
    too_large_message: &str,
) -> crate::CommandResult<u64> {
    let mut total = 0u64;
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = reader.read(&mut buf).map_err(crate::file_error)?;
        if n == 0 {
            return Ok(total);
        }
        total = total.saturating_add(n as u64);
        if total > max_bytes {
            return Err(crate::CommandError::new("too-large", too_large_message));
        }
        writer.write_all(&buf[..n]).map_err(crate::file_error)?;
    }
}

/// Removes any previously staged picked files in `dir`.
#[cfg(any(target_os = "android", test))]
pub(crate) fn clean_staged_dir(dir: &Path) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Opens a `content://` destination chosen via Android's `ACTION_CREATE_DOCUMENT` picker for
/// writing. Tries `"wt"` (write + truncate) first for local storage providers, and falls back to
/// `"w"` for cloud `DocumentsProvider`s (such as Google Drive) that reject `"wt"`.
#[cfg(target_os = "android")]
fn open_picked_for_write(
    window: &tauri::WebviewWindow,
    picked: tauri_plugin_dialog::FilePath,
) -> std::io::Result<std::fs::File> {
    use tauri_plugin_fs::{FsExt, OpenOptions};

    let mut wt = OpenOptions::new();
    wt.write(true).truncate(true);
    match window.fs().open(picked.clone(), wt) {
        Ok(file) => Ok(file),
        Err(_) => {
            let mut w = OpenOptions::new();
            w.write(true);
            window.fs().open(picked, w)
        }
    }
}

/// Android: a backup saved where the person chose in the system's file picker, which hands back
/// a `content://` address rather than a path. Runs the blocking picker before locking the vault,
/// writes in the app's cache under a safe name, then copies there. Returns None if cancelled.
#[cfg(target_os = "android")]
pub fn back_up_to_picked(
    window: &tauri::WebviewWindow,
    state: &crate::AppState,
    suggested_name: &str,
) -> Result<Option<glaze_vault_core::LastBackup>, crate::CommandError> {
    use std::io::Write;
    use tauri::Manager;
    use tauri_plugin_dialog::{DialogExt, FilePath};

    let Some(picked) = window
        .dialog()
        .file()
        .set_file_name(suggested_name)
        .add_filter("Glaze Vault backup", &["application/octet-stream"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    if let FilePath::Path(path) = &picked {
        return crate::with_vault(state, |vault| vault.back_up(path).map(Some));
    }
    let cache = window.path().app_cache_dir().map_err(crate::file_error)?;
    std::fs::create_dir_all(&cache).map_err(crate::file_error)?;
    let safe_name = safe_file_name(suggested_name, "backup.gvbackup");
    let staged = cache.join(safe_name);
    let made = crate::with_vault(state, |vault| vault.back_up(&staged));
    let copied = made.as_ref().ok().map(|_| {
        open_picked_for_write(window, picked).and_then(|mut out| {
            std::io::copy(&mut std::fs::File::open(&staged)?, &mut out)?;
            out.flush()
        })
    });
    let _ = std::fs::remove_file(&staged);
    let last = made?;
    copied.transpose().map_err(crate::file_error)?;
    Ok(Some(last))
}

/// Android: opens a file picker and reads up to `max_bytes` from either a filesystem path or a
/// `content://` address. Returns `(display_name, bytes)`, or None if cancelled.
#[cfg(target_os = "android")]
pub fn read_picked_bytes(
    window: &tauri::WebviewWindow,
    title: &str,
    _kind: &str,
    _extensions: &[&str],
    max_bytes: u64,
    too_large_message: &str,
) -> crate::CommandResult<Option<(String, Vec<u8>)>> {
    use tauri_plugin_dialog::{DialogExt, FilePath};
    use tauri_plugin_fs::{FsExt, OpenOptions};

    // Omit `.add_filter(...)` on Android: `DialogPlugin` maps known extensions via `MimeTypeMap`
    // into `Intent.EXTRA_MIME_TYPES` and silently drops custom ceramic extensions (`.glz`, `.mat`,
    // `.rcx`), which greys those files out in Android's `DocumentsUI` picker. Leaving filters empty
    // sets `intent.type = "*/*"` so every import format is selectable.
    let Some(picked) = window.dialog().file().set_title(title).blocking_pick_file() else {
        return Ok(None);
    };
    if let FilePath::Path(path) = &picked {
        if std::fs::metadata(path).map_err(crate::file_error)?.len() > max_bytes {
            return Err(crate::CommandError::new("too-large", too_large_message));
        }
        let bytes = std::fs::read(path).map_err(crate::file_error)?;
        return Ok(Some((crate::dialogs::file_name(path), bytes)));
    }
    let name = match &picked {
        FilePath::Url(url) => display_name_from_url(url.as_str(), "selected file"),
        FilePath::Path(_) => unreachable!(),
    };
    let mut options = OpenOptions::new();
    options.read(true);
    let file = window.fs().open(picked, options).map_err(crate::file_error)?;
    let bytes = read_bounded(file, max_bytes, too_large_message)?;
    Ok(Some((name, bytes)))
}

/// Android: opens a file picker for a backup file and, when given a `content://` address, streams
/// it into `app_cache_dir()/picked-backup/` so SQLite / backup inspection can open it by path.
#[cfg(target_os = "android")]
pub fn stage_picked_backup(
    window: &tauri::WebviewWindow,
    title: &str,
    kind: &str,
    extensions: &[&str],
) -> crate::CommandResult<Option<(PathBuf, String)>> {
    use tauri::Manager;
    use tauri_plugin_dialog::{DialogExt, FilePath};
    use tauri_plugin_fs::{FsExt, OpenOptions};

    const MAX_BACKUP_BYTES: u64 = 1024 * 1024 * 1024;
    let Some(picked) = window
        .dialog()
        .file()
        .set_title(title)
        .add_filter(kind, extensions)
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    if let FilePath::Path(path) = &picked {
        return Ok(Some((path.clone(), crate::dialogs::file_name(path))));
    }
    let name = match &picked {
        FilePath::Url(url) => display_name_from_url(url.as_str(), "backup.gvbackup"),
        FilePath::Path(_) => unreachable!(),
    };
    let staged_dir = window
        .path()
        .app_cache_dir()
        .map_err(crate::file_error)?
        .join("picked-backup");
    clean_staged_dir(&staged_dir);
    std::fs::create_dir_all(&staged_dir).map_err(crate::file_error)?;
    let staged = staged_dir.join(format!("{}.gvbackup", uuid::Uuid::new_v4()));
    let mut options = OpenOptions::new();
    options.read(true);
    let src = window.fs().open(picked, options).map_err(crate::file_error)?;
    let mut dst = std::fs::File::create(&staged).map_err(crate::file_error)?;
    if let Err(err) = copy_bounded(src, &mut dst, MAX_BACKUP_BYTES, "That backup file is too large.") {
        let _ = std::fs::remove_file(&staged);
        return Err(err);
    }
    Ok(Some((staged, name)))
}

/// Android: `bytes` written where the person chose in the system's file picker, whose answer is
/// usually a `content://` address. The picker does not say the name chosen, so the suggested one
/// is returned. None if the person cancelled.
#[cfg(target_os = "android")]
pub fn write_to_picked(
    window: &tauri::WebviewWindow,
    suggested_name: &str,
    kind: &str,
    extension: &str,
    bytes: &[u8],
) -> Result<Option<String>, crate::CommandError> {
    use std::io::Write;
    use tauri_plugin_dialog::{DialogExt, FilePath};

    let mime = match extension {
        "pdf" => "application/pdf",
        "csv" => "text/csv",
        "json" => "application/json",
        "xml" => "text/xml",
        _ => "application/octet-stream",
    };
    let Some(picked) = window
        .dialog()
        .file()
        .set_file_name(suggested_name)
        .add_filter(kind, &[mime])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    if let FilePath::Path(path) = &picked {
        std::fs::write(path, bytes).map_err(crate::file_error)?;
    } else {
        open_picked_for_write(window, picked)
            .and_then(|mut out| {
                out.write_all(bytes)?;
                out.flush()
            })
            .map_err(crate::file_error)?;
    }
    Ok(Some(suggested_name.to_owned()))
}

/// Run once at start, before the vault is opened.
#[cfg(target_os = "ios")]
pub fn prepare(dir: &Path) {
    if let Err(error) = std::fs::create_dir_all(dir) {
        eprintln!("The vault's folder could not be made: {error}");
        return;
    }
    if let Err(error) = ios::keep_out_of_backups(dir) {
        eprintln!("The vault's folder could not be kept out of backups: {error}");
    }
    // New files take their folder's protection, so this is for files from before.
    protect_all(dir);
}

#[cfg(not(target_os = "ios"))]
pub fn prepare(_dir: &Path) {}

#[cfg(target_os = "ios")]
fn protect_all(path: &Path) {
    if let Err(error) = ios::protect(path) {
        eprintln!("{} could not be protected: {error}", path.display());
    }
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            protect_all(&entry.path());
        }
    }
}

#[cfg(target_os = "ios")]
mod ios {
    use objc2_foundation::{
        NSDictionary, NSFileManager, NSFileProtectionComplete, NSFileProtectionKey, NSNumber, NSString, NSURL,
        NSURLIsExcludedFromBackupKey,
    };
    use std::path::Path;

    /// Marks the folder, and so everything in it, as not for iCloud or device backups.
    pub fn keep_out_of_backups(dir: &Path) -> Result<(), String> {
        let url = NSURL::fileURLWithPath_isDirectory(&NSString::from_str(&dir.to_string_lossy()), true);
        let yes = NSNumber::numberWithBool(true);
        // SAFETY: the backup key takes an NSNumber holding a bool.
        unsafe { url.setResourceValue_forKey_error(Some(&yes), NSURLIsExcludedFromBackupKey) }
            .map_err(|error| error.localizedDescription().to_string())
    }

    /// Makes the file or folder unreadable while the phone is locked.
    pub fn protect(path: &Path) -> Result<(), String> {
        // SAFETY: the protection key takes one of the NSFileProtectionType strings.
        let attributes =
            unsafe { NSDictionary::from_slices(&[NSFileProtectionKey], &[NSFileProtectionComplete.as_ref()]) };
        let path = NSString::from_str(&path.to_string_lossy());
        // SAFETY: the attributes are a file attribute key and its value's type.
        unsafe { NSFileManager::defaultManager().setAttributes_ofItemAtPath_error(&attributes, &path) }
            .map_err(|error| error.localizedDescription().to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn safe_file_name_strips_paths_and_rejects_traversal() {
        assert_eq!(safe_file_name("studio.gvbackup", "fallback"), "studio.gvbackup");
        assert_eq!(safe_file_name("../dir/studio.gvbackup", "fallback"), "studio.gvbackup");
        assert_eq!(safe_file_name("C:\\temp\\recipes.json", "fallback"), "recipes.json");
        assert_eq!(safe_file_name("..", "fallback"), "fallback");
        assert_eq!(safe_file_name(".", "fallback"), "fallback");
        assert_eq!(safe_file_name("", "fallback"), "fallback");
        assert_eq!(safe_file_name("bad\nname.txt", "fallback"), "fallback");
    }

    #[test]
    fn display_name_from_url_decodes_saf_and_plain_uris() {
        assert_eq!(
            display_name_from_url(
                "content://com.android.externalstorage.documents/document/primary%3ADownloads%2Fstudio%20vault.gvbackup",
                "backup.gvbackup"
            ),
            "studio vault.gvbackup"
        );
        assert_eq!(
            display_name_from_url(
                "content://com.android.externalstorage.documents/document/primary%3Arecipes.json?foo=1",
                "selected file"
            ),
            "recipes.json"
        );
        assert_eq!(
            display_name_from_url("content://org.example.provider/", "backup.gvbackup"),
            "org.example.provider"
        );
        assert_eq!(display_name_from_url("", "backup.gvbackup"), "backup.gvbackup");
    }

    #[test]
    fn read_bounded_enforces_size_limit() {
        assert_eq!(read_bounded(Cursor::new(b"abc"), 3, "too big").unwrap(), b"abc");
        let err = read_bounded(Cursor::new(b"abcd"), 3, "too big").unwrap_err();
        assert_eq!(err.code, "too-large");
        assert_eq!(err.message, "too big");
    }

    #[test]
    fn copy_bounded_streams_and_enforces_limit() {
        let mut out = Vec::new();
        assert_eq!(copy_bounded(Cursor::new(b"hello"), &mut out, 5, "too big").unwrap(), 5);
        assert_eq!(out, b"hello");

        let mut out2 = Vec::new();
        let err = copy_bounded(Cursor::new(b"hello!"), &mut out2, 5, "too big").unwrap_err();
        assert_eq!(err.code, "too-large");
    }

    #[test]
    fn clean_staged_dir_removes_files() {
        let dir = tempfile::tempdir().unwrap();
        let f1 = dir.path().join("a.gvbackup");
        std::fs::write(&f1, b"123").unwrap();
        clean_staged_dir(dir.path());
        assert!(!f1.exists());
    }
}
