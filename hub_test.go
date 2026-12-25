package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

const testRoom = "AAAAAAAAAAAAAAAAAAAAAA"

var roomy = limits{rooms: 100, roomsPerAddress: 100}

func startHub(t *testing.T, ttl time.Duration) (*hub, string) {
	t.Helper()
	return startLimitedHub(t, ttl, roomy)
}

func startLimitedHub(t *testing.T, ttl time.Duration, limits limits) (*hub, string) {
	t.Helper()
	h := newHub(ttl, limits)
	server := httptest.NewServer(h)
	t.Cleanup(server.Close)
	return h, server.URL
}

func testContext(t *testing.T) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func dial(t *testing.T, url string, as role) *websocket.Conn {
	t.Helper()
	conn, _, err := websocket.Dial(testContext(t), url+"?room="+testRoom+"&role="+string(as), nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.CloseNow() })
	return conn
}

func waitForRooms(t *testing.T, h *hub, want int) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		h.mu.Lock()
		got := len(h.rooms)
		h.mu.Unlock()
		if got == want {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("never reached %d rooms", want)
}

func pair(t *testing.T, url string) (*websocket.Conn, *websocket.Conn) {
	t.Helper()
	first := dial(t, url, host)
	expectMessage(t, first, websocket.MessageText, string(roomOpened))
	second := dial(t, url, guest)
	expectMessage(t, first, websocket.MessageText, string(peerJoined))
	return first, second
}

func send(t *testing.T, conn *websocket.Conn, kind websocket.MessageType, message string) {
	t.Helper()
	if err := conn.Write(testContext(t), kind, []byte(message)); err != nil {
		t.Fatal(err)
	}
}

func expectMessage(t *testing.T, conn *websocket.Conn, wantKind websocket.MessageType, want string) {
	t.Helper()
	kind, got, err := conn.Read(testContext(t))
	if err != nil {
		t.Fatal(err)
	}
	if kind != wantKind || string(got) != want {
		t.Fatalf("got %v %s, want %v %s", kind, got, wantKind, want)
	}
}

func expectClose(t *testing.T, conn *websocket.Conn, want websocket.StatusCode) {
	t.Helper()
	_, _, err := conn.Read(testContext(t))
	if websocket.CloseStatus(err) != want {
		t.Fatalf("got %v, want close status %d", err, want)
	}
}

func TestRelaysOnlyToTheOtherPeer(t *testing.T) {
	_, url := startHub(t, time.Minute)
	first, second := pair(t, url)

	send(t, second, websocket.MessageBinary, "from guest")
	expectMessage(t, first, websocket.MessageBinary, "from guest")
	send(t, first, websocket.MessageBinary, "from host")
	expectMessage(t, second, websocket.MessageBinary, "from host")

	_ = second.Close(websocket.StatusNormalClosure, "")
	expectMessage(t, first, websocket.MessageText, string(peerLeft))
}

func TestPeersCannotForgeServerMessages(t *testing.T) {
	_, url := startHub(t, time.Minute)
	first, second := pair(t, url)
	send(t, second, websocket.MessageText, `{"type":"peer-joined"}`)
	expectMessage(t, first, websocket.MessageText, string(peerLeft))
}

func TestRejectsThirdPeerWithoutDisturbingTheRoom(t *testing.T) {
	_, url := startHub(t, time.Minute)
	first, second := pair(t, url)

	expectClose(t, dial(t, url, guest), statusRoomFull)
	expectClose(t, dial(t, url, host), statusRoomFull)

	send(t, second, websocket.MessageBinary, "still here")
	expectMessage(t, first, websocket.MessageBinary, "still here")
}

func TestLinkNeverWorksTwice(t *testing.T) {
	for _, leaver := range []role{host, guest} {
		t.Run(string(leaver)+" leaves", func(t *testing.T) {
			h, url := startHub(t, time.Minute)
			first, second := pair(t, url)
			_ = map[role]*websocket.Conn{host: first, guest: second}[leaver].CloseNow()
			waitForRooms(t, h, 0)
			expectClose(t, dial(t, url, guest), statusRoomExpired)
		})
	}
}

func TestGuestCannotCreateARoom(t *testing.T) {
	h, url := startHub(t, time.Minute)
	expectClose(t, dial(t, url, guest), statusRoomExpired)
	waitForRooms(t, h, 0)
}

func TestUnusedRoomExpires(t *testing.T) {
	h, url := startHub(t, 50*time.Millisecond)
	conn := dial(t, url, host)
	expectMessage(t, conn, websocket.MessageText, string(roomOpened))
	expectClose(t, conn, statusRoomExpired)
	waitForRooms(t, h, 0)
}

