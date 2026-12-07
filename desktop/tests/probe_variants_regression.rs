use super::{exact_response, measure_variant, VariantPlan};
use serde_json::json;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::thread;
use std::time::{Duration, Instant};

fn reply(response: &'static [u8], hold: Duration) -> (String, thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/probe", listener.local_addr().unwrap());
    let worker = thread::spawn(move || {
        let (mut socket, _) = listener.accept().unwrap();
        socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
        let mut buf = [0; 4096];
        // Consume full request headers before returning a fixed HTTP fixture.
        let mut request = Vec::new();
        while !request.windows(4).any(|s| s == b"\r\n\r\n") {
            let n = socket.read(&mut buf).unwrap();
            assert!(n > 0);
            request.extend_from_slice(&buf[..n]);
        }
        let _ = socket.write_all(response);
        thread::sleep(hold);
    });
    (url, worker)
}

fn client() -> reqwest::Client {
    reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none()).build().unwrap()
}

#[tokio::test]
async fn verifies_exact_http_status_and_full_payload_at_eof() {
    let fixtures: &[(&[u8], usize, &str, usize)] = &[
        (b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n", 0, "NONE", 0),
        (b"HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\nabcd", 4, "NONE", 4),
        (b"HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\nab", 4, "SHORT_READ", 2),
        (b"HTTP/1.1 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nabcde", 4, "PAYLOAD_SIZE", 5),
        (b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nabcd", 4, "NONE", 4),
        (b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", 0, "HTTP_STATUS", 0),
        (b"HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:1/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", 0, "HTTP_STATUS", 0),
        (b"HTTP/1.1 206 Partial Content\r\nContent-Length: 4\r\nConnection: close\r\n\r\nabcd", 4, "HTTP_STATUS", 0),
    ];
    for &(body, want, class, got) in fixtures {
        let (url, worker) = reply(body, Duration::ZERO);
        let sample = exact_response(&client(), &url, want, Duration::from_secs(2)).await;
        assert_eq!(sample.class, class, "fixture: {body:?}");
        if class != "SHORT_READ" { assert_eq!(sample.got, got); }
        assert_eq!(sample.error.is_none(), class == "NONE");
        worker.join().unwrap();
    }
}

#[tokio::test]
async fn brief_samples_cannot_succeed_on_partial_or_never_finishing_body() {
    // All four expected bytes arrive, but chunked HTTP never terminates. A
    // cap-and-break reader would incorrectly report a passed probe here.
    let (url, worker) = reply(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n4\r\nabcd\r\n",
                              Duration::from_millis(650));
    let sample = exact_response(&client(), &url, 4, Duration::from_millis(300)).await;
    assert_eq!(sample.got, 4);
    assert_eq!(sample.class, "TIMEOUT");
    assert!(sample.error.is_some());
    worker.join().unwrap();
}

#[tokio::test]
async fn insufficient_round_budget_is_not_a_protocol_failure() {
    // No network access: the round already expired, before the first request.
    assert!(measure_variant("x", 12345, false, VariantPlan::new(&json!({}), true), Instant::now()).await.is_none());
}

#[test]
fn matches_fast_and_legacy_payload_sizes_to_the_actual_endpoint() {
    let modern = json!({"small":"https://vpn.insellers.su/probe/32k", "big":"https://vpn.insellers.su/probe/256k"});
    let fast = VariantPlan::new(&modern, true);
    assert_eq!(fast.bytes, 32768);
    assert!(fast.payload.ends_with("/32k"));
    assert_eq!(VariantPlan::new(&modern, false).bytes, 32768);
    let incompatible = json!({"small":"https://example.invalid/probe/32k", "big":"https://example.invalid/probe/32k"});
    assert_eq!(VariantPlan::new(&incompatible, false).payload, "https://vpn.insellers.su/probe/32k");
    assert_eq!(VariantPlan::new(&json!({}), true).bytes, 32768);
}


#[test]
fn device_check_does_not_inherit_the_old_six_hour_interval() {
    let t = 14_400_000;
    assert!(super::device_variant_due(0, t));
    assert!(!super::device_variant_due(t, t + 1_799_999));
    assert!(super::device_variant_due(t, t + 1_800_000));
    assert!(super::device_variant_due(t, t - 60));
}
