// Package web holds the built frontend.
package web

import (
	"embed"
	"io/fs"
)

// Vite copies public/.gitkeep into dist, so the directory exists and compiles before the first build.
//
//go:embed all:dist
var files embed.FS

// Files returns the built frontend, with index.html at the root.
func Files() (fs.FS, error) {
	return fs.Sub(files, "dist")
}
