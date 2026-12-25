package main

import (
	"net"
	"slices"
	"testing"
	"testing/fstest"
)

func TestNetworkAddressesComeBeforeLocalhost(t *testing.T) {
	local := []net.Addr{
		&net.IPNet{IP: net.IPv4(127, 0, 0, 1)},
		&net.IPNet{IP: net.ParseIP("fd00::1")},
		&net.IPNet{IP: net.IPv4(192, 168, 1, 5)},
	}
	for _, test := range []struct {
		listening net.IP
		local     []net.Addr
		want      []string
	}{
		{net.IPv6unspecified, local, []string{
			"open on your network: http://192.168.1.5:8080",
			"on this computer only: http://localhost:8080",
		}},
		{net.IPv4(127, 0, 0, 1), nil, []string{"on this computer only: http://localhost:8080"}},
		{net.IPv4(192, 168, 1, 5), nil, []string{"listening on http://192.168.1.5:8080"}},
	} {
		got := describeURLs(&net.TCPAddr{IP: test.listening, Port: 8080}, test.local)
		if !slices.Equal(got, test.want) {
			t.Errorf("%s: got %q, want %q", test.listening, got, test.want)
		}
	}
}

func TestIdleConnectionsAreClosed(t *testing.T) {
	server, err := newServer(fstest.MapFS{}, limits{})
	if err != nil {
		t.Fatal(err)
	}
	if server.IdleTimeout <= 0 || server.ReadHeaderTimeout <= 0 {
		t.Fatalf("idle timeout %s, header timeout %s", server.IdleTimeout, server.ReadHeaderTimeout)
	}
}
