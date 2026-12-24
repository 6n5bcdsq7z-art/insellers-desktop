package main

import (
	"fmt"
	"strings"
	"unicode"
)

// Same restricted application locations as the native picker. The privileged
// helper never executes, reads, resolves or follows any path from a request.
func eligibleApp(path, platform string) bool {
	if len(path) > 512 || strings.ContainsAny(path, "*?<>|\"") || strings.IndexFunc(path, func(r rune) bool {
		return unicode.IsControl(r) || (r >= 0x202a && r <= 0x202e) || (r >= 0x2066 && r <= 0x2069)
	}) >= 0 {
		return false
	}
	s := strings.ToLower(path)
	if strings.Contains(s, "insellers") {
		return false
	}
	var name string
	switch platform {
	case "darwin":
		rest, ok := strings.CutPrefix(s, "/applications/")
		app, file, found := strings.Cut(rest, ".app/contents/macos/")
		if !ok || !found || strings.ContainsAny(app, "/\\:") || app != file {
			return false
		}
		name = file
	case "windows":
		rest, ok := strings.CutPrefix(s, "c:\\program files\\")
		if !ok {
			rest, ok = strings.CutPrefix(s, "c:\\program files (x86)\\")
		}
		if !ok || strings.ContainsAny(rest, "/:") || strings.HasPrefix(rest, "common files\\") || strings.HasPrefix(rest, "windows") {
			return false
		}
		parts := strings.Split(rest, "\\")
		if len(parts) < 2 {
			return false
		}
		name, ok = strings.CutSuffix(parts[len(parts)-1], ".exe")
		if !ok {
			return false
		}
		match := false
		for _, part := range parts[:len(parts)-1] {
			if part == "" || strings.HasSuffix(part, ".") || strings.HasSuffix(part, " ") {
				return false
			}
			if part == name {
				match = true
			}
		}
		if !match {
			return false
		}
	default:
		return false
	}
	switch name {
	case "", "java", "javaw", "node", "electron", "ruby", "perl", "bash", "sh", "pwsh", "powershell", "dotnet", "terminal", "cmd", "xray", "sing-box", "wireproxy", "ins-helper":
		return false
	}
	return !strings.HasPrefix(name, "python")
}

func appRules(paths []string, platform string) ([]any, error) {
	if len(paths) == 0 {
		return nil, nil
	}
	if len(paths) > 32 {
		return nil, fmt.Errorf("invalid app selection")
	}
	for _, path := range paths {
		if !eligibleApp(path, platform) {
			return nil, fmt.Errorf("invalid app selection")
		}
	}
	// Placed after DNS, IPv6, LAN, control-plane and server IP rules.
	// An unknown process or changed path keeps using core.
	return []any{
		map[string]any{"process_path": paths, "domain_suffix": []string{"insellers.su"}, "outbound": "core"},
		map[string]any{"process_path": paths, "outbound": "direct"},
	}, nil
}
