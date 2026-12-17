package main

import (
	"embed"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"time"

	"average.dev/apps/pip-desktop/internal/config"
	"average.dev/apps/pip-desktop/internal/pip"
	"average.dev/apps/pip-desktop/internal/tray"
	"average.dev/apps/pip-desktop/internal/win32"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:assets/web
var embeddedWebFS embed.FS

//go:embed assets/tray-icon.ico
var trayIconBytes []byte

type cliOptions struct {
	minimized bool
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		log.Fatal(err)
	}
}

func parseCLIOptions(args []string) (cliOptions, error) {
	var opts cliOptions
	fsFlags := flag.NewFlagSet("pip-desktop", flag.ContinueOnError)
	fsFlags.SetOutput(io.Discard)
	fsFlags.BoolVar(&opts.minimized, "minimized", false, "start hidden in the system tray")
	if err := fsFlags.Parse(args); err != nil {
		return cliOptions{}, fmt.Errorf("parse flags: %w", err)
	}
	return opts, nil
}

func run(args []string) error {
	opts, err := parseCLIOptions(args)
	if err != nil {
		return err
	}

	win32.SetProcessDPIAwareV2()

	storePath, err := config.DefaultStorePath()
	if err != nil {
		return fmt.Errorf("resolve config path: %w", err)
	}
	store, err := config.NewStore(storePath)
	if err != nil {
		return fmt.Errorf("load config store: %w", err)
	}

	overlay, err := win32.NewOverlayManager(store.Get())
	if err != nil {
		return fmt.Errorf("start overlay manager: %w", err)
	}
	defer func() {
		_ = overlay.Close()
	}()

	enumerator := win32.NewDesktopEnumerator()
	stateBus := pip.NewStateBus()
	pipService := pip.NewService(store, enumerator, overlay, stateBus)
	pip.ConfigureStartup(pipService, win32.NewRegistryStartupManager("PeekBox"))

	webAssets, err := fs.Sub(embeddedWebFS, "assets/web")
	if err != nil {
		return fmt.Errorf("open embedded web assets: %w", err)
	}

	app := application.New(application.Options{
		Name:        "PeekBox",
		Description: "Always-on-top live picture-in-picture window overlay for Windows",
		Icon:        trayIconBytes,
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(webAssets),
		},
		Services: []application.Service{
			application.NewService(pipService),
		},
		Windows: application.WindowsOptions{
			DisableQuitOnLastWindowClosed: true,
		},
		OnShutdown: func() {
			_ = overlay.Close()
		},
	})

	dashWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "dashboard",
		Title:            "PeekBox",
		URL:              "/",
		Width:            980,
		Height:           820,
		MinWidth:         760,
		MinHeight:        620,
		Frameless:        true,
		Hidden:           opts.minimized,
		BackgroundColour: application.NewRGB(41, 41, 41),
		Windows: application.WindowsWindow{
			Theme:                      application.Dark,
			NonClientRegionSupport:     true,
			WebView2CompositionHosting: true,
		},
	})

	// Hide dashboard back to the Windows System Tray when user clicks X.
	dashWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		dashWindow.Hide()
		e.Cancel()
	})

	trayManager := tray.NewManager(app, dashWindow, pipService, trayIconBytes)
	defer trayManager.Close()
	stateBus.Subscribe(func(state pip.PipState) {
		app.Event.Emit(pip.EventStateChanged, state)
		trayManager.Sync(state)
	})

	if devURL := os.Getenv("FRONTEND_DEVSERVER_URL"); devURL != "" {
		if waitErr := waitForDevServer(devURL, 15*time.Second); waitErr != nil {
			log.Printf("dev server readiness warning (%s): %v", devURL, waitErr)
		}
	}

	if runErr := app.Run(); runErr != nil {
		return fmt.Errorf("run Wails application: %w", runErr)
	}
	return nil
}
