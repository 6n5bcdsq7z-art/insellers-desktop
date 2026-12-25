//! User-initiated macOS Network Extension handover, never process-name killing.
use std::sync::{Arc, Mutex};
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Service { pub id: String, pub name: String }
pub type Stopped = Arc<Mutex<Vec<Service>>>;
pub trait System {
    fn active(&mut self) -> Result<Vec<Service>, String>;
    fn stop(&mut self, id: &str) -> Result<(), String>;
    fn start(&mut self, id: &str) -> Result<(), String>;
    fn disconnected(&mut self, id: &str) -> Result<bool, String>;
    fn connected(&mut self, id: &str) -> Result<bool, String>;
    fn pause(&mut self);
}
pub fn active_services(text: &str) -> Vec<Service> {
    text.lines().filter_map(|line| {
        if !line.contains("(Connected)") && !line.contains("(Connecting)") { return None; }
        let name = line.split('"').nth(1)?;
        if name.is_empty() || name.to_lowercase().contains("insellers") { return None; }
        let id = line.split_whitespace().find(|s| s.len() == 36 && s.chars().enumerate().all(|(i,c)|
            if matches!(i,8|13|18|23) {c=='-'} else {c.is_ascii_hexdigit()}))?;
        Some(Service{id:id.into(),name:name.into()})
    }).collect()
}
pub fn disconnect(system: &mut impl System, stopped: &Stopped, cancelled: impl Fn() -> bool) -> Result<(), String> {
    let services = system.active()?;
    if services.is_empty() { return Err("Не найдено подключение, которое можно безопасно отключить автоматически".into()); }
    for service in &services {
        if cancelled() { return Err("CANCELLED".into()); }
        // Record before the command: even a timeout may have stopped the service.
        stopped.lock().unwrap().push(service.clone());
        system.stop(&service.id)?;
    }
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(12);
    for _ in 0..60 {
        if std::time::Instant::now() >= deadline { break; }
        if cancelled() { return Err("CANCELLED".into()); }
        let mut all = true;
        for s in &services { all &= system.disconnected(&s.id)?; }
        if all { return Ok(()); }
        system.pause();
    }
    Err("Другой VPN не завершил отключение. INSELLERS не включён".into())
}
pub fn restore(system: &mut impl System, stopped: &[Service]) -> Result<(), String> {
    if stopped.is_empty() { return Ok(()); }
    let active = system.active()?;
    if active.iter().any(|s| !stopped.iter().any(|old| old.id==s.id)) {
        return Err("Уже включено другое подключение; оно сохранено".into());
    }
    for s in stopped {
        if !active.iter().any(|a| a.id==s.id) { system.start(&s.id)?; }
    }
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(12);
    for _ in 0..60 {
        if std::time::Instant::now() >= deadline { break; }
        let mut all = true;
        for s in stopped { all &= system.connected(&s.id)?; }
        if all { return Ok(()); }
        system.pause();
    }
    Err("Прежний VPN не подтвердил подключение. Включите его вручную".into())
}
// A disconnected Network Extension can still own the default route.
// Require two consecutive observations of the same physical interface.
pub fn settled_route(mut sample: impl FnMut() -> Option<String>, cancelled: impl Fn() -> bool,
                     mut pause: impl FnMut()) -> Result<String, String> {
    let until = std::time::Instant::now() + std::time::Duration::from_secs(5);
    let mut previous = None;
    for _ in 0..25 {
        if cancelled() { return Err("CANCELLED".into()); }
        if std::time::Instant::now() >= until { break; }
        let current = sample();
        if let Some(name) = current.as_ref() {
            if current == previous { return Ok(name.clone()); }
        }
        previous = current;
        pause();
    }
    Err("После отключения другого VPN macOS не восстановила сетевой маршрут".into())
}

#[cfg(test)]
#[test]
fn route_handover() {
    let mut samples = [None, Some("en1".into()), None, Some("en0".into()), Some("en0".into())].into_iter();
    assert_eq!(settled_route(|| samples.next().unwrap(), || false, || {}), Ok("en0".into()));
    assert!(settled_route(|| None, || false, || {}).is_err());
    assert_eq!(settled_route(|| panic!(), || true, || {}), Err("CANCELLED".into()));
}

#[cfg(target_os="macos")]
pub struct Mac;
#[cfg(target_os="macos")]
fn scutil(args: &[&str]) -> Result<String,String> {
    command_output("/usr/sbin/scutil", args, 5)
}

