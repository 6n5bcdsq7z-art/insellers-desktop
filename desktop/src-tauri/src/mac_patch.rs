use serde_json::Value;
use std::io::Read;

// Compressed uploads are capped at 200 MiB by the release API.
const MAX_PATCH: u64 = 200 * 1024 * 1024;
pub const MAX_TAR: u64 = 1024 * 1024 * 1024;

pub fn sha256_hex(data: &[u8]) -> String {
    ring::digest::digest(&ring::digest::SHA256, data)
        .as_ref()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

pub struct Patch {
    pub path: String,
    pub signature: String,
    size: u64,
    tar_size: u64,
    tar_sha256: String,
}

impl Patch {
    pub fn parse(json: &Value, target: &str, base: &str, base_sha: &str) -> Option<Self> {
        let mac = &json["mac"];
        let entry = &mac["from"][base];
        let path = format!("/app/desktop/v/{target}/delta/mac-from-{base}.zst");
        let size = entry["size"].as_u64()?;
        let tar_size = mac["tar_size"].as_u64()?;
        let sha = mac["tar_sha256"].as_str()?;
        let signature = mac["tar_sig"].as_str()?;
        if json["version"].as_str()? != target
            || entry["url"].as_str()? != path
            || entry["base_tar_sha256"].as_str()? != base_sha
            || signature.trim().is_empty()
            || !(1..=MAX_PATCH).contains(&size)
            || !(1..=MAX_TAR).contains(&tar_size)
            || sha.len() != 64
            || !sha.bytes().all(|c| c.is_ascii_hexdigit())
        {
            return None;
        }
        Some(Self {
            path,
            signature: signature.into(),
            size,
            tar_size,
            tar_sha256: sha.into(),
        })
    }

    pub fn restore(&self, patch: &[u8], base: &[u8]) -> Result<Vec<u8>, String> {
        if patch.len() as u64 != self.size {
            return Err("patch length".into());
        }
        let mut decoder =
            zstd::stream::read::Decoder::with_ref_prefix(patch, base).map_err(|e| e.to_string())?;
        decoder.window_log_max(31).map_err(|e| e.to_string())?;
        let mut tar = Vec::new();
        decoder
            .take(self.tar_size + 1)
            .read_to_end(&mut tar)
            .map_err(|e| e.to_string())?;
        if tar.len() as u64 != self.tar_size || sha256_hex(&tar) != self.tar_sha256 {
            return Err("tar length or digest".into());
        }
        Ok(tar)
    }
}

// The .tar and .tar.gz signatures cover different bytes. A different gzip
// encoder can produce a valid tar but not the exact signed package.
pub fn verified_gzip(tar: &[u8], matches_package: impl FnOnce(&[u8]) -> bool) -> Option<Vec<u8>> {
    use std::io::Write;
    let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
    gz.write_all(tar).ok()?;
    let tgz = gz.finish().ok()?;
    matches_package(&tgz).then_some(tgz)
}
