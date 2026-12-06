use super::{get_site_prefix, CheckedSite, SiteRound, SITE_REQUESTS_IN_FLIGHT, SITE_ROUTES_PER_ROUND};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::thread;
use std::time::{Duration, Instant};

fn local_reply(response: Vec<u8>) -> (String, thread::JoinHandle<String>) {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", l.local_addr().unwrap());
    let worker = thread::spawn(move || {
        let (mut socket, _) = l.accept().unwrap();
        socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
        let mut buf = [0; 1024];
        let mut request = Vec::new();
        while !request.windows(4).any(|s| s == b"\r\n\r\n") {
            let count = socket.read(&mut buf).unwrap();
            assert!(count > 0);
            request.extend_from_slice(&buf[..count]);
        }
        let _ = socket.write_all(&response);
        String::from_utf8_lossy(&request).into_owned()
    });
    (url, worker)
}

fn client() -> reqwest::Client {
    reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none()).build().unwrap()
}

#[tokio::test]
async fn receives_only_a_bounded_html_prefix_with_no_session_headers() {
    let mut body = b"<!doctype html><html>".to_vec();
    body.resize(8000, b'x');
    let mut raw = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).into_bytes();
    raw.extend(body);
    let (url, server) = local_reply(raw);
    let verdict = get_site_prefix(&client(), &url, 2048, Duration::from_secs(2)).await;
    assert_eq!(verdict.status, "page_response");
    assert_eq!(verdict.code, Some(200));
    assert_eq!(verdict.prefix_bytes, 2048);
    let headers = server.join().unwrap().to_ascii_lowercase();
    assert!(headers.starts_with("get / http/"));
    assert!(headers.contains("range: bytes=0-2047"));
    assert!(!headers.contains("cookie:"));
    assert!(!headers.contains("authorization:"));
}

#[tokio::test]
async fn separates_http_denial_redirect_and_non_page_response() {
    let cases: &[(&str, &str, u16)] = &[
        ("302 Found\r\nLocation: http://127.0.0.1:1/", "redirect", 302),
        ("403 Forbidden", "site_denied", 403),
        ("429 Too Many Requests", "site_denied", 429),
        ("500 Internal Server Error", "other_http", 500),
    ];
    for &(response, state, code) in cases {
        let (url, server) = local_reply(format!("HTTP/1.1 {response}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").into_bytes());
        let verdict = get_site_prefix(&client(), &url, 2048, Duration::from_secs(2)).await;
        assert_eq!(verdict.status, state);
        assert_eq!(verdict.code, Some(code));
        assert_eq!(verdict.prefix_bytes, 0);
        server.join().unwrap();
    }
}

#[tokio::test]
async fn requires_html_markup_and_an_initial_range_for_206() {
    for (mime, range, body, expected) in [
        ("text/html", "bytes 0-5/100", "<html>", "page_response"),
        ("text/html", "bytes 3-8/100", "<html>", "other_http"),
        ("video/mp4", "bytes 0-5/100", "<html>", "other_http"),
        ("text/html", "bytes 0-5/100", "foobar", "other_http"),
        ("text/html", "bytes 0-37/100", "<html><title>Just a moment...</title>", "other_http"),
    ] {
        let raw = format!("HTTP/1.1 206 Partial Content\r\nContent-Type: {mime}\r\nContent-Range: {range}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
        let (url, server) = local_reply(raw.into_bytes());
        let verdict = get_site_prefix(&client(), &url, 4096, Duration::from_secs(2)).await;
        assert_eq!(verdict.status, expected);
        server.join().unwrap();
    }
}

#[tokio::test]
async fn has_fixed_sites_and_expired_budget_makes_no_request() {
    assert_eq!(CheckedSite::Telegram.target(), ("https://web.telegram.org/", 2048));
    assert_eq!(CheckedSite::Youtube.target(), ("https://www.youtube.com/", 4096));
    assert_eq!(SITE_REQUESTS_IN_FLIGHT, 4);
    assert_eq!(SITE_ROUTES_PER_ROUND, 20);
    let mut round = SiteRound::new();
    round.until = Instant::now();
    assert_eq!(round.one(12345, false, CheckedSite::Youtube).await.status, "not_measured");
}
