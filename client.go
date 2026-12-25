package main

import (
	"net/http"
	"net/netip"
	"strings"
)

// clientOf returns the network a request comes from. Behind a reverse proxy, every request has the proxy's address,
// so a private address is replaced by the one it reports. Public addresses are final: nobody on the internet can
// choose their own.
func clientOf(r *http.Request) netip.Prefix {
	remote, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return netip.Prefix{}
	}
	client := remote.Addr().Unmap()
	// Each proxy adds the address it saw to the end.
	reported := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(reported) - 1; i >= 0 && (client.IsPrivate() || client.IsLoopback()); i-- {
		addr, err := netip.ParseAddr(strings.TrimSpace(reported[i]))
		if err != nil {
			break
		}
		client = addr.Unmap()
	}
	bits := 32
	if client.Is6() {
		// One IPv6 connection usually has a whole /64 to pick addresses from.
		bits = 64
	}
	network, _ := client.WithZone("").Prefix(bits)
	return network
}
