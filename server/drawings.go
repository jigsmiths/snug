package main

import (
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
)

const (
	maxDrawingBytes = 8 << 20
	pngContentType  = "image/png"
	drawingFileMode = 0o600
)

var (
	drawingName       = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*\.png$`)
	errNotADrawing    = errors.New("a drawing is a PNG of at most 8 MiB")
	errBadDrawingName = errors.New("a drawing name is lowercase letters, digits and dashes, ending in .png")
	errNoSuchDrawing  = errors.New("no drawing has that name")
)

type drawingStore struct {
	dir string
}

func (s drawingStore) save(name string, from io.Reader) error {
	if !drawingName.MatchString(name) {
		return errBadDrawingName
	}
	image, err := io.ReadAll(io.LimitReader(from, maxDrawingBytes+1))
	if err != nil {
		return err
	}
	if len(image) > maxDrawingBytes || http.DetectContentType(image) != pngContentType {
		return errNotADrawing
	}
	if err := os.MkdirAll(s.dir, dataDirMode); err != nil {
		return err
	}
	temporary, err := os.CreateTemp(s.dir, "saving-*")
	if err != nil {
		return err
	}
	if err := errors.Join(writeAndSync(temporary, image), temporary.Close()); err != nil {
		return errors.Join(err, os.Remove(temporary.Name()))
	}
	if err := os.Chmod(temporary.Name(), drawingFileMode); err != nil {
		return errors.Join(err, os.Remove(temporary.Name()))
	}
	if err := os.Rename(temporary.Name(), filepath.Join(s.dir, name)); err != nil {
		return errors.Join(err, os.Remove(temporary.Name()))
	}
	return nil
}

func (s drawingStore) open(name string) (*os.File, error) {
	if !drawingName.MatchString(name) {
		return nil, errNoSuchDrawing
	}
	file, err := os.Open(filepath.Join(s.dir, name))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, errNoSuchDrawing
	}
	return file, err
}
