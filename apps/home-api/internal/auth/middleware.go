package auth

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

const (
	// AccessTokenCookieName is the HttpOnly cookie holding the short-lived access JWT.
	AccessTokenCookieName = "access_token"
	// RefreshTokenCookieName is the HttpOnly cookie holding the rotating refresh token.
	RefreshTokenCookieName = "refresh_token"
)

// AuthMiddleware verifies an optional Bearer or cookie access token and injects an Actor into the request context.
func AuthMiddleware(tokens AccessTokenService) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawToken := extractAccessToken(c)
		if rawToken == "" {
			c.Next()
			return
		}

		claims, err := tokens.VerifyAccessToken(rawToken)
		if err != nil {
			abortUnauthorized(c, err)
			return
		}

		userID, err := strconv.ParseInt(claims.Subject, 10, 64)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "invalid token subject",
				"code":  "TOKEN_INVALID",
			})
			return
		}

		actor := &Actor{
			UserID: userID,
			Role:   ParseRole(string(claims.Role)),
		}
		ctx := WithActor(c.Request.Context(), actor)
		c.Request = c.Request.WithContext(ctx)
		c.Next()
	}
}

// RequireAuth ensures an authenticated Actor is present on the request context.
func RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		if ActorFrom(c.Request.Context()) == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "authentication required",
				"code":  "UNAUTHENTICATED",
			})
			return
		}
		c.Next()
	}
}

// RequireRole ensures the authenticated Actor possesses one of the allowed roles.
func RequireRole(roles ...Role) gin.HandlerFunc {
	return func(c *gin.Context) {
		actor := ActorFrom(c.Request.Context())
		if actor == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "authentication required",
				"code":  "UNAUTHENTICATED",
			})
			return
		}
		if !HasRole(actor, roles...) {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error": "insufficient permissions",
				"code":  "FORBIDDEN",
			})
			return
		}
		c.Next()
	}
}

func extractAccessToken(c *gin.Context) string {
	authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
	if len(authHeader) > 7 && strings.EqualFold(authHeader[:7], "Bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}

	cookieToken, err := c.Cookie(AccessTokenCookieName)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(cookieToken)
}

func abortUnauthorized(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrTokenExpired):
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "access token expired",
			"code":  "TOKEN_EXPIRED",
		})
	case errors.Is(err, ErrKeyRotated):
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "signing key rotated",
			"code":  "KEY_ROTATED",
		})
	default:
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "invalid access token",
			"code":  "TOKEN_INVALID",
		})
	}
}
