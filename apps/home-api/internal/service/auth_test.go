package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"average.dev/apps/home-api/internal/auth"
	"average.dev/apps/home-api/internal/config"
	"average.dev/apps/home-api/internal/driver/graphql/model"
	repoGenerated "average.dev/apps/home-api/internal/repository/generated"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

type mockQuerier struct {
	user                   repoGenerated.User
	userErr                error
	refreshToken           repoGenerated.RefreshToken
	refreshErr             error
	createdRefreshTokens   []repoGenerated.CreateRefreshTokenParams
	revokedTokenIDs        []int64
	revokedFamilies        []string
	revokedAllUserTokenIDs []int64
}

func (m *mockQuerier) CreateIdentity(_ context.Context, _ repoGenerated.CreateIdentityParams) (repoGenerated.Identity, error) {
	return repoGenerated.Identity{}, nil
}

func (m *mockQuerier) CreateRefreshToken(_ context.Context, arg repoGenerated.CreateRefreshTokenParams) (repoGenerated.RefreshToken, error) {
	m.createdRefreshTokens = append(m.createdRefreshTokens, arg)
	return repoGenerated.RefreshToken{
		ID:        int64(len(m.createdRefreshTokens) + 1),
		UserID:    arg.UserID,
		FamilyID:  arg.FamilyID,
		TokenHash: arg.TokenHash,
		ExpiresAt: arg.ExpiresAt,
	}, nil
}

func (m *mockQuerier) CreateUser(_ context.Context, _ repoGenerated.CreateUserParams) (repoGenerated.User, error) {
	return m.user, m.userErr
}

func (m *mockQuerier) GetIdentity(_ context.Context, _ repoGenerated.GetIdentityParams) (repoGenerated.Identity, error) {
	return repoGenerated.Identity{}, errors.New("not found")
}

func (m *mockQuerier) GetRefreshTokenByHash(_ context.Context, _ string) (repoGenerated.RefreshToken, error) {
	return m.refreshToken, m.refreshErr
}

func (m *mockQuerier) GetUser(_ context.Context, _ int64) (repoGenerated.User, error) {
	return m.user, m.userErr
}

func (m *mockQuerier) GetUserByEmail(_ context.Context, _ string) (repoGenerated.User, error) {
	return m.user, m.userErr
}

func (m *mockQuerier) GetUserByIdentity(_ context.Context, _ repoGenerated.GetUserByIdentityParams) (repoGenerated.User, error) {
	return m.user, m.userErr
}

func (m *mockQuerier) ListIdentitiesByUserID(_ context.Context, _ int64) ([]repoGenerated.Identity, error) {
	return nil, nil
}

func (m *mockQuerier) RevokeAllUserRefreshTokens(_ context.Context, userID int64) error {
	m.revokedAllUserTokenIDs = append(m.revokedAllUserTokenIDs, userID)
	return nil
}

func (m *mockQuerier) RevokeRefreshToken(_ context.Context, id int64) error {
	m.revokedTokenIDs = append(m.revokedTokenIDs, id)
	return nil
}

func (m *mockQuerier) RevokeRefreshTokenFamily(_ context.Context, familyID string) error {
	m.revokedFamilies = append(m.revokedFamilies, familyID)
	return nil
}

type mockTokenService struct {
	issuedToken string
}

func (m *mockTokenService) IssueAccessToken(_ int64, _ auth.Role) (string, error) {
	return m.issuedToken, nil
}

func (m *mockTokenService) VerifyAccessToken(_ string) (*auth.AccessClaims, error) {
	return nil, nil
}

