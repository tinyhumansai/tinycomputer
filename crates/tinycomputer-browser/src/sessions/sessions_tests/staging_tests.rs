//! Tests for the folder a session stages its screenshots and downloads in.

use std::path::Path;

use tinycomputer_bus::browser::ScreenshotRequest;

use super::{open, scratch};
use crate::fake::Fake;

async fn staged_folder(name: &str) -> std::path::PathBuf {
    let fake = Fake::new();
    let (browser, id) = open(&fake, name).await;
    browser
        .screenshot(&id, ScreenshotRequest::default())
        .await
        .unwrap();
    let written = fake.last("screenshot")["path"].as_str().unwrap().to_owned();
    Path::new(&written).parent().unwrap().to_path_buf()
}

#[tokio::test]
async fn a_session_stages_in_a_folder_named_with_unguessable_bits() {
    let folder = staged_folder("staging-name").await;
    assert_eq!(folder.parent().unwrap(), scratch("staging-name"));
    let name = folder.file_name().unwrap().to_string_lossy().into_owned();
    let prefix = format!("tinycomputer-browser-{}-s-1-", std::process::id());
    let token = name.strip_prefix(&prefix).unwrap();
    assert_eq!(token.len(), 32);
    assert!(token.bytes().all(|byte| byte.is_ascii_hexdigit()));
}

#[tokio::test]
async fn two_browsers_never_share_a_session_folder() {
    let first = staged_folder("staging-twice").await;
    let second = staged_folder("staging-twice").await;
    assert_ne!(first, second);
}

#[tokio::test]
async fn a_folder_already_at_the_session_id_is_not_used() {
    let root = scratch("staging-occupied");
    std::fs::create_dir_all(root.join("s-1")).unwrap();
    let folder = staged_folder("staging-occupied").await;
    assert_ne!(folder, root.join("s-1"));
}

#[cfg(unix)]
#[tokio::test]
async fn the_session_folder_is_private_to_its_owner() {
    use std::os::unix::fs::PermissionsExt as _;
    let folder = staged_folder("staging-mode").await;
    let mode = std::fs::metadata(&folder).unwrap().permissions().mode();
    assert_eq!(mode & 0o777, 0o700);
}

#[test]
fn staging_refuses_a_folder_that_already_exists() {
    let path = scratch("staging-exists");
    let _ = std::fs::remove_dir_all(&path);
    std::fs::create_dir_all(&path).unwrap();
    assert!(super::super::private_dir(&path).is_err());
    let _ = std::fs::remove_dir_all(&path);
}
