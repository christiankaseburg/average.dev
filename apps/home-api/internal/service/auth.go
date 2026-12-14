package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"average.dev/apps/home-api/internal/auth"
	"average.dev/apps/home-api/internal/config"
	"average.dev/apps/home-api/internal/driver/graphql/model"
	repoGenerated "average.dev/apps/home-api/internal/repository/generated"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

var (
	// ErrInvalidRefreshToken indicates the refresh token is missing, expired, or revoked.
	ErrInvalidRefreshToken = errors.New("invalid or expired refresh token")
)

// AuthTokens contains the issued access JWT and opaque refresh token.
type AuthTokens struct {
	AccessToken  string
	RefreshToken string
}

type AuthService interface {
	HandleCallback(ctx context.Context, providerName string, code string) (*AuthTokens, error)
	RefreshSession(ctx context.Context, rawRefreshToken string) (*AuthTokens, error)
	Logout(ctx context.Context, rawRefreshToken string) error
	GetMe(ctx context.Context) (*model.User, error)
}

type authService struct {
	repo            repoGenerated.Querier
	providerService *auth.ProviderService
	tokenService    auth.AccessTokenService
	cfg             *config.Config
}

func NewAuthService(
	repo repoGenerated.Querier,
	providerService *auth.ProviderService,
	tokenService auth.AccessTokenService,
	cfg *config.Config,
) AuthService {
	return &authService{
		repo:            repo,
		providerService: providerService,
		tokenService:    tokenService,
		cfg:             cfg,
	}
}

func (s *authService) HandleCallback(ctx context.Context, providerName string, code string) (*AuthTokens, error) {
	provider, ok := s.providerService.Get(providerName)
	if !ok {
		return nil, fmt.Errorf("provider %s not found", providerName)
	}

	token, err := provider.Exchange(ctx, code)
	if err != nil {
		return nil, fmt.Errorf("failed to exchange code: %w", err)
	}

	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok {
		return nil, fmt.Errorf("missing id_token")
	}

	claims, err := provider.ValidateToken(ctx, rawIDToken)
	if err != nil {
		return nil, fmt.Errorf("failed to validate token: %w", err)
	}

	user, err := s.resolveOrCreateUser(ctx, claims)
	if err != nil {
		return nil, err
	}

	return s.issueSessionTokens(ctx, user, uuid.NewString())
}

func (s *authService) RefreshSession(ctx context.Context, rawRefreshToken string) (*AuthTokens, error) {
	trimmed := strings.TrimSpace(rawRefreshToken)
	if trimmed == "" {
		return nil, ErrInvalidRefreshToken
	}

	rt, err := s.repo.GetRefreshTokenByHash(ctx, hashToken(trimmed))
	if err != nil {
		return nil, ErrInvalidRefreshToken
	}

	if rt.RevokedAt.Valid {
		// Reuse of a rotated/revoked refresh token compromises the entire session family.
		_ = s.repo.RevokeRefreshTokenFamily(ctx, rt.FamilyID)
		return nil, ErrInvalidRefreshToken
	}

	if !rt.ExpiresAt.Valid || time.Now().UTC().After(rt.ExpiresAt.Time) {
		return nil, ErrInvalidRefreshToken
	}

	if err := s.repo.RevokeRefreshToken(ctx, rt.ID); err != nil {
		return nil, fmt.Errorf("revoke previous refresh token: %w", err)
	}

	user, err := s.repo.GetUser(ctx, rt.UserID)
	if err != nil {
		return nil, fmt.Errorf("load user for refresh: %w", err)
	}

	return s.issueSessionTokens(ctx, user, rt.FamilyID)
}

func (s *authService) Logout(ctx context.Context, rawRefreshToken string) error {
	trimmed := strings.TrimSpace(rawRefreshToken)
	if trimmed == "" {
		return nil
	}

	rt, err := s.repo.GetRefreshTokenByHash(ctx, hashToken(trimmed))
	if err != nil {
		return nil
	}

	return s.repo.RevokeRefreshTokenFamily(ctx, rt.FamilyID)
}

func (s *authService) GetMe(ctx context.Context) (*model.User, error) {
	actor := auth.ActorFrom(ctx)
	if actor == nil {
		return nil, &gqlerror.Error{
			Message: "unauthenticated",
			Extensions: map[string]any{
				"code": "UNAUTHENTICATED",
			},
		}
	}

	user, err := s.repo.GetUser(ctx, actor.UserID)
	if err != nil {
		return nil, fmt.Errorf("failed to load authenticated user: %w", err)
	}

	return &model.User{
		ID:    strconv.FormatInt(user.ID, 10),
		Name:  user.Name,
		Email: user.PrimaryEmail,
		Role:  model.Role(auth.ParseRole(user.Role)),
	}, nil
}

func (s *authService) resolveOrCreateUser(ctx context.Context, claims *auth.IdentityClaims) (repoGenerated.User, error) {
	ssoIdent, err := s.repo.GetIdentity(ctx, repoGenerated.GetIdentityParams{
		Provider:   claims.Provider,
		ProviderID: claims.ProviderID,
	})
	if err == nil {
		user, getErr := s.repo.GetUser(ctx, ssoIdent.UserID)
		if getErr != nil {
			return repoGenerated.User{}, fmt.Errorf("failed to load existing user: %w", getErr)
		}
		return user, nil
	}

	user, err := s.repo.GetUserByEmail(ctx, claims.Email)
	if err != nil {
		user, err = s.repo.CreateUser(ctx, repoGenerated.CreateUserParams{
			Name:         claims.Name,
			PrimaryEmail: claims.Email,
			Role:         string(auth.RoleReader),
		})
		if err != nil {
			return repoGenerated.User{}, fmt.Errorf("failed to create user: %w", err)
		}
	}

	_, err = s.repo.CreateIdentity(ctx, repoGenerated.CreateIdentityParams{
		UserID:     user.ID,
		Provider:   claims.Provider,
		ProviderID: claims.ProviderID,
		Email:      claims.Email,
	})
	if err != nil {
		return repoGenerated.User{}, fmt.Errorf("failed to create identity: %w", err)
	}

	return user, nil
}

func (s *authService) issueSessionTokens(ctx context.Context, user repoGenerated.User, familyID string) (*AuthTokens, error) {
	accessToken, err := s.tokenService.IssueAccessToken(user.ID, auth.ParseRole(user.Role))
	if err != nil {
		return nil, fmt.Errorf("issue access token: %w", err)
	}

	rawRefresh, err := generateOpaqueToken(32)
	if err != nil {
		return nil, fmt.Errorf("generate refresh token: %w", err)
	}

	refreshTTL := s.cfg.RefreshTokenTTL
	if refreshTTL <= 0 {
		refreshTTL = 7 * 24 * time.Hour
	}

	_, err = s.repo.CreateRefreshToken(ctx, repoGenerated.CreateRefreshTokenParams{
		UserID:    user.ID,
		FamilyID:  familyID,
		TokenHash: hashToken(rawRefresh),
		ExpiresAt: pgtype.Timestamptz{
			Time:  time.Now().UTC().Add(refreshTTL),
			Valid: true,
		},
	})
	if err != nil {
		return nil, fmt.Errorf("persist refresh token: %w", err)
	}

	return &AuthTokens{
		AccessToken:  accessToken,
		RefreshToken: rawRefresh,
	}, nil
}

func generateOpaqueToken(numBytes int) (string, error) {
	b := make([]byte, numBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
