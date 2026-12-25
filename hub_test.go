package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

const testRoom = "AAAAAAAAAAAAAAAAAAAAAA"

func startHub(t *testing.T, ttl time.Duration) (*hub, string) {
	t.Helper()
	h := newHub(ttl)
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

func pair(t *testing.T, h *hub, url string) (*websocket.Conn, *websocket.Conn) {
	t.Helper()
	first := dial(t, url, host)
	waitForRooms(t, h, 1)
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
	h, url := startHub(t, time.Minute)
	first, second := pair(t, h, url)

	send(t, second, websocket.MessageBinary, "from guest")
	expectMessage(t, first, websocket.MessageBinary, "from guest")
	send(t, first, websocket.MessageBinary, "from host")
	expectMessage(t, second, websocket.MessageBinary, "from host")

	_ = second.Close(websocket.StatusNormalClosure, "")
	expectMessage(t, first, websocket.MessageText, string(peerLeft))
}

func TestPeersCannotForgeServerMessages(t *testing.T) {
	h, url := startHub(t, time.Minute)
	first, second := pair(t, h, url)
	send(t, second, websocket.MessageText, `{"type":"peer-joined"}`)
	expectMessage(t, first, websocket.MessageText, string(peerLeft))
}

func TestRejectsThirdPeerWithoutDisturbingTheRoom(t *testing.T) {
	h, url := startHub(t, time.Minute)
	first, second := pair(t, h, url)

	expectClose(t, dial(t, url, guest), statusRoomFull)
	expectClose(t, dial(t, url, host), statusRoomFull)

	send(t, second, websocket.MessageBinary, "still here")
	expectMessage(t, first, websocket.MessageBinary, "still here")
}

func TestLinkNeverWorksTwice(t *testing.T) {
	for _, leaver := range []role{host, guest} {
		t.Run(string(leaver)+" leaves", func(t *testing.T) {
			h, url := startHub(t, time.Minute)
			first, second := pair(t, h, url)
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
	expectClose(t, dial(t, url, host), statusRoomExpired)
	waitForRooms(t, h, 0)
}

func TestPingsWhileWaiting(t *testing.T) {
	h := newHub(time.Minute)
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
