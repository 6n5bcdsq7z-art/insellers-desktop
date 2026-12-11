//! Загрузка обновления (26.09 ночь, владелец: «обновление не должно мешать человеку ни секунды»).
//! - Одна загрузка за раз: повторный запрос (кнопка, перезагрузка страницы, автопроверка) не начинает новую, а показывает
//!   прогресс текущей. 26.09 у владельца шли три загрузки сразу, полоса прыгала 52% -> 3% -> 52%, сеть легла.
//! - Напрямую с нашего сервера; медленно (< 500 КБ/с) или обрыв - через туннель (вход проверки ядра). VPN при загрузке не трогаем.
//! - 40% канала - только когда кроме нас идёт заметный трафик; в простое - полная скорость; медленно напрямую - туннель.
//! - Докачка при обрыве (Range), до 30 попыток.
//! - Подпись проверяем так же, как плагин обновлений (minisign, ключ из tauri.conf.json), и только потом ставим.
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

pub static BUSY: AtomicBool = AtomicBool::new(false);
pub static PCT: AtomicU64 = AtomicU64::new(0);

/// Событие загрузки для страницы. Процент страница вычисляет сама из `received/total`
/// (`progress::percent`), когда полный размер известен; иначе показывает счётчик байтов.
#[derive(Debug, Clone, Copy)]
pub enum DownloadEvent {
    Waiting { attempt: u32, via_tunnel: bool },
    Bytes { received: u64, total: Option<u64> },
    Finished { received: u64 },
}

/// Машина честных стадий обновления: wait -> download -> verify -> install -> install_success.
/// 2026-12-10 (Mac: экран висел на «0%», до первого байта не было понятно, что происходит):
/// до первого байта - «Ожидаем ответа»; процент - только при известном размере; иначе - байты.
/// После ошибки «успешные» стадии гасятся до новой попытки (`wait`).
pub mod progress {
    use serde_json::{json, Value};

    /// Процент при известном полном размере: 0..99 во время загрузки (100 - только после проверки).
    pub fn percent(received: u64, total: Option<u64>) -> Option<u64> {
        total.filter(|t| *t > 0).map(|t| (received.saturating_mul(100) / t).min(99))
    }

    /// Полезная нагрузка события `ins:update-progress` для страницы.
    #[derive(Debug, Clone, PartialEq)]
    pub struct Progress {
        pub stage: &'static str,
        pub pct: Option<u64>,
        pub bytes: Option<u64>,
        pub total: Option<u64>,
        pub msg: Option<String>,
    }

    impl Progress {
        pub fn new(stage: &'static str) -> Self {
            Self { stage, pct: None, bytes: None, total: None, msg: None }
        }
        pub fn with_msg(mut self, m: impl Into<String>) -> Self { self.msg = Some(m.into()); self }
        pub fn with_pct(mut self, p: Option<u64>) -> Self { self.pct = p; self }
        pub fn with_bytes(mut self, b: u64, t: Option<u64>) -> Self { self.bytes = Some(b); self.total = t; self }
        pub fn to_json(&self) -> Value {
            json!({"stage": self.stage, "pct": self.pct, "bytes": self.bytes, "total": self.total, "msg": self.msg})
        }
    }

    #[derive(Debug, Clone)]
    pub struct UpdateUi {
        pub stage: &'static str,
        pub received: u64,
        pub total: Option<u64>,
        pub error: Option<String>,
        failed: bool,
    }

    impl UpdateUi {
        pub fn new() -> Self {
            Self { stage: "idle", received: 0, total: None, error: None, failed: false }
        }

        /// Начало или повтор попытки. attempt - номер (0 = первая), via_tunnel - докачка через вход проверки ядра.
        pub fn wait(&mut self, attempt: u32, via_tunnel: bool, received: u64) -> Progress {
            self.failed = false;
            self.stage = "wait";
            self.received = self.received.max(received);
            let base = if attempt == 0 { "Ожидаем ответа…".to_string() }
                       else { format!("Ожидаем ответа… (попытка {})", attempt + 1) };
            let msg = if via_tunnel { format!("{base} через туннель") } else { base };
            Progress::new("wait").with_msg(msg).with_bytes(self.received, self.total)
        }

