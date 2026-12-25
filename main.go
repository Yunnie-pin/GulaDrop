package main

import (
	"flag"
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

	mux := http.NewServeMux()
	mux.Handle("/ws", newHub(roomTTL))
	mux.Handle("/", http.FileServerFS(frontend))

	listener, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	logURLs(listener.Addr().(*net.TCPAddr))

	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(server.Serve(listener))
}

func logURLs(listening *net.TCPAddr) {
	log.Printf("listening on http://localhost:%d", listening.Port)
	if !listening.IP.IsUnspecified() {
		return
	}
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return
	}
	for _, addr := range addrs {
		if ip, ok := addr.(*net.IPNet); ok && ip.IP.IsPrivate() && ip.IP.To4() != nil {
			log.Printf("on your network: http://%s:%d", ip.IP, listening.Port)
		}
	}
}
