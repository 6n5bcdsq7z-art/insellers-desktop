use std::{env,fs,path::PathBuf};
fn main() {
 let src=PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("../../src-tauri/src/probe.rs");
 println!("cargo:rerun-if-changed={}",src.display());
 let s=fs::read_to_string(src).unwrap();let out=PathBuf::from(env::var("OUT_DIR").unwrap());
 let routes=&s[s.find("fn probe_route_address(").unwrap()..s.find("async fn probe_route_url(").unwrap()];
 fs::write(out.join("routes.rs"), routes).unwrap();
 let a=s.find("async fn site_checks(").unwrap();let b=a+s[a..].find("\nfn engine_fail(").unwrap();
 fs::write(out.join("helper.rs"),format!("use std::time::{{Instant,Duration}};\n{}",&s[a..b])).unwrap();
 let a=s.find("pub async fn run_variants").unwrap();let a=a+s[a..].find("    let measure = |v: Option<Value>|").unwrap();let b=a+s[a..].find("    let _ = child.kill();").unwrap();
 fs::write(out.join("variants.rs"),format!("use serde_json::{{Value,json}};\nfn engine_fail(_: &str,_:&str,_:&str)->Value{{panic!()}}\nasync fn test_variants(vs:Vec<Value>,lat:&str,big:&str,want:usize)->Vec<Value>{{let job=0u64;let ready=true;let manual=false;let on_row=|_: &Value| ();let mut out=Vec::new();\n{}\nout}}",&s[a..b])).unwrap();
 let vpn=PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("../../src-tauri/src/vpn.rs");
 println!("cargo:rerun-if-changed={}",vpn.display());
 let v=fs::read_to_string(vpn).unwrap();
 let section=|start:&str,end:&str| {let a=v.find(start).unwrap();let b=a+v[a..].find(end).unwrap();v[a..b].to_owned()};
 let selection=section("fn is_hy(","/// Видео")+&section("fn fresh_last(","/// Ссылка на подписку")
     +&section("fn manual_choice(","/// Описание пути")
     +&section("fn single_from(","/// Retry only transient");
 fs::write(out.join("selection.rs"),format!("use serde_json::{{Value,json}};\n{}",selection)).unwrap();

 // stop() also clears the verified UI snapshot. Compile that production
 // publisher, rather than replacing it with a no-op in the lifecycle fixture.
 let a=v.find("// Verified native UI state;").unwrap();
 let b=a+v[a..].find("pub fn notify(").unwrap();
 fs::write(out.join("status.rs"),&v[a..b]).unwrap();

 println!("cargo:rerun-if-env-changed=INSELLERS_VPN_CANCEL_SOURCE");
 let cancellation_src=env::var("INSELLERS_VPN_CANCEL_SOURCE").ok().map(|p|fs::read_to_string(p).unwrap()).unwrap_or(v);
 let section=|start:&str,end:&str| {let a=cancellation_src.find(start).unwrap();let b=a+cancellation_src[a..].find(end).unwrap();cancellation_src[a..b].to_owned()};
 let recovery=if cancellation_src.contains("static RECONNECT_EPOCH:") { section("static RECONNECT_EPOCH:","fn reconnect_retry(") } else {String::new()};
 let stop=recovery+&section("pub fn stop(","/// Kept for the bridge");
 // Stacked PR bases can still have platform cleanup after this boundary.
 // Compile only the own-stop call, its generation assignment and immediate
 // cancellation guard; neither the old base nor the before-source needs a stub
 // for unrelated kill_other_vpns/platform helpers.
 let stop_call=if cancellation_src.contains("    stop_transport(&app);") {"    stop_transport(&app);"} else {"    stop(&app);"};
 let begin_a=if let Some(marker)=cancellation_src.find("// Our cleanup advances once.") {
     cancellation_src[..marker].rfind(stop_call).unwrap()
 } else {cancellation_src.find(stop_call).unwrap()};
 let generation_a=begin_a+cancellation_src[begin_a..].find("    let my_gen = ").unwrap();
 let generation_b=generation_a+cancellation_src[generation_a..].find('\n').unwrap();
 let next_line=cancellation_src[generation_b+1..].lines().next().unwrap_or("");
 let guard=if next_line.trim_start().starts_with("if cur_gen(&app) != my_gen") {next_line}else{""};
 let begin=format!("{}\n{}\n{}\n", &cancellation_src[begin_a..begin_a+stop_call.len()], &cancellation_src[generation_a..generation_b], guard);
 let status=section("                    let st = tauri::async_runtime::spawn_blocking(crate::tun::status)","\n                }");
 let finish_start=if cancellation_src.contains("    let transition = CONNECTION_TRANSITION.lock()") {"    let transition = CONNECTION_TRANSITION.lock()"}else{"    if !tun_on {"};
 let finish=section(finish_start,"\n    let w = app.clone();");
 let final_a=cancellation_src.rfind("\n    });\n").unwrap()+"\n    });\n".len();
 let final_b=cancellation_src.rfind("\n}").unwrap();
 let final_return=&cancellation_src[final_a..final_b];
 let actual=format!("{stop}\nfn begin_start(app:AppHandle,my_gen:u32)->Result<u32,String>{{\n{begin}\nOk(my_gen)\n}}\nasync fn finish_start(app:AppHandle,my_gen:u32,await_status:bool,tun_on:bool)->Result<(),String>{{let why=String::from(\"fixture failure\");let until=0;\nif await_status {{\n{status}\n}}\n{finish}\ntest_platform::after_transition();\n{final_return}\n}}");
 let actual=actual.replace("tauri::async_runtime::spawn_blocking", "tokio::task::spawn_blocking")
     .replace("crate::tun::", "test_platform::tun::")
     .replace("crate::telemetry::", "test_platform::telemetry::")
     .replace("crate::remote_log", "test_platform::remote_log")
     .replace("crate::now_ms", "test_platform::now_ms")
     .replace("std::thread::sleep", "test_platform::sleep");
 fs::write(out.join("cancellation.rs"),actual).unwrap();

}