        /// Получены байты. Процент выдаётся только при известном размере, счётчик не откатывается.
        pub fn download(&mut self, received: u64, total: Option<u64>) -> Progress {
            if self.failed { return self.repeat_error(); }
            self.stage = "download";
            self.received = self.received.max(received);
            if total.is_some() { self.total = total; }
            let pct = percent(self.received, self.total);
            Progress::new("download").with_pct(pct).with_bytes(self.received, self.total)
        }

        /// Проверка подписи. checked=true - подпись уже проверена внутри дельта-обновления.
        pub fn verify(&mut self, checked: bool) -> Progress {
            if self.failed { return self.repeat_error(); }
            self.stage = "verify";
            let msg = if checked { "Подпись проверена" } else { "Проверяем подпись…" };
            Progress::new("verify").with_msg(msg)
        }

        pub fn install(&mut self, bytes: u64) -> Progress {
            if self.failed { return self.repeat_error(); }
            self.stage = "install";
            Progress::new("install").with_msg("Устанавливаем…").with_bytes(bytes, self.total)
        }

        pub fn installed(&mut self) -> Progress {
            if self.failed { return self.repeat_error(); }
            self.stage = "install_success";
            Progress::new("install_success").with_msg("Обновлено")
        }

        /// Честная ошибка с причиной; причина запоминается до следующего `wait`.
        pub fn error(&mut self, msg: &str) -> Progress {
            if self.error.is_none() { self.error = Some(msg.chars().take(240).collect()); }
            self.failed = true;
            self.stage = "error";
            self.repeat_error()
        }

        /// Служебное сообщение без смены стадии (например, «Загрузка уже идёт» при повторном нажатии).
        pub fn note(&mut self, msg: &str) -> Progress {
            let stage = if self.stage == "idle" { "wait" } else { self.stage };
            Progress::new(stage).with_msg(msg)
        }

        fn repeat_error(&self) -> Progress {
            Progress::new("error").with_msg(self.error.clone().unwrap_or_else(|| "Ошибка обновления".into()))
        }
    }
}

pub struct BusyGuard;
impl Drop for BusyGuard {
    fn drop(&mut self) { BUSY.store(false, Ordering::SeqCst); PCT.store(0, Ordering::SeqCst); }
}

async fn sleep_ms(ms: u64) {
    tauri::async_runtime::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms))).await.ok();
}

