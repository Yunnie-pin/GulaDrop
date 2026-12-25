package main

import (
	"context"
	"net/http"
	"regexp"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	roomTTL         = 10 * time.Minute
	writeTimeout    = 5 * time.Second
	maxMessageBytes = 16 * 1024

	statusRoomFull    = websocket.StatusCode(4001)
	statusRoomExpired = websocket.StatusCode(4002)
)

var (
	roomPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{22}$`)
	peerJoined  = []byte(`{"type":"peer-joined"}`)
	peerLeft    = []byte(`{"type":"peer-left"}`)
)

type role string

const (
	host  role = "host"
	guest role = "guest"
)

type room struct {
	host, guest *websocket.Conn
}

func (r *room) other(self role) *websocket.Conn {
	if self == host {
		return r.guest
	}
	return r.host
}

type hub struct {
	mu    sync.Mutex
	rooms map[string]*room
	ttl   time.Duration
}

func newHub(ttl time.Duration) *hub {
	return &hub{rooms: make(map[string]*room), ttl: ttl}
}

func (h *hub) open(id string, conn *websocket.Conn) (*room, websocket.StatusCode) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[id] != nil {
		return nil, statusRoomFull
	}
	created := &room{host: conn}
	h.rooms[id] = created
	return created, 0
}

func (h *hub) enter(id string, conn *websocket.Conn) (*room, websocket.StatusCode) {
	h.mu.Lock()
	defer h.mu.Unlock()
	found := h.rooms[id]
	if found == nil {
		return nil, statusRoomExpired
	}
	if found.guest != nil {
		return nil, statusRoomFull
	}
	found.guest = conn
	return found, 0
}

// A room is spent as soon as either side leaves, so a link never works twice.
func (h *hub) spend(id string, r *room) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[id] == r {
		delete(h.rooms, id)
	}
}

func (h *hub) sendToOther(r *room, from role, kind websocket.MessageType, message []byte) {
	h.mu.Lock()
	peer := r.other(from)
	h.mu.Unlock()
	if peer == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), writeTimeout)
	defer cancel()
	_ = peer.Write(ctx, kind, message)
}

func (h *hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	id, self := r.URL.Query().Get("room"), role(r.URL.Query().Get("role"))
	join := map[role]func(string, *websocket.Conn) (*room, websocket.StatusCode){host: h.open, guest: h.enter}[self]
	if join == nil || !roomPattern.MatchString(id) {
		http.Error(w, "invalid room or role", http.StatusBadRequest)
		return
	}
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	defer conn.CloseNow()
	conn.SetReadLimit(maxMessageBytes)

	joined, refused := join(id, conn)
	if joined == nil {
		_ = conn.Close(refused, "")
		return
	}
	defer h.sendToOther(joined, self, websocket.MessageText, peerLeft)
	defer h.spend(id, joined)
	if self == guest {
		h.sendToOther(joined, self, websocket.MessageText, peerJoined)
	}

	expiry := time.AfterFunc(h.ttl, func() { _ = conn.Close(statusRoomExpired, "") })
	defer expiry.Stop()
	for {
		kind, message, err := conn.Read(r.Context())
		if err != nil || kind != websocket.MessageBinary {
			return
		}
		h.sendToOther(joined, self, websocket.MessageBinary, message)
	}
}