#[cfg(any(target_os="macos", test))]
pub fn command_output(program: &str, args: &[&str], seconds: u64) -> Result<String,String> {
    use std::io::Read;
    use std::{process::{Command,Stdio},time::{Duration,Instant},thread};
    let mut child=Command::new(program).args(args).stdout(Stdio::piped()).stderr(Stdio::null())
        .spawn().map_err(|_| "Не удалось обратиться к VPN macOS".to_string())?;
    let mut pipe = child.stdout.take().unwrap();
    let reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        pipe.read_to_end(&mut bytes).map(|_| bytes)
    });
    let until=Instant::now()+Duration::from_secs(seconds);
    loop {
        match child.try_wait() {
            Ok(Some(_))=>break,
            Ok(None) if Instant::now()<until=>thread::sleep(Duration::from_millis(50)),
            _=>{let _=child.kill();let _=child.wait();return Err("macOS не ответила на запрос переключения VPN".into());}
        }
    }
    let out=child.wait().map_err(|_| "Не удалось получить состояние VPN macOS".to_string())?;
    if !out.success() { return Err("macOS не разрешила переключить другое VPN-подключение".into()); }
    let bytes = reader.join().ok().and_then(Result::ok).ok_or("Не удалось прочитать состояние сети")?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}
#[cfg(target_os="macos")]
impl System for Mac {
    fn active(&mut self)->Result<Vec<Service>,String>{Ok(active_services(&scutil(&["--nc","list"])?))}
    fn stop(&mut self,id:&str)->Result<(),String>{scutil(&["--nc","stop",id]).map(|_|())}
    fn start(&mut self,id:&str)->Result<(),String>{scutil(&["--nc","start",id]).map(|_|())}
    fn disconnected(&mut self,id:&str)->Result<bool,String>{
        let s=scutil(&["--nc","status",id])?;
        match s.lines().next().map(str::trim) {
            Some("Disconnected")=>Ok(true),
            Some("Connected"|"Connecting"|"Disconnecting"|"Reasserting")=>Ok(false),
            _=>Err("Не удалось подтвердить отключение другого VPN".into()),
        }
    }
    fn connected(&mut self,id:&str)->Result<bool,String>{
        Ok(scutil(&["--nc","status",id])?.lines().next().map(str::trim)==Some("Connected"))
    }
    fn pause(&mut self){std::thread::sleep(std::time::Duration::from_millis(200));}
}
#[cfg(test)]
mod tests {
 use super::*;
 #[derive(Default)]struct Fake {active:Vec<Service>,stop:Vec<String>,start:Vec<String>,fail_stop:bool,stuck:bool}
 impl System for Fake {
  fn active(&mut self)->Result<Vec<Service>,String>{Ok(self.active.clone())}
  fn stop(&mut self,id:&str)->Result<(),String>{self.stop.push(id.into());if !self.stuck {self.active.retain(|s|s.id!=id);}if self.fail_stop {Err("failed".into())}else{Ok(())}}
  fn start(&mut self,id:&str)->Result<(),String>{self.start.push(id.into());self.active.push(Service{id:id.into(),name:"VPN".into()});Ok(())}
  fn disconnected(&mut self,id:&str)->Result<bool,String>{Ok(!self.active.iter().any(|s|s.id==id))}
  fn connected(&mut self,id:&str)->Result<bool,String>{Ok(self.active.iter().any(|s|s.id==id))}
  fn pause(&mut self){}
 }
 fn service()->Service{Service{id:"09C2B009-9062-4656-BE2C-B8E6C78F10B9".into(),name:"incy".into()}}
 fn saved()->Stopped{Arc::new(Mutex::new(Vec::new()))}
 #[test]fn ignores_closed_disconnected_clients_and_invalid_ids(){
  let s=service();let raw=format!("* (Connected) {} VPN \"incy\"\n* (Disconnected) {} VPN \"Happ\"\n* (Connected) {} VPN \"INSELLERS VPN\"\n* (Connected) bad;command VPN \"bad\"",s.id,s.id,s.id);
  assert_eq!(active_services(&raw),vec![s]);
 }
 #[test]fn stops_exact_service_and_restores_after_failure(){let mut f=Fake{active:vec![service()],..Fake::default()};let old=saved();disconnect(&mut f,&old,||false).unwrap();assert!(f.active.is_empty());restore(&mut f,&old.lock().unwrap()).unwrap();assert_eq!(f.start,f.stop);}
 #[test]fn failed_stop_retains_rollback_identity(){let mut f=Fake{active:vec![service()],fail_stop:true,..Fake::default()};let old=saved();assert!(disconnect(&mut f,&old,||false).is_err());assert_eq!(*old.lock().unwrap(),vec![service()]);restore(&mut f,&old.lock().unwrap()).unwrap();assert_eq!(f.start.len(),1);}
 #[test]fn cancellation_before_handover_never_stops(){let mut f=Fake{active:vec![service()],..Fake::default()};assert_eq!(disconnect(&mut f,&saved(),||true),Err("CANCELLED".into()));assert!(f.stop.is_empty());}
 #[test]fn stuck_disconnect_is_failure(){let mut f=Fake{active:vec![service()],stuck:true,..Fake::default()};assert!(disconnect(&mut f,&saved(),||false).is_err());}
 #[test]fn restore_does_not_replace_new_user_connection(){let mut f=Fake{active:vec![Service{id:"another".into(),name:"another".into()}],..Fake::default()};assert!(restore(&mut f,&[service()]).is_err());assert!(f.start.is_empty());}
 #[test]fn cannot_stop_unidentified_tun(){let mut f=Fake::default();assert!(disconnect(&mut f,&saved(),||false).is_err());assert!(f.stop.is_empty());}
}

