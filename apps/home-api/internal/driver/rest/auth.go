package rest

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"

	"average.dev/apps/home-api/internal/auth"
	"average.dev/apps/home-api/internal/config"
	"average.dev/apps/home-api/internal/service"

	"github.com/gin-gonic/gin"
)

// AuthHandler handles authentication routes for home-api.
type AuthHandler struct {
	providerService *auth.ProviderService
	authSvc         service.AuthService
	cfg             *config.Config
}

// NewAuthHandler creates a new AuthHandler.
func NewAuthHandler(providerService *auth.ProviderService, authSvc service.AuthService, cfg *config.Config) *AuthHandler {
	return &AuthHandler{
		providerService: providerService,
		authSvc:         authSvc,
		cfg:             cfg,
	}
}

// HandleLogin initiates the OIDC login flow.
func (h *AuthHandler) HandleLogin(c *gin.Context) {
	providerName := c.Param("provider")
	provider, ok := h.providerService.Get(providerName)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("provider %s not supported", providerName)})
		return
	}

	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to generate auth state"})
		return
	}
	state := hex.EncodeToString(b)

	// Set state cookie for CSRF protection during OIDC redirect.
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "auth_state",
		Value:    state,
		Path:     "/",
		MaxAge:   600,
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})

	url := provider.GetLoginURL(state)
	c.Redirect(http.StatusTemporaryRedirect, url)
}

// HandleCallback handles the OIDC callback and sets HttpOnly access and refresh cookies.
func (h *AuthHandler) HandleCallback(c *gin.Context) {
	providerName := c.Param("provider")

	code := c.Query("code")
	if code == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "missing code"})
		return
	}

	stateParam := c.Query("state")
	cookieState, _ := c.Cookie("auth_state")
	if stateParam == "" || stateParam != cookieState {
		c.JSON(http.StatusBadRequest, gin.H{"error": "state mismatch"})
		return
	}

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     "auth_state",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})

	tokens, err := h.authSvc.HandleCallback(c.Request.Context(), providerName, code)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.setAuthCookies(c, tokens)
	c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL)
}

// HandleRefresh rotates the refresh token cookie and issues a fresh access token cookie.
func (h *AuthHandler) HandleRefresh(c *gin.Context) {
	rawRefresh, err := c.Cookie(auth.RefreshTokenCookieName)
	if err != nil || rawRefresh == "" {
		h.clearAuthCookies(c)
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "missing refresh token",
			"code":  "REFRESH_REQUIRED",
		})
		return
	}

	tokens, err := h.authSvc.RefreshSession(c.Request.Context(), rawRefresh)
	if err != nil {
		h.clearAuthCookies(c)
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "invalid or expired refresh token",
			"code":  "REFRESH_INVALID",
		})
		return
	}

	h.setAuthCookies(c, tokens)
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

// HandleLogout revokes the refresh token family and clears authentication cookies.
func (h *AuthHandler) HandleLogout(c *gin.Context) {
	rawRefresh, _ := c.Cookie(auth.RefreshTokenCookieName)
	_ = h.authSvc.Logout(c.Request.Context(), rawRefresh)
	h.clearAuthCookies(c)

	if c.Request.Method == http.MethodGet {
		c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL)
		return
	}
	c.Status(http.StatusOK)
}

func (h *AuthHandler) setAuthCookies(c *gin.Context, tokens *service.AuthTokens) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     auth.AccessTokenCookieName,
		Value:    tokens.AccessToken,
		Path:     "/",
		MaxAge:   int(h.cfg.JWTAccessTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     auth.RefreshTokenCookieName,
		Value:    tokens.RefreshToken,
		Path:     "/auth",
		MaxAge:   int(h.cfg.RefreshTokenTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *AuthHandler) clearAuthCookies(c *gin.Context) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     auth.AccessTokenCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     auth.RefreshTokenCookieName,
		Value:    "",
		Path:     "/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}
