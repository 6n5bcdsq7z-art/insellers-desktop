#[cfg(test)]
mod tests {
    use crate::local_routes::*;
    use serde_json::json;
    #[test]
    fn exact_names_only() {
        assert_eq!(
            domain(" Drive.Example.COM. ").as_deref(),
            Some("drive.example.com")
        );
        assert_eq!(
            domain("пример.рф").as_deref(),
            Some("xn--e1afmkfd.xn--p1ai")
        );
        for bad in [
            "https://example.com/p?q",
            "user@example.com",
            "*.test.com",
            "bad-.com",
            "foo..bar",
            "a.b..",
            "foo:80",
            "host_name.com",
            "127.0.0.1",
            "127.1",
            "0xff.0x01",
            "f\u{ad}oo.org",
            "exa%6dple.org",
            "vpn.insellers.su",
            "INSellers.su.",
            "proof.ovh.net",
            "speed.cloudflare.com",
            "cp.cloudflare.com",
            "connectivitycheck.gstatic.com",
        ] {
            assert!(domain(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn only_dedicated_app_paths() {
        let mac = "/Applications/Browser.app/Contents/MacOS/Browser";
        let win = r"C:\Program Files\Vendor\Browser\Application\browser.exe";
        assert!(eligible(mac, "macos") && eligible(win, "windows"));
        assert!(!eligible(mac, "linux") && !eligible(win, "linux"));
        for bad in [
            "/Applications/Browser.app/Contents/MacOS/Helper",
            "/Applications/INSELLERS VPN.app/Contents/MacOS/INSELLERS VPN",
            "/usr/bin/python",
            "/Applications/Node.app/Contents/MacOS/Node",
        ] {
            assert!(!eligible(bad, "macos"));
        }
        for bad in [
            r"C:\Windows\System32\cmd.exe",
            r"C:\Program Files\Vendor\..\Browser\browser.exe",
            r"C:\Program Files\Node\node.exe",
            r"C:\Program Files\Browser\helper.exe",
            "browser.exe",
            "*.exe",
        ] {
            assert!(!eligible(bad, "windows"));
        }
    }

    #[test]
    fn no_remote_editor() {
        for u in [
            "tauri://localhost/routes.html",
            "http://tauri.localhost/routes.html",
            "https://tauri.localhost/routes.html",
        ] {
            assert!(editor_url(&url::Url::parse(u).unwrap()));
        }
        for u in [
            "https://vpn.insellers.su/routes.html",
            "https://tauri.localhost:4400/routes.html",
            "tauri://localhost/routes.html?a=1",
            "tauri://localhost/index.html",
            "https://tauri.localhost.example.org/routes.html",
        ] {
            assert!(!editor_url(&url::Url::parse(u).unwrap()));
        }
    }

    #[test]
    fn saved_rules_are_bounded_and_revalidated() {
        let good = Routes::parse(
            br#"{"sites":[],"apps":["/Applications/App.app/Contents/MacOS/App"]}"#,
            "macos",
        )
        .unwrap();
        assert_eq!(good.apps.len(), 1);
        for raw in [
            json!({"sites":["*.example.com"],"apps":[]}),
            json!({"sites":[],"apps":["browser"]}),
            json!({"sites":(0..101).map(|i|format!("s{i}.test")).collect::<Vec<_>>(),"apps":[]}),
        ] {
            assert!(Routes::parse(raw.to_string().as_bytes(), "windows").is_none());
        }
    }

    #[test]
    fn protect_guards_listener_scope_and_default() {
        let routes =
            Routes::parse(br#"{"sites":["secure.example.com"],"apps":[]}"#, "linux").unwrap();
        for (s, h) in [("socks-in", "http-in"), ("socks", "http")] {
            let guards = json!([{"type":"field","inboundTag":["probe-in","page-in"],"outboundTag":"proxy"},
            {"type":"field","port":"53","outboundTag":"dns-out"},{"type":"field","domain":["domain:ads.test"],"outboundTag":"direct"}]);
            let mut cfg = json!({"inbounds":[{"listen":"127.0.0.1","tag":s},{"listen":"127.0.0.1","tag":h},{"listen":"127.0.0.1","tag":"probe-in"},{"listen":"127.0.0.1","tag":"page-in"}],"outbounds":[{"protocol":"vless","tag":"proxy"},{"protocol":"blackhole","tag":"block"}],"routing":{"rules":guards}});
            let final_rule = json!({"type":"field","network":"tcp,udp","outboundTag":"proxy"});
            cfg["routing"]["rules"]
                .as_array_mut()
                .unwrap()
                .push(final_rule.clone());
            let mut blocked = cfg.clone();
            blocked["routing"]["rules"][3]["outboundTag"] = json!("block");
            routes.apply(&mut blocked);
            assert_eq!(blocked["routing"]["rules"][3]["outboundTag"], "block");
            let pristine = cfg.clone();
            Routes::default().apply(&mut cfg);
            assert_eq!(cfg, pristine);
            routes.apply(&mut cfg);
            let rules = &cfg["routing"]["rules"];
            assert_eq!(&rules.as_array().unwrap()[..3], guards.as_array().unwrap());
            assert_eq!(rules[3]["inboundTag"], json!([s, h]));
            assert_eq!(rules[3]["domain"], json!(["full:secure.example.com"]));
            assert_eq!(rules[4], final_rule);
            assert_eq!(cfg["outbounds"][0], pristine["outbounds"][0]);
            let once = cfg.clone();
            routes.apply(&mut cfg);
            assert_eq!(cfg, once);
        }
    }
}
