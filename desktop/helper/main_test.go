package main

import (
	"encoding/json"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// Evaluate routing predicates for traffic already identified by sniffing.
// Runtime sing-box replay separately verifies that TLS supplies this name.
func testRoute(t *testing.T, raw []byte, domain, ip, process string, protocol ...string) string {
	t.Helper()
	var c struct {
		Route struct {
			Rules []struct {
				Domain   []string `json:"domain"`
				Path     []string `json:"process_path"`
				Suffix   []string `json:"domain_suffix"`
				Process  []string `json:"process_name"`
				CIDR     []string `json:"ip_cidr"`
				Protocol string   `json:"protocol"`
				Version  int      `json:"ip_version"`
				Private  bool     `json:"ip_is_private"`
				Action   string   `json:"action"`
				Outbound string   `json:"outbound"`
			} `json:"rules"`
			Final string `json:"final"`
		} `json:"route"`
	}
	if err := json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	contains := func(v []string, s string) bool {
		for _, x := range v {
			if x == s {
				return true
			}
		}
		return false
	}
	addr := net.ParseIP(ip)
	for _, r := range c.Route.Rules {
		if r.Action == "sniff" {
			continue
		}
		if r.Protocol != "" && (len(protocol) == 0 || r.Protocol != protocol[0]) {
			continue
		}
		if len(r.Domain) > 0 && !contains(r.Domain, domain) {
			continue
		}
		if len(r.Path) > 0 && !contains(r.Path, process) {
			continue
		}
		if len(r.Suffix) > 0 && domain != r.Suffix[0] && !strings.HasSuffix(domain, "."+r.Suffix[0]) {
			continue
		}
		if len(r.Process) > 0 && !contains(r.Process, process) {
			continue
		}
		if len(r.CIDR) > 0 {
			hit := false
			for _, x := range r.CIDR {
				_, n, e := net.ParseCIDR(x)
				if e == nil && n.Contains(addr) {
					hit = true
				}
			}
			if !hit {
				continue
			}
		}
		if r.Version == 6 && addr.To4() != nil {
			continue
		}
		if r.Private && !addr.IsPrivate() {
			continue
		}
		if r.Action != "" && r.Action != "route" {
			return r.Action
		}
		return r.Outbound
	}
	return c.Route.Final
}

func TestCoreDNSDoesNotReenterResolver(t *testing.T) {
	for _, dns := range []string{"udp", "tcp"} {
		raw, err := config(38808, []string{"212.34.151.212"}, dns)
		if err != nil {
			t.Fatal(err)
		}
		for _, process := range []string{"xray", "xray.exe", "wireproxy", "wireproxy.exe", "naive", "naive.exe", "tuic", "tuic.exe", "mieru", "mieru.exe", "ins-helper", "ins-helper.exe"} {
			if got := testRoute(t, raw, "yandex.ru", "77.88.8.8", process, "dns"); got != "direct" {
				t.Errorf("%s resolver request loops through %s", process, got)
			}
		}
		// Other processes still use the configured resolver and its filters.
		for _, ip := range []string{"77.88.8.8", "1.1.1.1", "192.168.1.1"} {
			if got := testRoute(t, raw, "example.com", ip, "browser", "dns"); got != "hijack-dns" {
				t.Errorf("application DNS to %s escaped interception: %s", ip, got)
			}
		}
	}
}

func TestSharedIngressPreservesSitesAndEndpointSafety(t *testing.T) {
	for _, dns := range []string{"udp", "tcp"} {
		raw, err := config(38808, []string{"212.34.151.212", "176.124.198.72"}, dns)
		if err != nil {
			t.Fatal(err)
		}
		for _, host := range []string{"insellers.su", "vpn.insellers.su", "cdn.insellers.su", "bot.insellers.su", "elcode.insellers.su", "hochu.insellers.su", "hochutusit.insellers.su", "sub.insellers.su"} {
			if got := testRoute(t, raw, host, "2606:4700:4700::1111", "curl"); got != "reject" {
				t.Errorf("IPv6 guard bypassed for %s: %s", host, got)
			}
			if got := testRoute(t, raw, host, "192.168.1.1", "curl"); got != "direct" {
				t.Errorf("LAN guard changed for %s: %s", host, got)
			}
			for _, ip := range []string{"212.34.151.212", "176.124.198.72"} {
				if got := testRoute(t, raw, host, ip, "curl"); got != "core" {
					t.Errorf("%s %s %s: got %s, want core", dns, host, ip, got)
				}
				for _, process := range []string{"xray", "xray.exe", "wireproxy", "wireproxy.exe", "naive", "naive.exe", "tuic", "tuic.exe", "mieru", "mieru.exe", "ins-helper", "ins-helper.exe"} {
					if got := testRoute(t, raw, host, ip, process); got != "direct" {
						t.Errorf("core process %s loop risk: %s", process, got)
					}
				}
			}
		}
		for _, host := range []string{"", "direct.insellers.su", "n2.insellers.su", "unknown.insellers.su", "insellers.su.example.org"} {
			if got := testRoute(t, raw, host, "212.34.151.212", "curl"); got != "direct" {
				t.Errorf("endpoint %q changed to %s", host, got)
			}
		}
		if got := testRoute(t, raw, "example.com", "93.184.215.14", "curl"); got != "core" {
			t.Errorf("default route %s", got)
		}
		if got := testRoute(t, raw, "", "192.168.1.1", "curl"); got != "direct" {
			t.Errorf("LAN route %s", got)
		}
	}
}

func TestExportRuntimeFixture(t *testing.T) {
	dir := os.Getenv("INSELLERS_HELPER_FIXTURE_DIR")
	if dir == "" {
		t.Skip("runtime fixture export not requested")
	}
	raw, err := config(10808, []string{"212.34.151.212", "176.124.198.72"}, "udp")
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "helper.json"), raw, 0600); err != nil {
		t.Fatal(err)
	}
}

