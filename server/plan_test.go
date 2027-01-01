package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestStoreStartsEmpty(t *testing.T) {
	store := planStore{dir: t.TempDir()}

	_, found, err := store.current()

	if err != nil || found {
		t.Fatalf("found %v, err %v", found, err)
	}
	if revision, err := store.revision(); err != nil || revision != 0 {
		t.Fatalf("revision %d, err %v", revision, err)
	}
}

func TestStoreSavesAndReadsBack(t *testing.T) {
	store := planStore{dir: t.TempDir()}

	revision, err := store.saveIfAt(0, []byte(`{"name":"first"}`))
	if err != nil || revision != 1 {
		t.Fatalf("save: revision %d, err %v", revision, err)
	}

	saved, found, err := store.current()
	if err != nil || !found || saved.Revision != 1 || string(saved.Plan) != `{"name":"first"}` {
		t.Fatalf("got %+v, found %v, err %v", saved, found, err)
	}
}

func TestStoreRefusesStaleBase(t *testing.T) {
	store := planStore{dir: t.TempDir()}
	mustSave(t, &store, 0, `{"name":"first"}`)
	mustSave(t, &store, 1, `{"name":"theirs"}`)

	current, err := store.saveIfAt(1, []byte(`{"name":"mine"}`))

	if !errors.Is(err, errStale) || current != 2 {
		t.Fatalf("got revision %d, err %v", current, err)
	}
	if saved, _, _ := store.current(); string(saved.Plan) != `{"name":"theirs"}` {
		t.Fatalf("stored plan changed to %q", saved.Plan)
	}
}

func TestStoreKeepsOnlyRecentRevisions(t *testing.T) {
	store := planStore{dir: t.TempDir()}
	const saves = keptRevisions + 5
	for base := range saves {
		mustSave(t, &store, base, fmt.Sprintf(`{"save":%d}`, base+1))
	}

	files, err := os.ReadDir(store.dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(files) != keptRevisions {
		t.Fatalf("kept %d files, want %d", len(files), keptRevisions)
	}
	if revision, _ := store.revision(); revision != saves {
		t.Fatalf("current revision %d, want %d", revision, saves)
	}
}

func TestStoreContinuesAfterRestart(t *testing.T) {
	dir := t.TempDir()
	before := planStore{dir: dir}
	mustSave(t, &before, 0, `{"name":"first"}`)

	after := planStore{dir: dir}

	if revision, err := after.saveIfAt(1, []byte(`{"name":"second"}`)); err != nil || revision != 2 {
		t.Fatalf("got revision %d, err %v", revision, err)
	}
}

func TestAPIHasNoPlanAtFirst(t *testing.T) {
	api := newAPI(t)

	response := api.do(t, http.MethodGet, "/api/plan", "", "")

	if response.Code != http.StatusNoContent {
		t.Fatalf("status %d", response.Code)
	}
}

func TestAPISavesAndServesThePlan(t *testing.T) {
	api := newAPI(t)

	put := api.do(t, http.MethodPut, "/api/plan", `"0"`, `{"name":"ours"}`)
	if put.Code != http.StatusOK || revisionIn(t, put) != 1 {
		t.Fatalf("put: status %d, body %s", put.Code, put.Body)
	}

	get := api.do(t, http.MethodGet, "/api/plan", "", "")
	var stored struct {
		Revision int
		Plan     struct{ Name string }
	}
	if err := json.Unmarshal(get.Body.Bytes(), &stored); err != nil {
		t.Fatal(err)
	}
	if stored.Revision != 1 || stored.Plan.Name != "ours" {
		t.Fatalf("got %+v", stored)
	}
	if revision := revisionIn(t, api.do(t, http.MethodGet, "/api/plan/revision", "", "")); revision != 1 {
		t.Fatalf("revision %d", revision)
	}
}

func TestAPIRefusesASaveOverAnUnseenChange(t *testing.T) {
	api := newAPI(t)
	api.do(t, http.MethodPut, "/api/plan", `"0"`, `{"name":"first"}`)
	api.do(t, http.MethodPut, "/api/plan", `"1"`, `{"name":"theirs"}`)

	response := api.do(t, http.MethodPut, "/api/plan", `"1"`, `{"name":"mine"}`)

	if response.Code != http.StatusPreconditionFailed || revisionIn(t, response) != 2 {
		t.Fatalf("status %d, body %s", response.Code, response.Body)
	}
}

func TestAPIRejectsBadSaves(t *testing.T) {
	cases := []struct {
		name, ifMatch, body string
		want                int
	}{
		{"no base revision", "", `{}`, http.StatusPreconditionRequired},
		{"base is not a number", `"latest"`, `{}`, http.StatusBadRequest},
		{"body is not JSON", `"0"`, `{"name":`, http.StatusBadRequest},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			api := newAPI(t)

			response := api.do(t, http.MethodPut, "/api/plan", c.ifMatch, c.body)

			if response.Code != c.want {
				t.Fatalf("status %d, want %d", response.Code, c.want)
			}
		})
	}
}

func TestServesTheApp(t *testing.T) {
	static := t.TempDir()
	if err := os.WriteFile(static+"/index.html", []byte("<title>snug</title>"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := newHandler(&planStore{dir: t.TempDir()}, drawingStore{dir: t.TempDir()}, static)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/", nil))

	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "snug") {
		t.Fatalf("status %d, body %s", response.Code, response.Body)
	}
}

type api struct{ handler http.Handler }

func newAPI(t *testing.T) api {
	t.Helper()
	return api{newHandler(&planStore{dir: t.TempDir()}, drawingStore{dir: t.TempDir()}, t.TempDir())}
}

func (a api) do(t *testing.T, method, path, ifMatch, body string) *httptest.ResponseRecorder {
	t.Helper()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	if ifMatch != "" {
		request.Header.Set("If-Match", ifMatch)
	}
	response := httptest.NewRecorder()
	a.handler.ServeHTTP(response, request)
	return response
}

func revisionIn(t *testing.T, response *httptest.ResponseRecorder) int {
	t.Helper()
	var body struct{ Revision int }
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatalf("%v in %s", err, response.Body)
	}
	return body.Revision
}

func mustSave(t *testing.T, store *planStore, base int, plan string) {
	t.Helper()
	if _, err := store.saveIfAt(base, []byte(plan)); err != nil {
		t.Fatal(err)
	}
}
