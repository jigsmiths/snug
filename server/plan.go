package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
)

const (
	keptRevisions     = 20
	revisionExtension = ".json"
	revisionNameWidth = 8
)

var errStale = errors.New("the plan has changed since that revision")

type planStore struct {
	dir string
	mu  sync.Mutex
}

type savedPlan struct {
	Revision int             `json:"revision"`
	Plan     json.RawMessage `json:"plan"`
}

func (s *planStore) current() (saved savedPlan, found bool, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	saves, err := s.savesSoFar()
	if err != nil || saves == 0 {
		return savedPlan{}, false, err
	}
	plan, err := os.ReadFile(s.path(saves))
	return savedPlan{Revision: saves, Plan: plan}, err == nil, err
}

func (s *planStore) revision() (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.savesSoFar()
}

func (s *planStore) saveIfAt(expected int, plan []byte) (revision int, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	saves, err := s.savesSoFar()
	if err != nil {
		return 0, err
	}
	if expected != saves {
		return saves, errStale
	}
	next := saves + 1
	if err := s.writeAtomically(s.path(next), plan); err != nil {
		return 0, err
	}
	return next, s.dropOldRevisions()
}

func (s *planStore) savesSoFar() (int, error) {
	revisions, err := s.revisions()
	if err != nil || len(revisions) == 0 {
		return 0, err
	}
	return revisions[len(revisions)-1], nil
}

func (s *planStore) revisions() ([]int, error) {
	files, err := os.ReadDir(s.dir)
	if err != nil {
		return nil, err
	}
	var revisions []int
	for _, file := range files {
		name, isRevision := strings.CutSuffix(file.Name(), revisionExtension)
		if !isRevision {
			continue
		}
		revision, err := strconv.Atoi(name)
		if err != nil {
			return nil, fmt.Errorf("unexpected file %s in the plan directory", file.Name())
		}
		revisions = append(revisions, revision)
	}
	slices.Sort(revisions)
	return revisions, nil
}

func (s *planStore) path(revision int) string {
	return filepath.Join(s.dir, fmt.Sprintf("%0*d%s", revisionNameWidth, revision, revisionExtension))
}

func (s *planStore) writeAtomically(path string, data []byte) error {
	temporary, err := os.CreateTemp(s.dir, "saving-*")
	if err != nil {
		return err
	}
	if err := errors.Join(writeAndSync(temporary, data), temporary.Close()); err != nil {
		return errors.Join(err, os.Remove(temporary.Name()))
	}
	if err := os.Rename(temporary.Name(), path); err != nil {
		return errors.Join(err, os.Remove(temporary.Name()))
	}
	return nil
}

func writeAndSync(file *os.File, data []byte) error {
	if _, err := file.Write(data); err != nil {
		return err
	}
	return file.Sync()
}

func (s *planStore) dropOldRevisions() error {
	revisions, err := s.revisions()
	if err != nil {
		return err
	}
	for _, revision := range revisions[:max(0, len(revisions)-keptRevisions)] {
		if err := os.Remove(s.path(revision)); err != nil {
			return err
		}
	}
	return nil
}
