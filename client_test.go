package main

import (
	"net/http"
	"testing"
)

func TestClientOf(t *testing.T) {
	for _, test := range []struct {
		name, remote string
		forwarded    []string
		want         string
	}{
		{"direct", "203.0.113.1:5000", nil, "203.0.113.1/32"},
		{"on the local network", "192.168.1.5:5000", nil, "192.168.1.5/32"},
		{"behind a proxy", "172.17.0.2:5000", []string{"203.0.113.1"}, "203.0.113.1/32"},
		{"behind a proxy on the local network", "127.0.0.1:5000", []string{"192.168.1.5"}, "192.168.1.5/32"},
		{"behind two proxies", "[::1]:5000", []string{"203.0.113.1, 10.0.0.3"}, "203.0.113.1/32"},
		{"behind two proxies with a header each", "[::1]:5000", []string{"203.0.113.1", "10.0.0.3"}, "203.0.113.1/32"},
		{"forged without a proxy", "203.0.113.1:5000", []string{"198.51.100.9"}, "203.0.113.1/32"},
		{"forged behind a proxy", "172.17.0.2:5000", []string{"198.51.100.9, 203.0.113.1"}, "203.0.113.1/32"},
		{"unreadable header", "172.17.0.2:5000", []string{"203.0.113.1, unknown"}, "172.17.0.2/32"},
		{"IPv6", "[2001:db8:1:2:3:4:5:6]:5000", nil, "2001:db8:1:2::/64"},
		{"IPv6 with a zone", "[fe80::1%eth0]:5000", nil, "fe80::/64"},
		{"IPv4 written as IPv6", "[::ffff:203.0.113.1]:5000", nil, "203.0.113.1/32"},
	} {
		request := &http.Request{RemoteAddr: test.remote, Header: http.Header{"X-Forwarded-For": test.forwarded}}
		if got := clientOf(request).String(); got != test.want {
			t.Errorf("%s: got %s, want %s", test.name, got, test.want)
		}
	}
}
