FROM node:26-alpine AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html svelte.config.js tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public public
COPY src src
ARG VERSION=dev
RUN VITE_STORAGE=server VITE_APP_VERSION=$VERSION npm run build

FROM golang:1.27-alpine AS server
WORKDIR /src
COPY go.mod ./
COPY server server
RUN CGO_ENABLED=0 go build -trimpath -o /snug ./server

FROM scratch
COPY --from=server /snug /snug
COPY --from=web /src/dist /app
USER 1000:1000
VOLUME ["/data"]
EXPOSE 8080
ENTRYPOINT ["/snug"]
