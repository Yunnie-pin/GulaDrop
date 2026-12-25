package main

import (
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"time"

	"github.com/Yunnie-pin/GulaDrop/web"
)

func main() {
	addr := flag.String("addr", ":8080", "address to listen on")
	flag.Parse()

	frontend, err := web.Files()
	if err != nil {
		log.Fatal(err)
	}
	server, err := newServer(frontend)
	if err != nil {
		log.Fatal(err)
	}

	listener, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	listening := listener.Addr().(*net.TCPAddr)
	var local []net.Addr
	if listening.IP.IsUnspecified() {
		// Without this list, the program still runs and prints localhost.
		local, _ = net.InterfaceAddrs()
	}
	for _, line := range describeURLs(listening, local) {
		log.Print(line)
	}

	log.Fatal(server.Serve(listener))
}

func newServer(frontend fs.FS) (*http.Server, error) {
	page, err := newPage(frontend)
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("GET /ws", newHub(roomTTL))
	mux.Handle("GET /", page)
	return &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 2 * time.Minute}, nil
}

// The network addresses come first, because a phone cannot open a code made on localhost.
func describeURLs(listening *net.TCPAddr, local []net.Addr) []string {
	var lines []string
	for _, addr := range local {
		if ip, ok := addr.(*net.IPNet); ok && ip.IP.IsPrivate() && ip.IP.To4() != nil {
			lines = append(lines, fmt.Sprintf("open on your network: http://%s:%d", ip.IP, listening.Port))
		}
	}
	if listening.IP.IsUnspecified() || listening.IP.IsLoopback() {
		return append(lines, fmt.Sprintf("on this computer only: http://localhost:%d", listening.Port))
	}
	return append(lines, fmt.Sprintf("listening on http://%s", listening))
}
