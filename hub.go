package main

import (
	"context"
	"net/http"
	"net/netip"
	"regexp"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	roomTTL         = 10 * time.Minute
	writeTimeout    = 5 * time.Second
	pingInterval    = 30 * time.Second
	maxMessageBytes = 16 * 1024

	statusRoomFull    = websocket.StatusCode(4001)
	statusRoomExpired = websocket.StatusCode(4002)
	statusServerBusy  = websocket.StatusCode(4003)
)

var (
	roomPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{22}$`)
	roomOpened  = []byte(`{"type":"room-opened"}`)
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
	owner       netip.Prefix
	connections int
}

func (r *room) other(self role) *websocket.Conn {
	if self == host {
		return r.guest
	}
	return r.host
}

// Limiting rooms also limits connections, because each room holds at most two.
type limits struct {
	rooms, roomsPerAddress int
}

type hub struct {
	mu     sync.Mutex
	rooms  map[string]*room
	limits limits
	// Rooms that still have a connection, including spent ones that are no longer in rooms.
	held   int
	heldBy map[netip.Prefix]int
	ttl    time.Duration
	ping   time.Duration
}

func newHub(ttl time.Duration, limits limits) *hub {
	return &hub{
		rooms:  make(map[string]*room),
		limits: limits,
		heldBy: make(map[netip.Prefix]int),
		ttl:    ttl,
		ping:   pingInterval,
	}
}

func (h *hub) open(id string, conn *websocket.Conn, client netip.Prefix) (*room, websocket.StatusCode) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[id] != nil {
		return nil, statusRoomFull
	}
	if h.held >= h.limits.rooms || h.heldBy[client] >= h.limits.roomsPerAddress {
		return nil, statusServerBusy
	}
	h.held++
	h.heldBy[client]++
	created := &room{host: conn, owner: client, connections: 1}
	h.rooms[id] = created
	return created, 0
}

func (h *hub) enter(id string, conn *websocket.Conn, _ netip.Prefix) (*room, websocket.StatusCode) {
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
	found.connections++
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

// The other side may stay connected after a room is spent, so the room counts until both are gone.
func (h *hub) release(r *room) {
	h.mu.Lock()
	defer h.mu.Unlock()
	r.connections--
	if r.connections > 0 {
		return
	}
	h.held--
	h.heldBy[r.owner]--
	if h.heldBy[r.owner] == 0 {
		delete(h.heldBy, r.owner)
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

// Reverse proxies drop quiet connections, often long before a waiting room expires.
func (h *hub) keepAlive(ctx context.Context, conn *websocket.Conn) {
	ticker := time.NewTicker(h.ping)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			// A missing answer is not a reason to hang up: phones pause pages in the background.
			pingCtx, cancel := context.WithTimeout(ctx, writeTimeout)
			_ = conn.Ping(pingCtx)
			cancel()
		}
	}
}

func (h *hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	id, self := r.URL.Query().Get("room"), role(r.URL.Query().Get("role"))
	join := map[role]func(string, *websocket.Conn, netip.Prefix) (*room, websocket.StatusCode){
		host:  h.open,
		guest: h.enter,
	}[self]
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

	joined, refused := join(id, conn, clientOf(r))
	if joined == nil {
		_ = conn.Close(refused, "")
		return
	}
	defer h.release(joined)
	defer h.sendToOther(joined, self, websocket.MessageText, peerLeft)
	defer h.spend(id, joined)
	if self == guest {
		h.sendToOther(joined, self, websocket.MessageText, peerJoined)
	} else {
		// The page shows its code only now, because a guest who comes before the room exists is turned away.
		h.sendToOther(joined, guest, websocket.MessageText, roomOpened)
	}

	expiry := time.AfterFunc(h.ttl, func() { _ = conn.Close(statusRoomExpired, "") })
	defer expiry.Stop()
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	go h.keepAlive(ctx, conn)
	for {
		kind, message, err := conn.Read(ctx)
		if err != nil || kind != websocket.MessageBinary {
			return
		}
		h.sendToOther(joined, self, websocket.MessageBinary, message)
	}
}
