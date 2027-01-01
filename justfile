default:
    @just --list

install:
    npm install

# Start the dev server and open the private house plan if there is one
dev:
    npm run dev -- --open '/?plan=/plans/house.json'

build:
    npm run build

# Build the app and run the server that keeps one shared plan in .data
serve:
    VITE_STORAGE=server npm run build
    go run ./server -addr localhost:8080 -data .data -static dist

test:
    npm test
    go test ./server/

check:
    npm run check

fmt:
    npm run format
    gofmt -w server

# Format checks, type check and go vet
lint:
    npm run format:check
    test -z "$(gofmt -l server)"
    npm run check
    go vet ./server/

# Regenerate plans/house.json from the private builder script
plan:
    node plans/build.ts