func TestAuthService_GetMe(t *testing.T) {
	repo := &mockQuerier{
		user: repoGenerated.User{
			ID:           5,
			Name:         "Ada Lovelace",
			PrimaryEmail: "ada@example.com",
			Role:         "ADMIN",
		},
	}
	svc := NewAuthService(repo, auth.NewProviderService(), &mockTokenService{}, &config.Config{})

	// Unauthenticated context returns UNAUTHENTICATED GraphQL error
	_, err := svc.GetMe(context.Background())
	var gqlErr *gqlerror.Error
	if !errors.As(err, &gqlErr) || gqlErr.Extensions["code"] != "UNAUTHENTICATED" {
		t.Fatalf("expected UNAUTHENTICATED gqlerror, got %v", err)
	}

	// Authenticated context loads user from repository
	ctx := auth.WithActor(context.Background(), &auth.Actor{UserID: 5, Role: auth.RoleAdmin})
	me, err := svc.GetMe(ctx)
	if err != nil {
		t.Fatalf("GetMe failed: %v", err)
	}
	if me.ID != "5" || me.Name != "Ada Lovelace" || me.Email != "ada@example.com" || me.Role != model.RoleAdmin {
		t.Errorf("unexpected user returned: %+v", me)
	}
}

func TestAuthService_RefreshSession_RotationAndReuseDetection(t *testing.T) {
	cfg := &config.Config{RefreshTokenTTL: 7 * 24 * time.Hour}
	user := repoGenerated.User{ID: 12, Name: "Grace", PrimaryEmail: "grace@example.com", Role: "WRITER"}

	// Valid refresh rotates token within the same family
	repo := &mockQuerier{
		user: user,
		refreshToken: repoGenerated.RefreshToken{
			ID:        100,
			UserID:    12,
			FamilyID:  "fam-1",
			TokenHash: hashToken("raw-token-1"),
			ExpiresAt: pgtype.Timestamptz{Time: time.Now().Add(time.Hour), Valid: true},
		},
	}
	svc := NewAuthService(repo, auth.NewProviderService(), &mockTokenService{issuedToken: "new-jwt"}, cfg)

	tokens, err := svc.RefreshSession(context.Background(), "raw-token-1")
	if err != nil {
		t.Fatalf("expected refresh to succeed, got %v", err)
	}
	if tokens.AccessToken != "new-jwt" || tokens.RefreshToken == "" || tokens.RefreshToken == "raw-token-1" {
		t.Errorf("unexpected rotated tokens: %+v", tokens)
	}
	if len(repo.revokedTokenIDs) != 1 || repo.revokedTokenIDs[0] != 100 {
		t.Errorf("expected old token 100 to be revoked, got %v", repo.revokedTokenIDs)
	}
	if len(repo.createdRefreshTokens) != 1 || repo.createdRefreshTokens[0].FamilyID != "fam-1" {
		t.Errorf("expected new token in same family fam-1, got %+v", repo.createdRefreshTokens)
	}

	// Reusing a revoked token revokes the entire family
	reuseRepo := &mockQuerier{
		user: user,
		refreshToken: repoGenerated.RefreshToken{
			ID:        100,
			UserID:    12,
			FamilyID:  "fam-1",
			TokenHash: hashToken("raw-token-1"),
			ExpiresAt: pgtype.Timestamptz{Time: time.Now().Add(time.Hour), Valid: true},
			RevokedAt: pgtype.Timestamptz{Time: time.Now().Add(-time.Minute), Valid: true},
		},
	}
	reuseSvc := NewAuthService(reuseRepo, auth.NewProviderService(), &mockTokenService{}, cfg)
	if _, err := reuseSvc.RefreshSession(context.Background(), "raw-token-1"); !errors.Is(err, ErrInvalidRefreshToken) {
		t.Fatalf("expected ErrInvalidRefreshToken on reuse, got %v", err)
	}
	if len(reuseRepo.revokedFamilies) != 1 || reuseRepo.revokedFamilies[0] != "fam-1" {
		t.Errorf("expected family fam-1 to be revoked on reuse, got %v", reuseRepo.revokedFamilies)
	}
}

func TestAuthService_Logout(t *testing.T) {
	repo := &mockQuerier{
		refreshToken: repoGenerated.RefreshToken{
			ID:       77,
			FamilyID: "fam-logout",
		},
	}
	svc := NewAuthService(repo, auth.NewProviderService(), &mockTokenService{}, &config.Config{})

	if err := svc.Logout(context.Background(), "some-refresh-token"); err != nil {
		t.Fatalf("logout failed: %v", err)
	}
	if len(repo.revokedFamilies) != 1 || repo.revokedFamilies[0] != "fam-logout" {
		t.Errorf("expected family fam-logout to be revoked, got %v", repo.revokedFamilies)
	}
}
