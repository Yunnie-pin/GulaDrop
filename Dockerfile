FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /src
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web .
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.26-alpine AS server
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
COPY web/embed.go web/
COPY --from=web /src/dist web/dist
ARG TARGETOS TARGETARCH
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w" -o /guladrop .

FROM scratch
LABEL org.opencontainers.image.source=https://github.com/Yunnie-pin/GulaDrop
LABEL org.opencontainers.image.licenses=MIT
COPY --from=server /guladrop /guladrop
USER 65532
EXPOSE 8080
ENTRYPOINT ["/guladrop"]
