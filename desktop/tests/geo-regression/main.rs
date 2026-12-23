#![allow(dead_code)]
use std::{path::PathBuf,time::Duration};
use serde_json::{Value,json};
#[path="../../src-tauri/src/traffic_probe.rs"] mod traffic_probe;
include!(concat!(env!("OUT_DIR"),"/choice.rs"));
extern crate self as tauri;
pub mod async_runtime {pub use tokio::{spawn,task::spawn_blocking};}
struct AppHandle;
const BASE:&str="http://127.0.0.1:9";
fn http()->Result<reqwest::Client,reqwest::Error>{reqwest::Client::builder().no_proxy().timeout(Duration::from_millis(50)).build()}
#[path="../../src-tauri/src/private_file.rs"] mod private_file;
include!(concat!(env!("OUT_DIR"),"/geo.rs"));
static STARTED:std::sync::atomic::AtomicUsize=std::sync::atomic::AtomicUsize::new(0);
async fn barrier(){ STARTED.fetch_add(1,std::sync::atomic::Ordering::SeqCst);while STARTED.load(std::sync::atomic::Ordering::SeqCst)<2{tokio::task::yield_now().await;} }
async fn sub_url(_: &reqwest::Client,_:&str)->Result<String,String>{barrier().await;Ok("fixture".into())}
async fn transport_choice(_: &reqwest::Client,token:&str)->Result<String,String>{barrier().await;if token=="metadata-error" {Err("unavailable".into())} else {Ok("manual".into())}}
include!(concat!(env!("OUT_DIR"),"/bootstrap.rs"));
const HTTP_PORT:u16=9;
static PROBES:std::sync::Mutex<std::collections::VecDeque<(bool,u64,u64,String)>>=std::sync::Mutex::new(std::collections::VecDeque::new());
async fn probe_real_t(_:&str,_:u64)->(bool,u64,u64,String){PROBES.lock().unwrap().pop_front().expect("unexpected extra probe")}
include!(concat!(env!("OUT_DIR"),"/connection.rs"));
include!(concat!(env!("OUT_DIR"),"/subscription.rs"));
fn remote_log(_: &str, _: Value) {}
include!(concat!(env!("OUT_DIR"),"/metadata.rs"));
async fn serve_once(code:u16, body:&'static str)->String {
 use tokio::io::{AsyncReadExt,AsyncWriteExt};
 let l=tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();let addr=l.local_addr().unwrap();
 tokio::spawn(async move {let(mut s,_)=l.accept().await.unwrap();let mut b=[0;4096];s.read(&mut b).await.unwrap();s.write_all(format!("HTTP/1.1 {code} Test\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).as_bytes()).await.unwrap();});
 format!("http://{addr}/sub/fixture")
}
#[tokio::main]async fn main(){
 let hy=json!({"outbounds":[{"tag":"recommended-hy","protocol":"hysteria2"}]});
 let tcp=json!({"outbounds":[{"tag":"fallback-tcp","protocol":"vless"}]});
 assert_eq!(pick_config(json!([hy.clone(),tcp.clone()]),"auto")["outbounds"][0]["tag"],"recommended-hy");
 assert_eq!(pick_config(json!([hy.clone(),tcp.clone()]),"reality")["outbounds"][0]["tag"],"fallback-tcp");
 assert_eq!(pick_config(json!([tcp,hy]),"hysteria2")["outbounds"][0]["tag"],"recommended-hy");
 assert_eq!(subscription_mirror("https://direct.insellers.su/sub/key?auto=1"),Some("https://n2.insellers.su/sub/key?auto=1".into()));
 assert_eq!(subscription_mirror("https://direct.insellers.su.evil/sub"),None);
 let client=reqwest::Client::builder().no_proxy().build().unwrap();
 for (code,body) in [(200,"<html>"),(502,"bad"),(408,"timeout")] {
    let a=serve_once(code,body).await;
    let b=serve_once(200,r#"{"sub":"https://vpn.insellers.su/vpn/test"}"#).await;
    assert_eq!(metadata_from(&client,"fixture",&[&a,&b]).await.unwrap(),"https://vpn.insellers.su/vpn/test");
 }
 for (code,reason) in [(401,"session_expired"),(403,"device_denied"),(429,"rate_limited"),(200,"routes_pending")] {
    let a=serve_once(code,r#"{"sub":null}"#).await;
    assert_eq!(metadata_from(&client,"fixture",&[&a,"invalid://unused"]).await.unwrap_err(),reason);
 }
 let fail=serve_once(503,"temporary").await;let ok=serve_once(200,"fixture-config").await;
 assert_eq!(subscription_endpoints(&client,vec![fail,ok]).await.unwrap(),("fixture-config".into(),false));
 let denied=serve_once(403,"denied").await;
 assert!(subscription_endpoints(&client,vec![denied,"invalid://must-not-request".into()]).await.unwrap_err().contains("403"));
 assert_eq!(subscription_endpoints(&client,vec!["http://127.0.0.1:9".into()]).await.unwrap_err(),"SUB_UNAVAILABLE");
 println!("PASS actual subscription: mirror/query, 503 fallback, 403 terminal, network failure");
 for (first,second,expected) in [("ok","timeout",false),("timeout","ok",false),("timeout","timeout",true),("http 502","timeout",false),("core","timeout",false)] {
 *PROBES.lock().unwrap()=[first,second].into_iter().map(|r|(r=="ok",0,0,r.into())).collect();assert_eq!(freeze_confirmed().await,expected);
 }
 let deadline_start=std::time::Instant::now();assert!(!link_ok_within(1).await);assert!(deadline_start.elapsed()<Duration::from_millis(1300),"deadline overshot");
 let result=tokio::time::timeout(Duration::from_secs(2),bootstrap(http().unwrap(),"fixture-token".into())).await.unwrap();assert_eq!(result,(Ok("fixture".into()),Ok("manual".into())));
 STARTED.store(0,std::sync::atomic::Ordering::SeqCst);
 let failed=tokio::time::timeout(Duration::from_secs(2),bootstrap(http().unwrap(),"metadata-error".into())).await.unwrap();
 assert_eq!(failed,(Ok("fixture".into()),Err("unavailable".into())),"missing choice metadata must remain an error");
 let dir=tempfile::tempdir().unwrap();let path=dir.path().to_path_buf();
 for n in ["geoip.dat","geosite.dat"] {std::fs::write(path.join(n),vec![7;2048]).unwrap();std::fs::File::open(path.join(n)).unwrap().set_modified(std::time::UNIX_EPOCH).unwrap();}
 let t=std::time::Instant::now();assert!(ensure_geo(&AppHandle,&path).await);assert!(t.elapsed()<Duration::from_millis(100));
 tokio::time::sleep(Duration::from_millis(150)).await;assert!(!GEO_UPDATING.load(std::sync::atomic::Ordering::SeqCst));
 for n in ["geoip.dat","geosite.dat"] {assert_eq!(std::fs::read(path.join(n)).unwrap(),vec![7;2048]);}
 std::fs::remove_file(path.join("geosite.dat")).unwrap();assert!(!ensure_geo(&AppHandle,&path).await);
 assert!(private_file::write_private_bytes(&path.join("geosite.dat"),&vec![8;3000]));assert!(ensure_geo(&AppHandle,&path).await);
 println!("PASS actual Desktop geo: stale cache immediate, failed refresh preserves files, missing file honest, atomic binary replacement");
}
