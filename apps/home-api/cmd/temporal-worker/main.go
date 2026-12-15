package main

import (
	"log"

	"average.dev/apps/home-api/internal/config"
	"average.dev/apps/home-api/internal/temporal"

	"github.com/joho/godotenv"
	"go.temporal.io/sdk/client"
	"go.temporal.io/sdk/worker"
)

func main() {
	_ = godotenv.Overload()

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	c, err := client.Dial(client.Options{
		HostPort:  cfg.TemporalAddress,
		Namespace: cfg.TemporalNamespace,
	})
	if err != nil {
		log.Fatalf("Failed to connect to Temporal (%s): %v", cfg.TemporalAddress, err)
	}
	defer c.Close()

	w := worker.New(c, cfg.TemporalTaskQueue, worker.Options{})
	temporal.Register(w)

	log.Printf(
		"Starting temporal-worker (address=%s, namespace=%s, taskQueue=%s)",
		cfg.TemporalAddress,
		cfg.TemporalNamespace,
		cfg.TemporalTaskQueue,
	)
	if err := w.Run(worker.InterruptCh()); err != nil {
		log.Fatalf("Temporal worker stopped with error: %v", err)
	}
}
