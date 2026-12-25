package main

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

var script = strings.Repeat("console.log('gula');", 100)

func get(t *testing.T, target string, headers map[string]string) *http.Response {
	t.Helper()
	server, err := newServer(fstest.MapFS{
		"index.html":         {Data: []byte("<!doctype html>")},
		"assets/index-1.js":  {Data: []byte(script)},
		"licenses/go.txt":    {Data: []byte("license")},
		"assets/font.woff2":  {Data: []byte("font")},
		"assets/style-1.css": {Data: []byte("a{}")},
	}, limits{})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodGet, target, nil)
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	recorder := httptest.NewRecorder()
	server.Handler.ServeHTTP(recorder, request)
	return recorder.Result()
}

func expectHeader(t *testing.T, response *http.Response, name, want string) {
	t.Helper()
	if got := response.Header.Get(name); got != want {
		t.Errorf("%s: got %q, want %q", name, got, want)
	}
}

func TestEveryPageResponseHasSecurityHeaders(t *testing.T) {
	for _, target := range []string{"/", "/assets/index-1.js", "/missing"} {
		response := get(t, target, nil)
		expectHeader(t, response, "Content-Security-Policy", contentSecurityPolicy)
		expectHeader(t, response, "Referrer-Policy", "no-referrer")
		expectHeader(t, response, "X-Content-Type-Options", "nosniff")
	}
}

func TestContentTypes(t *testing.T) {
	for target, want := range map[string]string{
		"/":                   "text/html; charset=utf-8",
		"/assets/index-1.js":  "text/javascript; charset=utf-8",
		"/assets/style-1.css": "text/css; charset=utf-8",
		"/assets/font.woff2":  "font/woff2",
		"/licenses/go.txt":    "text/plain; charset=utf-8",
	} {
		expectHeader(t, get(t, target, nil), "Content-Type", want)
	}
}

func TestOnlyHashedFilesAreCachedWithoutAsking(t *testing.T) {
	expectHeader(t, get(t, "/", nil), "Cache-Control", "no-cache")
	expectHeader(t, get(t, "/licenses/go.txt", nil), "Cache-Control", "no-cache")
	expectHeader(t, get(t, "/assets/index-1.js", nil), "Cache-Control", "public, max-age=31536000, immutable")
}

func TestUnchangedFilesAreNotSentAgain(t *testing.T) {
	etag := get(t, "/", nil).Header.Get("ETag")
	if etag == "" {
		t.Fatal("no ETag")
	}
	if got := get(t, "/", map[string]string{"If-None-Match": etag}).StatusCode; got != http.StatusNotModified {
		t.Errorf("same version: got %d, want 304", got)
	}
	if got := get(t, "/", map[string]string{"If-None-Match": `"old"`}).StatusCode; got != http.StatusOK {
		t.Errorf("older version: got %d, want 200", got)
	}
}

func TestCompressesOnlyForBrowsersThatAcceptIt(t *testing.T) {
	plain := get(t, "/assets/index-1.js", nil)
	for _, accepted := range []string{"gzip", "br, GZIP;q=0.5"} {
		response := get(t, "/assets/index-1.js", map[string]string{"Accept-Encoding": accepted})
		expectHeader(t, response, "Content-Encoding", "gzip")
		expectHeader(t, response, "Vary", "Accept-Encoding")
		if response.Header.Get("ETag") == plain.Header.Get("ETag") {
			t.Error("the compressed copy shares its ETag with the plain one")
		}
		reader, err := gzip.NewReader(response.Body)
		if err != nil {
			t.Fatal(err)
		}
		if body, err := io.ReadAll(reader); err != nil || string(body) != script {
			t.Errorf("%q: the script changed on the way (%v)", accepted, err)
		}
	}
	for _, refused := range []string{"", "br", "gzip;q=0", "gzip; q=0.0"} {
		response := get(t, "/assets/index-1.js", map[string]string{"Accept-Encoding": refused})
		expectHeader(t, response, "Content-Encoding", "")
		if body, _ := io.ReadAll(response.Body); string(body) != script {
			t.Errorf("%q: got a different script", refused)
		}
	}
}

func TestDirectoriesAreNotListed(t *testing.T) {
	for _, target := range []string{"/licenses/", "/licenses", "/assets/"} {
		if got := get(t, target, nil).StatusCode; got != http.StatusNotFound {
			t.Errorf("%s: got %d, want 404", target, got)
		}
	}
}
