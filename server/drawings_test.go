package main

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const smallestPNG = "\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"

func TestServesAnUploadedDrawing(t *testing.T) {
	api := newAPI(t)

	saved := api.do(t, http.MethodPut, "/api/drawings/ground.png", "", smallestPNG)
	if saved.Code != http.StatusNoContent {
		t.Fatalf("upload: status %d, body %s", saved.Code, saved.Body)
	}
	served := api.do(t, http.MethodGet, "/plans/ground.png", "", "")

	if served.Code != http.StatusOK || served.Body.String() != smallestPNG {
		t.Fatalf("status %d, %d bytes", served.Code, served.Body.Len())
	}
	if got := served.Header().Get("Content-Type"); got != "image/png" {
		t.Fatalf("content type %q", got)
	}
}

func TestADrawingThatWasNeverUploadedIsNotFound(t *testing.T) {
	served := newAPI(t).do(t, http.MethodGet, "/plans/first.png", "", "")

	if served.Code != http.StatusNotFound {
		t.Fatalf("status %d", served.Code)
	}
}

func TestRejectsAnUploadThatIsNotAPNG(t *testing.T) {
	saved := newAPI(t).do(t, http.MethodPut, "/api/drawings/ground.png", "", "<html>")

	if saved.Code != http.StatusBadRequest {
		t.Fatalf("status %d", saved.Code)
	}
}

func TestRejectsAnUploadOverTheSizeLimit(t *testing.T) {
	tooBig := smallestPNG + strings.Repeat("x", maxDrawingBytes)

	saved := newAPI(t).do(t, http.MethodPut, "/api/drawings/ground.png", "", tooBig)

	if saved.Code != http.StatusBadRequest {
		t.Fatalf("status %d", saved.Code)
	}
}

func TestADrawingNameCannotReachOutsideItsFolder(t *testing.T) {
	data := t.TempDir()
	secret := filepath.Join(data, "00000001.json")
	if err := os.WriteFile(secret, []byte(smallestPNG), 0o600); err != nil {
		t.Fatal(err)
	}
	api := api{newHandler(&planStore{dir: data}, drawingStore{dir: filepath.Join(data, "drawings")}, t.TempDir())}

	for _, name := range []string{"..%2F00000001.json", "%2E%2E%2F00000001.json", "a%2Fb.png", "Ground.PNG", ".png"} {
		if got := api.do(t, http.MethodGet, "/plans/"+name, "", ""); got.Code != http.StatusNotFound {
			t.Errorf("GET %s: status %d", name, got.Code)
		}
		if got := api.do(t, http.MethodPut, "/api/drawings/"+name, "", smallestPNG); got.Code != http.StatusBadRequest {
			t.Errorf("PUT %s: status %d", name, got.Code)
		}
	}
}
