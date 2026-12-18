// Only tunnel outbounds. Do not include direct, DNS, API or carrier transports.
use serde_json::{json, Value};

pub fn enable(cfg: &mut Value, port: u16) {
    cfg["stats"] = json!({});
    if !cfg["policy"].is_object() { cfg["policy"] = json!({}); }
    if !cfg["policy"]["system"].is_object() { cfg["policy"]["system"] = json!({}); }
    cfg["policy"]["system"]["statsOutboundUplink"] = json!(true);
    cfg["policy"]["system"]["statsOutboundDownlink"] = json!(true);
    cfg["metrics"] = json!({"tag":"metrics","listen":format!("127.0.0.1:{port}")});
}

#[derive(Default)]
pub struct Session {
    previous: Option<(u64,u64)>,
    rx: u64,
    tx: u64,
}

impl Session {
    pub fn read(&mut self, data: &Value, path: &str) -> Option<(u64,u64)> {
        let map = data.pointer("/stats/outbound")?.as_object()?;
        let (mut rx,mut tx) = (0u64,0u64);
        let mut found = false;
        for (tag, row) in map {
            if tag != "proxy" && tag != "awg" && !tag.starts_with("srv:") && tag != path { continue; }
            rx = rx.checked_add(row["downlink"].as_u64()?)?;
            tx = tx.checked_add(row["uplink"].as_u64()?)?;
            found = true;
        }
        if !found { return None; }
        // Baseline excludes connection validation before this session.
        if let Some((old_rx,old_tx)) = self.previous {
            self.rx += rx.checked_sub(old_rx).unwrap_or(rx);
            self.tx += tx.checked_sub(old_tx).unwrap_or(tx);
        }
        self.previous = Some((rx,tx));
        Some((self.rx,self.tx))
    }
}
