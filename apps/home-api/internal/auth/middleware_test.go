package auth

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

type stubTokenService struct {
	claims *AccessClaims
	err    error
}

func (s *stubTokenService) IssueAccessToken(_ int64, _ Role) (string, error) {
	return "", nil
}

func (s *stubTokenService) VerifyAccessToken(_ string) (*AccessClaims, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.claims, nil
}

func init() {
	gin.SetMode(gin.TestMode)
}

func TestAuthMiddleware_ExtractsCookieAndBearer(t *testing.T) {
	tokens := &stubTokenService{
		claims: &AccessClaims{
			Role:             RoleWriter,
			RegisteredClaims: jwt.RegisteredClaims{Subject: "99"},
		},
	}

	r := gin.New()
	r.Use(AuthMiddleware(tokens))
	r.GET("/me", func(c *gin.Context) {
		actor := ActorFrom(c.Request.Context())
		if actor == nil {
			c.Status(http.StatusUnauthorized)
			return
		}
		c.JSON(http.StatusOK, gin.H{"userId": actor.UserID, "role": actor.Role})
	})

	// Cookie auth
	req := httptest.NewRequest(http.MethodGet, "/me", nil)
	req.AddCookie(&http.Cookie{Name: AccessTokenCookieName, Value: "cookie-jwt"})
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 with cookie, got %d", rec.Code)
	}

	// Bearer auth
	reqBearer := httptest.NewRequest(http.MethodGet, "/me", nil)
	reqBearer.Header.Set("Authorization", "Bearer header-jwt")
	recBearer := httptest.NewRecorder()
	r.ServeHTTP(recBearer, reqBearer)
	if recBearer.Code != http.StatusOK {
		t.Fatalf("expected 200 with bearer token, got %d", recBearer.Code)
	}

	// Missing token passes through with nil actor
	reqAnon := httptest.NewRequest(http.MethodGet, "/me", nil)
	recAnon := httptest.NewRecorder()
	r.ServeHTTP(recAnon, reqAnon)
	if recAnon.Code != http.StatusUnauthorized {
		t.Fatalf("expected handler to see nil actor and return 401, got %d", recAnon.Code)
	}
}

func TestAuthMiddleware_ErrorCodes(t *testing.T) {
	cases := []struct {
		name     string
		err      error
		wantCode string
	}{
		{name: "expired", err: ErrTokenExpired, wantCode: "TOKEN_EXPIRED"},
		{name: "rotated", err: ErrKeyRotated, wantCode: "KEY_ROTATED"},
		{name: "invalid", err: errors.Join(ErrTokenInvalid, errors.New("bad sig")), wantCode: "TOKEN_INVALID"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.Use(AuthMiddleware(&stubTokenService{err: tc.err}))
			r.GET("/protected", func(c *gin.Context) {
				c.Status(http.StatusOK)
			})

			req := httptest.NewRequest(http.MethodGet, "/protected", nil)
			req.AddCookie(&http.Cookie{Name: AccessTokenCookieName, Value: "jwt"})
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)

			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("expected 401, got %d", rec.Code)
			}
			var body map[string]string
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatalf("unmarshal body: %v", err)
			}
			if body["code"] != tc.wantCode {
				t.Errorf("expected error code %q, got %q", tc.wantCode, body["code"])
			}
		})
	}
}

func TestRequireRole(t *testing.T) {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if role := c.GetHeader("X-Test-Role"); role != "" {
			ctx := WithActor(c.Request.Context(), &Actor{UserID: 1, Role: ParseRole(role)})
			c.Request = c.Request.WithContext(ctx)
		}
		c.Next()
	})
	r.GET("/admin", RequireRole(RoleAdmin), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	// Unauthenticated -> 401
	reqAnon := httptest.NewRequest(http.MethodGet, "/admin", nil)
	recAnon := httptest.NewRecorder()
	r.ServeHTTP(recAnon, reqAnon)
	if recAnon.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", recAnon.Code)
	}

	// Reader -> 403
	reqReader := httptest.NewRequest(http.MethodGet, "/admin", nil)
	reqReader.Header.Set("X-Test-Role", "READER")
	recReader := httptest.NewRecorder()
	r.ServeHTTP(recReader, reqReader)
	if recReader.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", recReader.Code)
	}

	// Admin -> 200
	reqAdmin := httptest.NewRequest(http.MethodGet, "/admin", nil)
	reqAdmin.Header.Set("X-Test-Role", "ADMIN")
	recAdmin := httptest.NewRecorder()
	r.ServeHTTP(recAdmin, reqAdmin)
	if recAdmin.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", recAdmin.Code)
	}
}