fn client(via_tunnel: bool) -> Result<reqwest::Client, String> {
    let b = reqwest::Client::builder()
        .user_agent(format!("InsellersVPN/desktop-{} updater", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .read_timeout(Duration::from_secs(20));
    // «через туннель» = вход проверки ядра (probe-in -> балансировщик): обычный http-вход отправляет адрес нашего сервера
    // (vpn.insellers.su = IP сервера) напрямую, мимо туннеля
    // 01.10 (владелец: Mac не качал обновление 30.09-01.10): при AmneziaWG входа проверки Xray (PROBE_PORT) нет - все попытки «через
    // туннель» мгновенно получали отказ и через 15 с «error sending request». При AWG - общий вход (как у замеров probe.rs speed).
    let port = if crate::vpn::cur_path() == "awg" { crate::vpn::HTTP_PORT } else { crate::vpn::PROBE_PORT };
    let b = if via_tunnel {
        b.proxy(reqwest::Proxy::all(format!("http://127.0.0.1:{port}")).map_err(|e| e.to_string())?)
    } else { b.no_proxy() };
    b.build().map_err(|e| e.to_string())
}

/// Сколько байт пришло по физическим интерфейсам (без loopback и туннелей) с прошлого вызова.
pub(crate) fn phys_rx(nets: &mut sysinfo::Networks) -> u64 {
    nets.refresh();
    nets.iter().filter(|(n, _)| {
        let n = n.to_lowercase();
        !(n.starts_with("lo") || n.contains("loopback") || n.contains("tun") || n.starts_with("wg") || n.contains("insellers") || n.starts_with("ifb"))
    }).map(|(_, d)| d.received()).sum()
}

/// Скачать файл обновления. `progress` получает события: ожидание ответа перед каждым запросом,
/// полученные байты (процент считает страница из `received/total`, если размер известен) и завершение.
/// 26.09 ночь (владелец): полная скорость, пока человек сетью не пользуется; 40% канала - только когда кроме нас идёт заметный
/// трафик (> 50 КБ/с по физическим интерфейсам). Напрямую медленнее ~500 КБ/с (замер за первые 6 с) или обрыв - сразу через
/// туннель (если VPN включён), с докачкой с того же места. Цель - ~100 МБ за 1-2 минуты.
pub async fn fetch(url: &str, tunnel_ok: bool, mut progress: impl FnMut(DownloadEvent)) -> Result<Vec<u8>, String> {
    let mut buf: Vec<u8> = Vec::new();
    let mut total: Option<u64> = None;
    let mut via_tunnel = false;
    let mut cap: f64 = 0.0;                  // байт/с без ограничения (лучшее измеренное)
    let mut last_err = String::new();
    let mut nets = sysinfo::Networks::new_with_refreshed_list();
    // 30.09 (владелец: Mac «Обновить» - 0%, «ещё раз» - снова 0%): 30 с без единого байта - ошибка, а не 30 попыток по 30 с молча;
    // BusyGuard снимет BUSY, страница получит 'error', следующее нажатие начнёт новую загрузку
    let mut last_byte = Instant::now();
    let mut tunnel_errs = 0u32;              // 01.10: туннель не отвечает 3 раза подряд - назад к прямой загрузке (и не пробуем туннель снова)
    let mut tunnel_ok = tunnel_ok;
    for attempt in 0..30u32 {
        if last_byte.elapsed() >= Duration::from_secs(30) {
            return Err(format!("нет данных 30 с{}", if last_err.is_empty() { String::new() } else { format!(" ({last_err})") }));
        }
        if attempt > 0 { sleep_ms(if via_tunnel { 500 } else { 1500 }).await; }
        let c = client(via_tunnel)?;
        let mut req = c.get(url).header("Accept", "application/octet-stream");
        if !buf.is_empty() { req = req.header("Range", format!("bytes={}-", buf.len())); }
        progress(DownloadEvent::Waiting { attempt, via_tunnel });
        let mut resp = match req.send().await {
            Ok(r) => r,
            Err(e) => {
                last_err = e.to_string();
                if via_tunnel {
                    tunnel_errs += 1;
                    if tunnel_errs >= 3 {
                        via_tunnel = false; tunnel_ok = false;
                        crate::remote_log("update.tunnel_fail", serde_json::json!({"err": last_err.chars().take(120).collect::<String>(), "have": buf.len(), "path": crate::vpn::cur_path()}));
                    }
                } else if tunnel_ok { via_tunnel = true; crate::remote_log("update.via_tunnel", serde_json::json!({"why": "connect", "have": buf.len()})); }
                continue;
            }
        };
        let st = resp.status().as_u16();
        if via_tunnel { tunnel_errs = 0; }
        if st == 200 && !buf.is_empty() { buf.clear(); }
        if st != 200 && st != 206 { last_err = format!("HTTP {st}"); continue; }
        if total.is_none() || st == 200 {
            total = resp.content_length().map(|l| l + buf.len() as u64);
        }
        let t0 = Instant::now();
        let start_len = buf.len();
        let _ = phys_rx(&mut nets);
        let (mut win_t, mut win_ours) = (Instant::now(), 0u64);
        let mut busy = false;
        let mut slow = false;
        loop {
            match resp.chunk().await {
                Ok(Some(ch)) => {
                    last_byte = Instant::now();
                    buf.extend_from_slice(&ch);
                    win_ours += ch.len() as u64;
                    if let Some(t) = total { if t > 0 {
                        let p = (buf.len() as u64 * 100 / t).min(99);
                        if p != PCT.load(Ordering::SeqCst) { PCT.store(p, Ordering::SeqCst); }
                    } }
                    progress(DownloadEvent::Bytes { received: buf.len() as u64, total });
                    let el = t0.elapsed().as_secs_f64();
                    let got = (buf.len() - start_len) as f64;
                    // раз в секунду: наша скорость и чужой трафик
                    let wdt = win_t.elapsed().as_secs_f64();
                    if wdt >= 1.0 {
                        let all = phys_rx(&mut nets) as f64;
                        let ours = win_ours as f64;
                        let other = ((all - ours) / wdt).max(0.0);
                        if !busy { cap = cap.max(ours / wdt); }
                        busy = other > 50_000.0;
                        win_t = Instant::now(); win_ours = 0;
                    }
                    if !via_tunnel && tunnel_ok && el >= 6.0 && got / el < 500_000.0 && !busy {
                        slow = true;              // напрямую медленно - пробуем туннель
                        break;
                    }
                    if busy && cap > 0.0 {
                        let rate = (cap * 0.4).max(64.0 * 1024.0);
                        let need = win_ours as f64 / rate;
                        let wel = win_t.elapsed().as_secs_f64();
                        if need > wel { sleep_ms(((need - wel) * 1000.0) as u64).await; }
                    }
                }
                Ok(None) => {
                    if total.map(|t| buf.len() as u64 >= t).unwrap_or(true) {
                        progress(DownloadEvent::Finished { received: buf.len() as u64 });
                        return Ok(buf);
                    }
                    last_err = "оборвалось".into();
                    break;
                }
                Err(e) => { last_err = e.to_string(); break; }
            }
        }
        if slow {
            via_tunnel = true;
            crate::remote_log("update.via_tunnel", serde_json::json!({"why": "slow", "kbs": (buf.len() - start_len) as u64 / 1024 / 6, "have": buf.len()}));
            continue;
        }
        if !via_tunnel && tunnel_ok { via_tunnel = true; }   // обрыв напрямую - докачиваем через туннель
        crate::remote_log("update.resume", serde_json::json!({"have": buf.len(), "err": last_err, "tunnel": via_tunnel}));
    }
    Err(format!("Не удалось скачать обновление: {last_err}"))
}

/// Подпись minisign (как в tauri-plugin-updater): ключ и подпись - base64 от текстового minisign.
pub fn verify(data: &[u8], sig_b64: &str, pub_b64: &str) -> Result<(), String> {
    use base64::Engine;
    let dec = |s: &str| base64::engine::general_purpose::STANDARD.decode(s.trim()).map_err(|e| e.to_string())
        .and_then(|v| String::from_utf8(v).map_err(|e| e.to_string()));
    let pk = minisign_verify::PublicKey::decode(&dec(pub_b64)?).map_err(|e| e.to_string())?;
    let sig = minisign_verify::Signature::decode(&dec(sig_b64)?).map_err(|e| e.to_string())?;
    pk.verify(data, &sig, true).map_err(|e| format!("подпись не сошлась: {e}"))
}

/// 27.09 (владелец, п.17): дельта-обновления Mac. Полный пакет .app.tar.gz ~68 МБ, патч от прошлой версии ~1.7 МБ.
/// База - РАСПАКОВАННЫЙ .app.tar установленной версии (сохраняем после каждой установки, zstd). Патч (zstd --patch-from,
/// строит сервер insellers-desktop-deltas) + база -> новый .app.tar -> проверка подписи minisign ЭТОГО tar (CI подписывает его
/// тем же ключом Tauri, подпись - в delta.json) -> gzip -> установка плагином. Нет базы / патча / подпись не сошлась - None,
/// и обновление идёт полным пакетом, как раньше.
#[cfg(target_os = "macos")]
pub mod delta {
    use std::io::{Read, Write};

    const BASE_FILE: &str = "update-base.tar.zst";
    const BASE_META: &str = "update-base.json";

    fn sha256_hex(data: &[u8]) -> String {
        ring::digest::digest(&ring::digest::SHA256, data).as_ref().iter().map(|b| format!("{b:02x}")).collect()
    }

    /// Сохранить базу для следующего обновления: распакованный tar (из только что проверенного пакета).
    pub fn save_base_tar(tar: &[u8], version: &str) -> Result<(), String> {
        let (Some(f), Some(m)) = (crate::data_path(BASE_FILE), crate::data_path(BASE_META)) else { return Err("no data dir".into()) };
        let z = zstd::bulk::compress(tar, 3).map_err(|e| e.to_string())?;
        let tmp = f.with_extension("tmp");
        std::fs::write(&tmp, &z).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, &f).map_err(|e| e.to_string())?;
        let meta = serde_json::json!({"version": version, "tar_sha256": sha256_hex(tar), "tar_size": tar.len()});
        std::fs::write(&m, meta.to_string()).map_err(|e| e.to_string())
    }

    /// База из полного пакета (.app.tar.gz) после его проверки.
    pub fn save_base_from_tgz(tgz: &[u8], version: &str) -> Result<(), String> {
        let mut tar = Vec::with_capacity(tgz.len() * 3);
        flate2::read::GzDecoder::new(tgz).read_to_end(&mut tar).map_err(|e| e.to_string())?;
        save_base_tar(&tar, version)
    }

    fn load_base() -> Option<(String, String, Vec<u8>)> {
        let meta: serde_json::Value = serde_json::from_slice(&std::fs::read(crate::data_path(BASE_META)?).ok()?).ok()?;
        let z = std::fs::read(crate::data_path(BASE_FILE)?).ok()?;
        let size = meta["tar_size"].as_u64()? as usize;
        let tar = zstd::bulk::decompress(&z, size + 1).ok()?;
        let sha = meta["tar_sha256"].as_str()?.to_string();
        if sha256_hex(&tar) != sha { return None; }
        Some((meta["version"].as_str()?.to_string(), sha, tar))
    }

    /// Готовый к установке .app.tar.gz, собранный из базы и патча (подпись проверена), или None - качать полный.
    pub async fn try_update(download_url: &str, pubkey: &str, tunnel_ok: bool, progress: impl FnMut(super::DownloadEvent)) -> Option<Vec<u8>> {
        let t0 = std::time::Instant::now();
        let (base_ver, base_sha, base_tar) = tauri::async_runtime::spawn_blocking(load_base).await.ok()??;
        let dir = download_url.rsplit_once('/')?.0;
        let c = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build().ok()?;
        let dj: serde_json::Value = c.get(format!("{dir}/delta.json")).send().await.ok()?.json().await.ok()?;
        let mac = &dj["mac"];
        let ent = &mac["from"][base_ver.as_str()];
        if ent["base_tar_sha256"].as_str() != Some(base_sha.as_str()) {
            crate::remote_log("update.delta_skip", serde_json::json!({"base": base_ver, "why": "no patch for base"}));
            return None;
        }
        let (sig, want_size) = (mac["tar_sig"].as_str()?.to_string(), mac["tar_size"].as_u64()? as usize);
        let url = format!("{}{}", crate::BASE, ent["url"].as_str()?);
        let patch = match super::fetch(&url, tunnel_ok, progress).await {
            Ok(p) => p,
            Err(e) => { crate::remote_log("update.delta_fail", serde_json::json!({"stage": "download", "err": e})); return None; }
        };
        let pk = pubkey.to_string();
        let plen = patch.len();
        let res = tauri::async_runtime::spawn_blocking(move || -> Result<(Vec<u8>, Vec<u8>), String> {
            let mut dec = zstd::stream::read::Decoder::with_ref_prefix(&patch[..], &base_tar).map_err(|e| e.to_string())?;
            dec.window_log_max(31).map_err(|e| e.to_string())?;
            let mut tar = Vec::with_capacity(want_size);
            dec.read_to_end(&mut tar).map_err(|e| e.to_string())?;
            super::verify(&tar, &sig, &pk)?;                    // подпись распакованного tar (CI, ключ Tauri)
            let mut gz = flate2::write::GzEncoder::new(Vec::with_capacity(tar.len() / 2), flate2::Compression::fast());
            gz.write_all(&tar).map_err(|e| e.to_string())?;
            let tgz = gz.finish().map_err(|e| e.to_string())?;
            Ok((tar, tgz))
        }).await.ok()?;
        match res {
            Ok((_, tgz)) => {
                crate::remote_log("update.delta_ok", serde_json::json!({"from": base_ver, "patch_kb": plen / 1024,
                    "ms": t0.elapsed().as_millis() as u64}));
                Some(tgz)
            }
            Err(e) => { crate::remote_log("update.delta_fail", serde_json::json!({"stage": "apply", "err": e})); None }
        }
    }
}
