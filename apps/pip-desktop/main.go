package main

import (
	"embed"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"runtime"
	"sync/atomic"
	"time"

	"average.dev/apps/pip-desktop/internal/config"
	"average.dev/apps/pip-desktop/internal/pip"
	"average.dev/apps/pip-desktop/internal/platform"
	"average.dev/apps/pip-desktop/internal/tray"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:assets/web
var embeddedWebFS embed.FS

//go:embed assets/tray-icon.ico
var windowsTrayIconBytes []byte

//go:embed assets/tray-icon-template.png
var macTrayIconBytes []byte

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

func selectTrayIconBytes() []byte {
	if runtime.GOOS == "darwin" {
		return macTrayIconBytes
	}
	return windowsTrayIconBytes
}

func run(args []string) error {
	opts, err := parseCLIOptions(args)
	if err != nil {
		return err
	}

	backend := platform.NewBackend()
	if backend.InitProcess != nil {
		backend.InitProcess()
	}

	storePath, err := config.DefaultStorePath()
	if err != nil {
		return fmt.Errorf("resolve config path: %w", err)
	}
	store, err := config.NewStore(storePath)
	if err != nil {
		return fmt.Errorf("load config store: %w", err)
	}

	platformInfo := backend.Requirements.CheckRequirements()
	var overlayCtrl pip.OverlayController
	var enumerator pip.WindowEnumerator

	if platformInfo.IsSupported {
		if backend.NewOverlay != nil {
			overlayCtrl, err = backend.NewOverlay(store.Get())
			if err != nil {
				return fmt.Errorf("start overlay manager: %w", err)
			}
			defer func() {
				_ = overlayCtrl.Close()
			}()
		}
		if backend.NewEnumerator != nil {
			enumerator = backend.NewEnumerator()
		}
	}

	stateBus := pip.NewStateBus()
	pipService := pip.NewService(store, enumerator, overlayCtrl, stateBus)
	pip.ConfigurePlatform(pipService, backend.Requirements, backend.Permissions)

	webAssets, err := fs.Sub(embeddedWebFS, "assets/web")
	if err != nil {
		return fmt.Errorf("open embedded web assets: %w", err)
	}

	trayIconBytes := selectTrayIconBytes()
	var quitting atomic.Bool
	var hotkeyMgr *platform.WailsHotkeyManager

	app := application.New(application.Options{
		Name:        "PeekBox",
		Description: "Always-on-top live picture-in-picture window overlay",
		Icon:        trayIconBytes,
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(webAssets),
		},
		Services: []application.Service{
			application.NewService(pipService),
		},
		Mac: application.MacOptions{
			ActivationPolicy:                        application.ActivationPolicyRegular,
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
		Windows: application.WindowsOptions{
			DisableQuitOnLastWindowClosed: true,
		},
		OnShutdown: func() {
			quitting.Store(true)
			if hotkeyMgr != nil {
				_ = hotkeyMgr.Close()
			}
			if overlayCtrl != nil {
				_ = overlayCtrl.Close()
			}
		},
	})

	if platformInfo.IsSupported {
		pip.ConfigureStartup(pipService, platform.NewWailsStartupManager(app))
		hotkeyMgr = platform.NewWailsHotkeyManager(app)
		pip.ConfigureHotkeys(pipService, hotkeyMgr)
	}

	dashWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "dashboard",
		Title:            "PeekBox",
		URL:              "/",
		Width:            980,
		Height:           820,
		MinWidth:         760,
		MinHeight:        620,
		Frameless:        runtime.GOOS == "windows",
		Hidden:           opts.minimized && platformInfo.IsSupported,
		BackgroundColour: application.NewRGB(41, 41, 41),
		Mac: application.MacWindow{
			TitleBar:   application.MacTitleBarHiddenInset,
			Appearance: application.NSAppearanceNameDarkAqua,
		},
		Windows: application.WindowsWindow{
			Theme:                      application.Dark,
			NonClientRegionSupport:     true,
			WebView2CompositionHosting: true,
		},
	})

	// Hide dashboard back to the OS tray/menu bar when user closes the window unless quitting.
	dashWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if quitting.Load() {
			return
		}
		dashWindow.Hide()
		e.Cancel()
	})

	app.Event.OnApplicationEvent(events.Mac.ApplicationShouldHandleReopen, func(_ *application.ApplicationEvent) {
		dashWindow.Show()
		dashWindow.Focus()
	})

	trayManager := tray.NewManager(app, dashWindow, pipService, trayIconBytes)
	trayManager.SetOnQuit(func() {
		quitting.Store(true)
		app.Quit()
	})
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