// dialFrom connects the way a reverse proxy on this computer does for a visitor.
func dialFrom(t *testing.T, url, address, room string, as role) *websocket.Conn {
	t.Helper()
	header := http.Header{"X-Forwarded-For": {address}}
	target := url + "?room=" + room + "&role=" + string(as)
	conn, _, err := websocket.Dial(testContext(t), target, &websocket.DialOptions{HTTPHeader: header})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.CloseNow() })
	return conn
}

func waitForHeld(t *testing.T, h *hub, want int) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		h.mu.Lock()
		held, addresses := h.held, len(h.heldBy)
		h.mu.Unlock()
		if held == want && (want > 0 || addresses == 0) {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("never held %d rooms", want)
}

func numberedRoom(n int) string { return fmt.Sprintf("%022d", n) }

func TestOneAddressCannotTakeEveryRoom(t *testing.T) {
	h, url := startLimitedHub(t, time.Minute, limits{rooms: 10, roomsPerAddress: 2})
	first := dialFrom(t, url, "203.0.113.1", numberedRoom(1), host)
	dialFrom(t, url, "203.0.113.1", numberedRoom(2), host)
	waitForHeld(t, h, 2)

	expectClose(t, dialFrom(t, url, "203.0.113.1", numberedRoom(3), host), statusServerBusy)
	dialFrom(t, url, "203.0.113.2", numberedRoom(3), host)
	waitForHeld(t, h, 3)

	_ = first.CloseNow()
	waitForHeld(t, h, 2)
	dialFrom(t, url, "203.0.113.1", numberedRoom(4), host)
	waitForHeld(t, h, 3)
}

func TestAFullServerStillLetsGuestsIn(t *testing.T) {
	_, url := startLimitedHub(t, time.Minute, limits{rooms: 1, roomsPerAddress: 1})
	first := dialFrom(t, url, "203.0.113.1", numberedRoom(1), host)
	expectMessage(t, first, websocket.MessageText, string(roomOpened))
	expectClose(t, dialFrom(t, url, "203.0.113.2", numberedRoom(2), host), statusServerBusy)

	dialFrom(t, url, "203.0.113.1", numberedRoom(1), guest)
	expectMessage(t, first, websocket.MessageText, string(peerJoined))
}

func TestASpentRoomCountsUntilBothSidesAreGone(t *testing.T) {
	for _, leaver := range []role{host, guest} {
		t.Run(string(leaver)+" leaves first", func(t *testing.T) {
			h, url := startLimitedHub(t, time.Minute, limits{rooms: 1, roomsPerAddress: 1})
			first, second := pair(t, url)
			leaving, staying := first, second
			if leaver == guest {
				leaving, staying = second, first
			}
			_ = leaving.CloseNow()
			expectMessage(t, staying, websocket.MessageText, string(peerLeft))
			waitForRooms(t, h, 0)
			expectClose(t, dialFrom(t, url, "203.0.113.2", numberedRoom(2), host), statusServerBusy)

			_ = staying.CloseNow()
			waitForHeld(t, h, 0)
		})
	}
}

func TestPingsWhileWaiting(t *testing.T) {
	h := newHub(time.Minute, roomy)
	h.ping = 10 * time.Millisecond
	server := httptest.NewServer(h)
	t.Cleanup(server.Close)

	pings := make(chan struct{}, 100)
	conn, _, err := websocket.Dial(testContext(t), server.URL+"?role=host&room="+testRoom, &websocket.DialOptions{
		OnPingReceived: func(context.Context, []byte) bool {
			select {
			case pings <- struct{}{}:
			default:
			}
			return true
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.CloseNow() })
	expectMessage(t, conn, websocket.MessageText, string(roomOpened))
	conn.CloseRead(testContext(t))
	for range 3 {
		select {
		case <-pings:
		case <-time.After(5 * time.Second):
			t.Fatal("no ping while waiting for the other device")
		}
	}
}

func TestRejectsInvalidRoomsAndRoles(t *testing.T) {
	_, url := startHub(t, time.Minute)
	for _, query := range []string{
		"role=host",
		"role=host&room=room1",
		"role=host&room=" + strings.Repeat("A", 23),
		"role=host&room=" + strings.Repeat("!", 22),
		"room=" + testRoom,
		"role=admin&room=" + testRoom,
	} {
		response, err := http.Get(url + "?" + query)
		if err != nil {
			t.Fatal(err)
		}
		_ = response.Body.Close()
		if response.StatusCode != http.StatusBadRequest {
			t.Errorf("%s: got %d, want 400", query, response.StatusCode)
		}
	}
}

func TestRejectsOtherOrigins(t *testing.T) {
	_, url := startHub(t, time.Minute)
	header := http.Header{"Origin": {"https://evil.example"}}
	conn, _, err := websocket.Dial(testContext(t), url+"?role=host&room="+testRoom, &websocket.DialOptions{HTTPHeader: header})
	if err == nil {
		_ = conn.CloseNow()
		t.Fatal("cross-origin connection was accepted")
	}
}
