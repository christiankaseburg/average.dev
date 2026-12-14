package main

import (
	"context"
	"log"
	"os"

	"average.dev/apps/home-api/internal/auth"
	"average.dev/apps/home-api/internal/auth/providers/google"
	"average.dev/apps/home-api/internal/config"
	repoGenerated "average.dev/apps/home-api/internal/repository/generated"
	"average.dev/apps/home-api/internal/server"
	"average.dev/apps/home-api/internal/service"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Overload()

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	if cfg.IsProd() || os.Getenv("GIN_MODE") == "release" {
		gin.SetMode(gin.ReleaseMode)
	}

	ctx := context.Background()

	tokenService, err := initTokenService(cfg)
	if err != nil {
		log.Fatalf("Failed to initialize ES256 token service: %v", err)
	}

	providerService := auth.NewProviderService()
	if cfg.GoogleClientID != "" {
		googleProvider, err := google.NewProvider(ctx, cfg)
		if err != nil {
			log.Fatalf("Failed to initialize google provider: %v", err)
		}
		providerService.Register("google", googleProvider)
	}

	dbURL := cfg.DatabaseURL
	if dbURL == "" {
		dbURL = "postgres://postgres:password@localhost:5432/average_dev?sslmode=disable"
	}

	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		log.Fatalf("Failed to connect to db: %v", err)
	}
	defer pool.Close()

	repo := repoGenerated.New(pool)
	authSvc := service.NewAuthService(repo, providerService, tokenService, cfg)

	r := server.New(ctx, cfg, providerService, tokenService, authSvc)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Starting home-api on port %s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("Failed to run server: %v", err)
	}
}

func initTokenService(cfg *config.Config) (auth.AccessTokenService, error) {
	if cfg.JWTPrivateKeyPEM != "" {
		return auth.NewES256TokenService(
			cfg.JWTActiveKID,
			cfg.JWTPrivateKeyPEM,
			cfg.JWTPublicKeysJSON,
			cfg.JWTIssuer,
			cfg.JWTAudience,
			cfg.JWTAccessTTL,
		)
	}

	if cfg.IsProd() {
		log.Fatal("JWT_PRIVATE_KEY_PEM must be set in production")
	}

	log.Println("WARNING: JWT_PRIVATE_KEY_PEM is unset; generating ephemeral ES256 keypair for local development")
	return auth.NewEphemeralES256TokenService(
		cfg.JWTActiveKID,
		cfg.JWTIssuer,
		cfg.JWTAudience,
		cfg.JWTAccessTTL,
	)
}
