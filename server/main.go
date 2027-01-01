package main

import (
	"encoding/json"
	"errors"
	"flag"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	maxPlanBytes      = 16 << 20
	readHeaderTimeout = 10 * time.Second
	dataDirMode       = 0o700
	drawingsFolder    = "drawings"
)

func main() {
	addr := flag.String("addr", ":8080", "address to listen on")
	data := flag.String("data", "/data", "directory that holds the saved plan")
	static := flag.String("static", "/app", "directory that holds the built app")
	flag.Parse()

	if err := os.MkdirAll(*data, dataDirMode); err != nil {
		log.Fatal(err)
	}
	server := &http.Server{
		Addr:              *addr,
		Handler:           newHandler(&planStore{dir: *data}, drawingStore{dir: filepath.Join(*data, drawingsFolder)}, *static),
		ReadHeaderTimeout: readHeaderTimeout,
	}
	log.Printf("snug is listening on %s", *addr)
	log.Fatal(server.ListenAndServe())
}

func newHandler(store *planStore, drawings drawingStore, static string) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/plan", func(w http.ResponseWriter, _ *http.Request) {
		saved, found, err := store.current()
		switch {
		case err != nil:
			serverError(w, err)
		case !found:
			w.WriteHeader(http.StatusNoContent)
		default:
			respond(w, http.StatusOK, saved)
		}
	})
	mux.HandleFunc("GET /api/plan/revision", func(w http.ResponseWriter, _ *http.Request) {
		revision, err := store.revision()
		if err != nil {
			serverError(w, err)
			return
		}
		respond(w, http.StatusOK, atRevision{revision})
	})
	mux.HandleFunc("PUT /api/plan", func(w http.ResponseWriter, r *http.Request) {
		ifMatch := r.Header.Get("If-Match")
		if ifMatch == "" {
			http.Error(w, "If-Match must name the revision this save is based on", http.StatusPreconditionRequired)
			return
		}
		expected, err := strconv.Atoi(strings.Trim(ifMatch, `"`))
		if err != nil {
			http.Error(w, "If-Match must be a revision number", http.StatusBadRequest)
			return
		}
		plan, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxPlanBytes))
		if err != nil || !json.Valid(plan) {
			http.Error(w, "the plan must be JSON of at most 16 MiB", http.StatusBadRequest)
			return
		}
		revision, err := store.saveIfAt(expected, plan)
		switch {
		case errors.Is(err, errStale):
			respond(w, http.StatusPreconditionFailed, atRevision{revision})
		case err != nil:
			serverError(w, err)
		default:
			respond(w, http.StatusOK, atRevision{revision})
		}
	})
	mux.HandleFunc("PUT /api/drawings/{name}", func(w http.ResponseWriter, r *http.Request) {
		err := drawings.save(r.PathValue("name"), r.Body)
		switch {
		case errors.Is(err, errNotADrawing), errors.Is(err, errBadDrawingName):
			http.Error(w, err.Error(), http.StatusBadRequest)
		case err != nil:
			serverError(w, err)
		default:
			w.WriteHeader(http.StatusNoContent)
		}
	})
	mux.HandleFunc("GET /plans/{name}", func(w http.ResponseWriter, r *http.Request) {
		drawing, err := drawings.open(r.PathValue("name"))
		switch {
		case errors.Is(err, errNoSuchDrawing):
			http.NotFound(w, r)
		case err != nil:
			serverError(w, err)
		default:
			defer func() { _ = drawing.Close() }()
			w.Header().Set("Content-Type", pngContentType)
			w.Header().Set("Cache-Control", "private, no-cache")
			http.ServeContent(w, r, "", time.Time{}, drawing)
		}
	})
	mux.Handle("/", http.FileServer(http.Dir(static)))
	return mux
}

type atRevision struct {
	Revision int `json:"revision"`
}

func respond(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("writing a response: %v", err)
	}
}

func serverError(w http.ResponseWriter, err error) {
	log.Printf("plan store: %v", err)
	http.Error(w, "the plan store failed", http.StatusInternalServerError)
}
