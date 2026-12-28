// Exercise the real package matching and compression code without a Tauri build.
#[path = "../../src-tauri/src/mac_patch.rs"]
mod mac;
#[path = "../../src-tauri/src/update_package.rs"]
mod update_package;

use mac::*;
use serde_json::{json, Value};
use update_package::deb_available;

#[test]
fn deb_requires_its_own_versioned_package_and_signature() {
    let version = "1.0.193";
    let base = format!("https://vpn.insellers.su/app/desktop/v/{version}/INSELLERS-VPN");
    let mut manifest = json!({"version":version, "platforms":{
        "linux-x86_64":{"url": format!("{base}.AppImage"), "signature":"present"}
    }});
    assert!(!deb_available(&manifest));
    let target = "linux-x86_64-deb";
    manifest["platforms"][target] = manifest["platforms"]["linux-x86_64"].clone();
    assert!(!deb_available(&manifest));
    manifest["platforms"][target]["url"] = json!(format!("{base}.deb"));
    assert!(deb_available(&manifest));
    manifest["version"] = json!("1.0.194");
    assert!(!deb_available(&manifest));
    manifest["version"] = json!(version);
    manifest["platforms"][target]["signature"] = json!(" ");
    assert!(!deb_available(&manifest));
}

fn manifest(patch: &[u8], tar: &[u8], base: &[u8]) -> Value {
    json!({"version":"1.0.193","mac":{"tar_sig":"present","tar_sha256":sha256_hex(tar),
        "tar_size":tar.len(), "from":{"1.0.192":{"base_tar_sha256":sha256_hex(base),
        "url":"/app/desktop/v/1.0.193/delta/mac-from-1.0.192.zst","size":patch.len()}}}})
}

#[test]
fn exact_release_and_base_are_required_before_downloading() {
    let mut j = manifest(b"diff", b"new", b"old");
    let sha = sha256_hex(b"old");
    assert!(Patch::parse(&j, "1.0.194", "1.0.192", &sha).is_none());
    assert!(Patch::parse(&j, "1.0.193", "1.0.192", "different").is_none());
    assert!(Patch::parse(&j, "1.0.193", "1.0.192", &sha).is_some());
    j["mac"]["tar_size"] = json!(u64::MAX);
    assert!(Patch::parse(&j, "1.0.193", "1.0.192", &sha).is_none());
    j["mac"]["tar_size"] = json!(3);
    j["mac"]["from"]["1.0.192"]["url"] = json!("/other/path");
    assert!(Patch::parse(&j, "1.0.193", "1.0.192", &sha).is_none());
}

#[test]
fn real_zstd_prefix_and_bounded_result() {
    use std::io::Write;
    let base = include_bytes!("../../src-tauri/tray.png");
    let tar = [base.as_slice(), b"new"].concat();
    let mut encoder = zstd::stream::write::Encoder::with_ref_prefix(Vec::new(), 3, base).unwrap();
    encoder.write_all(&tar).unwrap();
    let diff = encoder.finish().unwrap();
    let mut j = manifest(&diff, &tar, base);
    let parse = |j: &Value| Patch::parse(j, "1.0.193", "1.0.192", &sha256_hex(base)).unwrap();
    let patch = parse(&j);
    assert_eq!(
        patch.path,
        "/app/desktop/v/1.0.193/delta/mac-from-1.0.192.zst"
    );
    assert_eq!(patch.signature, "present");
    assert_eq!(patch.restore(&diff, base).unwrap(), tar);
    assert!(patch.restore(&diff[1..], base).is_err());
    j["mac"]["tar_size"] = json!(tar.len() - 30);
    assert!(parse(&j).restore(&diff, base).is_err());
    j["mac"]["tar_size"] = json!(tar.len());
    j["mac"]["tar_sha256"] = json!(sha256_hex(base));
    assert!(parse(&j).restore(&diff, base).is_err());
}

#[test]
fn same_tar_different_gzip_must_fall_back_to_full_download() {
    use std::io::{Read, Write};
    let tar = include_bytes!("../../src-tauri/tray.png");
    let mut encoder = flate2::GzBuilder::new()
        .mtime(123)
        .write(Vec::new(), flate2::Compression::fast());
    encoder.write_all(tar).unwrap();
    let original = encoder.finish().unwrap();
    let mut decoded = Vec::new();
    flate2::read::GzDecoder::new(&original[..])
        .read_to_end(&mut decoded)
        .unwrap();
    assert_eq!(decoded, tar);
    assert!(verified_gzip(&decoded, |b| b == original).is_none());
    let exact = verified_gzip(&decoded, |_| true).unwrap();
    assert_eq!(verified_gzip(&decoded, |b| b == exact).unwrap(), exact);
}