#[cfg(all(test, unix))]
#[test]
fn drains_large_output_and_bounds_stalled_command() {
    let output = command_output("/usr/bin/head", &["-c","262144","/dev/zero"], 2).unwrap();
    assert_eq!(output.len(), 262144);
    assert!(command_output("/bin/sleep", &["5"], 1).is_err());
}

// Local kernel lookups only. The helper owns 172.19.0.1/30, DNS is .2.
// A running helper and an arbitrary utun do not prove system readiness.
#[cfg(any(target_os="macos",test))]
fn routed_utun(route: &str) -> Option<&str> {
    let name = route.lines().find_map(|l| l.trim().strip_prefix("interface:"))?.trim();
    let id = name.strip_prefix("utun")?;
    (!id.is_empty() && id.bytes().all(|b| b.is_ascii_digit())).then_some(name)
}

#[cfg(any(target_os="macos",test))]
fn owned_interface(route: &str, device: &str, dns: &str) -> Result<String, &'static str> {
    let name = routed_utun(route).ok_or("tun_route_pending")?;
    if !device.starts_with(&format!("{name}:")) || !device.lines().any(|l| {
        let mut cols = l.split_whitespace();
        cols.next()==Some("inet") && cols.next()==Some("172.19.0.1")
    }) { return Err("tun_route_pending"); }
    let first = dns.split("resolver #").nth(1).ok_or("tun_dns_pending")?;
    let servers: Vec<_> = first.lines().filter(|s| s.trim().starts_with("nameserver["))
        .filter_map(|s| s.split_whitespace().last()).collect();
    if servers != ["172.19.0.2"] { return Err("tun_dns_pending"); }
    Ok(name.to_owned())
}

#[cfg(target_os="macos")]
pub fn system_path() -> Result<String, &'static str> {
    // Query the kernel without opening a socket to this documentation address.
    let route = command_output("/sbin/route", &["-n","get","192.0.2.1"],1).map_err(|_| "tun_route_pending")?;
    let name = routed_utun(&route).ok_or("tun_route_pending")?;
    let device = command_output("/sbin/ifconfig", &[name],1).map_err(|_| "tun_route_pending")?;
    let dns = command_output("/usr/sbin/scutil", &["--dns"],1).map_err(|_| "tun_dns_pending")?;
    owned_interface(&route,&device,&dns)
}

#[cfg(test)]
#[test]
fn old_tunnel_and_stale_resolver_are_not_ready() {
    let dev = "utun8: flags\n inet 172.19.0.1 --> 172.19.0.1";
    let dns = "resolver #1\n nameserver[0] : 172.19.0.2";
    let own = "interface: utun8";
    for stale in ["interface: en0","interface: utun7","interface: utun8x",""] {
        assert!(owned_interface(stale,dev,dns).is_err());
    }
    assert!(owned_interface(own,"utun8: flags\n inet 172.19.0.10",dns).is_err());
    assert!(owned_interface(own,dev,"resolver #1\n nameserver[0] : 192.0.2.1\nresolver #2\n nameserver[0] : 172.19.0.2").is_err());
    assert!(owned_interface(own,dev,&format!("{dns}\n nameserver[1] : 192.0.2.1")).is_err());
    assert_eq!(owned_interface(own,dev,dns).as_deref(),Ok("utun8"));
}

#[cfg(any(target_os="macos",test))]
#[derive(Default)]
pub struct Recovery { empty_timeouts: u8, spent: bool }
#[cfg(any(target_os="macos",test))]
impl Recovery {
    pub fn observe(&mut self, ok: bool, bytes: u64, reason: &str) {
        if !ok && bytes == 0 && matches!(reason, "timeout" | "tun_dns_timeout") {
            self.empty_timeouts = self.empty_timeouts.saturating_add(1);
        } else { self.empty_timeouts = 0; }
    }
    pub fn take(&mut self) -> bool {
        if self.spent || self.empty_timeouts != 2 { return false; }
        self.spent = true;
        true
    }
}

#[cfg(test)]
#[test]
fn one_recovery_after_two_empty_timeouts_only() {
    for (ok, bytes, why) in [(true,32768,""),(false,1,"timeout"),(false,0,"helper_stopped"),(false,0,"http 403"),(false,0,"tun_path_changed")] {
        let mut r = Recovery::default();
        r.observe(false,0,"timeout");
        r.observe(ok,bytes,why);
        assert!(!r.take());
    }
    let mut r = Recovery::default();
    r.observe(false,0,"timeout");
    assert!(!r.take());
    r.observe(false,0,"tun_dns_timeout");
    assert!(r.take());
    assert!(!r.take());
}
