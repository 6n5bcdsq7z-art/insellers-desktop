//! Package compatibility checks. Tauri still verifies the actual signed bytes.
use serde_json::Value;

pub fn deb_available(manifest: &Value) -> bool {
    let platforms = &manifest["platforms"];
    let item = &platforms["linux-x86_64-deb"];
    let Some(version) = manifest["version"].as_str() else {
        return false;
    };
    let Some(url) = item["url"].as_str() else {
        return false;
    };
    let Some(signature) = item["signature"].as_str() else {
        return false;
    };
    deb_package(version, url, signature)
}

pub fn deb_package(version: &str, url: &str, signature: &str) -> bool {
    !signature.trim().is_empty()
        && url == format!("https://vpn.insellers.su/app/desktop/v/{version}/INSELLERS-VPN.deb")
}

#[cfg(target_os = "macos")]
#[path = "mac_patch.rs"]
pub mod mac;