func TestExactAppsAndProtectedTraffic(t *testing.T) {
	for platform, path := range map[string]string{
		"darwin":  "/Applications/Browser.app/Contents/MacOS/Browser",
		"windows": "C:\\Program Files\\Vendor\\Browser\\Application\\browser.exe",
	} {
		raw, err := configForApps(38808, []string{"192.0.2.7"}, "udp", []string{path}, platform)
		if err != nil {
			t.Fatal(err)
		}
		if dir := os.Getenv("INSELLERS_HELPER_FIXTURE_DIR"); dir != "" {
			if err := os.WriteFile(filepath.Join(dir, platform+".json"), raw, 0600); err != nil {
				t.Fatal(err)
			}
		}
		for _, c := range []struct{ process, domain, ip, proto, want string }{
			{path, "example.org", "192.0.2.9", "tls", "direct"},
			{path + "2", "example.org", "192.0.2.9", "tls", "core"},
			{"browser.exe", "example.org", "192.0.2.9", "tls", "core"},
			{"", "example.org", "192.0.2.9", "tls", "core"},
			{path, "vpn.insellers.su", "192.0.2.7", "tls", "core"},
			{path, "subdomain.insellers.su", "192.0.2.9", "tls", "core"},
			{path, "example.org", "192.0.2.9", "dns", "hijack-dns"},
			{path, "example.org", "2001:db8::1", "tls", "reject"},
		} {
			if got := testRoute(t, raw, c.domain, c.ip, c.process, c.proto); got != c.want {
				t.Errorf("%v got %s", c, got)
			}
		}
	}
}

func TestRefuseUnscopedSelections(t *testing.T) {
	for _, path := range []string{"", "browser", "*.exe", "/tmp/Browser", "/Applications/Browser.app/Contents/MacOS/Helper", "/Applications/Terminal.app/Contents/MacOS/Terminal", "C:\\Windows\\System32\\cmd.exe", "C:\\Program Files\\Node\\node.exe", "C:\\Program Files\\Vendor\\..\\Browser\\Browser.exe"} {
		for _, platform := range []string{"windows", "darwin", "linux"} {
			if _, err := appRules([]string{path}, platform); err == nil {
				t.Errorf("accepted %q for %s", path, platform)
			}
		}
	}
	if _, err := appRules(make([]string, 33), "darwin"); err == nil {
		t.Fatal("unbounded selection")
	}
}
