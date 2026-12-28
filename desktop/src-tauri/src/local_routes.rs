//! Local policy only. The subscription, probes, settings bridge and telemetry
//! must never receive device exceptions or store a copy that outlives removal.
use serde_json::{json, Value};
use std::collections::BTreeSet;

pub const MAX_SITES: usize = 100;
pub const MAX_APPS: usize = 32;

pub fn domain(input: &str) -> Option<String> {
    let text = input.trim();
    if text.len() > 1024
        || text.chars().any(|c| {
            c.is_control()
                || c.is_whitespace()
                || "%/\\?#@:[]*".contains(c)
                || matches!(c, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{feff}')
        })
    {
        return None;
    }
    let url::Host::Domain(host) = url::Host::parse(text).ok()? else {
        return None;
    };
    let host = host.strip_suffix('.').unwrap_or(&host);
    // These are also checked via system TUN or HTTP_PORT (AWG).
    if host.len() > 253
        || !host.contains('.')
        || host.ends_with(".insellers.su")
        || matches!(
            host,
            "insellers.su"
                | "speed.cloudflare.com"
                | "proof.ovh.net"
                | "cp.cloudflare.com"
                | "connectivitycheck.gstatic.com"
        )
        || !host.split('.').all(|s| {
            (1..=63).contains(&s.len())
                && !s.starts_with('-')
                && !s.ends_with('-')
                && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
        })
        || !host
            .rsplit('.')
            .next()?
            .bytes()
            .any(|c| c.is_ascii_alphabetic())
    {
        return None;
    }
    Some(host.to_owned())
}

// The helper uses sing-box's exact, case-sensitive process_path. Never accept
// basenames, system-wide interpreters, app helpers, or user-writable temp paths.
pub fn eligible(path: &str, os: &str) -> bool {
    if path.len() > 512
        || path.chars().any(|c| {
            c.is_control()
                || "*?<>|\"".contains(c)
                || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
    {
        return false;
    }
    let s = path.to_ascii_lowercase();
    if s.contains("insellers") {
        return false;
    }
    let file = match os {
        "macos" => {
            let Some((app, file)) = s
                .strip_prefix("/applications/")
                .and_then(|s| s.split_once(".app/contents/macos/"))
            else {
                return false;
            };
            if app.is_empty() || app.contains(['/', '\\', ':']) || app != file {
                return false;
            }
            file
        }
        "windows" => {
            let Some(rel) = s
                .strip_prefix(r"c:\program files\")
                .or_else(|| s.strip_prefix(r"c:\program files (x86)\"))
            else {
                return false;
            };
            if rel.contains(['/', ':'])
                || rel.starts_with("common files\\")
                || rel.starts_with("windows")
                || rel
                    .split('\\')
                    .any(|p| p.is_empty() || p.ends_with(['.', ' ']))
            {
                return false;
            }
            let Some((folder, exe)) = rel.rsplit_once('\\') else {
                return false;
            };
            let Some(name) = exe.strip_suffix(".exe") else {
                return false;
            };
            if !folder.split('\\').any(|p| p == name) {
                return false;
            }
            name
        }
        _ => return false,
    };
    !file.is_empty()
        && !matches!(
            file,
            "java"
                | "javaw"
                | "node"
                | "electron"
                | "ruby"
                | "perl"
                | "bash"
                | "sh"
                | "pwsh"
                | "powershell"
                | "dotnet"
                | "terminal"
                | "cmd"
                | "xray"
                | "sing-box"
                | "wireproxy"
                | "ins-helper"
        )
        && !file.starts_with("python")
}

#[derive(Default)]
pub struct Routes {
    pub sites: BTreeSet<String>,
    pub apps: BTreeSet<String>,
}

impl Routes {
    pub fn parse(raw: &[u8], os: &str) -> Option<Self> {
        if raw.len() > 65536 {
            return None;
        }
        let v: Value = serde_json::from_slice(raw).ok()?;
        let sites: BTreeSet<String> = serde_json::from_value(v.get("sites")?.clone()).ok()?;
        let apps: BTreeSet<String> = serde_json::from_value(v.get("apps")?.clone()).ok()?;
        if sites.len() > MAX_SITES
            || apps.len() > MAX_APPS
            || !sites.iter().all(|s| domain(s).as_ref() == Some(s))
            || !apps.iter().all(|p| eligible(p, os))
        {
            return None;
        }
        Some(Self { sites, apps })
    }

    pub fn apply(&self, cfg: &mut Value) {
        if self.sites.is_empty() {
            return;
        }
        let Some(inbounds) = cfg["inbounds"].as_array() else {
            return;
        };
        let tags: Vec<String> = inbounds
            .iter()
            .filter_map(|i| {
                let tag = i["tag"].as_str()?;
                (i["listen"] == "127.0.0.1"
                    && matches!(tag, "socks-in" | "http-in" | "socks" | "http"))
                .then(|| tag.to_owned())
            })
            .collect();
        if tags.is_empty() {
            return;
        }
        let names: Vec<_> = self.sites.iter().map(|s| format!("full:{s}")).collect();
        let tag = "ins-device-direct";
        let Some(outbounds) = cfg["outbounds"].as_array() else {
            return;
        };
        if outbounds.is_empty() || outbounds.iter().any(|o| o["tag"] == tag) {
            return;
        }
        let Some(rules) = cfg.pointer("/routing/rules").and_then(Value::as_array) else {
            return;
        };
        // Preserve every explicit DNS, block, ad, service and built-in rule.
        // Only precede the subscription's final unconditional network default.
        let default = rules.last().is_some_and(|r| {
            r["type"] == "field"
                && r["network"] == "tcp,udp"
                && r.as_object().is_some_and(|m| m.len() == 3)
                && (r["balancerTag"].is_string()
                    || (r["outboundTag"].is_string()
                        && outbounds.iter().any(|o| {
                            o["tag"] == r["outboundTag"]
                                && o["protocol"]
                                    .as_str()
                                    .is_some_and(|p| !matches!(p, "dns" | "blackhole" | "freedom"))
                        })))
        });
        let index = rules.len() - usize::from(default);
        let rules = cfg
            .pointer_mut("/routing/rules")
            .and_then(Value::as_array_mut)
            .unwrap();
        rules.insert(index,json!({"type":"field","inboundTag":tags,"domain":names,"port":"80,443","outboundTag":tag}));
        cfg["outbounds"]
            .as_array_mut()
            .unwrap()
            .push(json!({"tag":tag, "protocol":"freedom"}));
    }
}

pub fn editor_url(u: &url::Url) -> bool {
    matches!(
        (u.scheme(), u.host_str()),
        ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
    ) && u.path() == "/routes.html"
        && u.port().is_none()
        && u.username().is_empty()
        && u.password().is_none()
        && u.query().is_none()
        && u.fragment().is_none()
}
