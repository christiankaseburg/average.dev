# `internal/auth` — ES256 Access Token Protocol & Usage Guide

This package implements stateless **ES256** (ECDSA over NIST P-256 + SHA-256) JWT issuing and verification, Gin authentication/authorization middleware, and request-context `Actor` injection for `home-api`.

---

## 1. Protocol Overview

### Token Architecture
`home-api` separates authentication into two tokens with distinct lifetimes and responsibilities:

| Token | Format | Default TTL | Delivery | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **`access_token`** | ES256-signed JWT | `15m` | `HttpOnly; SameSite=Lax` cookie (`Path=/`) or `Authorization: Bearer <token>` | Stateless authentication & role authorization on API/GraphQL requests. |
| **`refresh_token`** | 32-byte crypto-random opaque string (SHA-256 hashed in Postgres) | `168h` (7d) | `HttpOnly; SameSite=Lax` cookie (`Path=/auth`) | Rotates sessions at `POST /auth/refresh` with family-based reuse detection. |

### JWT Header & Claims
Every issued `access_token` keeps claims minimal—user profile fields (`name`, `email`) are loaded from Postgres via the `me` query rather than embedded in the JWT:

- **Header**:
  - `alg`: `"ES256"`
  - `typ`: `"JWT"`
  - `kid`: Active key ID (from `JWT_ACTIVE_KID`, e.g., `"v1"`)
- **Payload (`AccessClaims`)**:
  - `sub`: Internal numeric user ID as a string (e.g., `"42"`)
  - `role`: Authorization role (`"READER"`, `"WRITER"`, or `"ADMIN"`)
  - `iss`: Expected issuer (`JWT_ISSUER`, default `"home-api"`)
  - `aud`: Expected audience (`JWT_AUDIENCE`, default `"home-web"`)
  - `exp`, `iat`, `nbf`: Standard timestamps (verified with `30s` clock-skew leeway)
  - `jti`: Unique UUID per issued token

---

## 2. Verification Rules & Error Codes

`ES256TokenService.VerifyAccessToken` enforces:
1. Algorithm pinning (`jwt.WithValidMethods([]string{"ES256"})`) — rejects `HS256`, `none`, etc.
2. `kid` lookup against the service's trusted public-key map (`publicKeys[kid]`).
3. Required expiration (`exp`), `iss`, and `aud` validation.

When `AuthMiddleware` receives an invalid token, it aborts with `401 Unauthorized` and a structured JSON `code` so clients (`home-web` Apollo `ErrorLink`) know whether to refresh:

| Sentinel Error | HTTP Status | JSON `code` | Client Action |
| :--- | :--- | :--- | :--- |
| `ErrTokenExpired` | `401` | `TOKEN_EXPIRED` | Call `POST /auth/refresh` and retry the request. |
| `ErrKeyRotated` | `401` | `KEY_ROTATED` | Call `POST /auth/refresh` to obtain a token signed by the new key. |
| `ErrTokenInvalid` | `401` | `TOKEN_INVALID` | Do **not** refresh; clear session / require re-login. |
| *(No token present)* | *(passes through)* | `UNAUTHENTICATED` *(in `GetMe`)* | Client attempts a single silent `POST /auth/refresh` in case the 15m `access_token` cookie expired while `refresh_token` is still valid. |

---

## 3. Key Management & Rotation

### Generating an ES256 Keypair
Generate a PKCS#8 P-256 private key and matching public key:

```sh
# Private key (PKCS#8 PEM)
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out ec_v1_private.pem

# Public key (SPKI PEM, only needed in JWT_PUBLIC_KEYS_JSON during rotation)
openssl ec -in ec_v1_private.pem -pubout -out ec_v1_public.pem
```

When storing PEMs in a single-line `.env` variable, `NewES256TokenService` automatically converts literal `\n` sequences into newlines:

```env
JWT_ACTIVE_KID=v1
JWT_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```

> **Note:** In `development` (`APP_ENV=development`), if `JWT_PRIVATE_KEY_PEM` is unset, `main.go` calls `NewEphemeralES256TokenService` to generate an in-memory P-256 keypair. In `production` (`APP_ENV=production`), `JWT_PRIVATE_KEY_PEM` is required at startup.

### Rotation Playbook
- **Graceful (Zero-Downtime) Rotation**:
  1. Generate a new keypair (`v2`).
  2. Set `JWT_ACTIVE_KID=v2` and `JWT_PRIVATE_KEY_PEM` to `v2`'s private key.
  3. Set `JWT_PUBLIC_KEYS_JSON='{"v1":"-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"}'`.
  4. New tokens are signed with `v2`, while existing `v1` tokens keep verifying until their 15m `exp`.
- **Emergency Rotation (Compromised Key)**:
  1. Generate `v2`, set `JWT_ACTIVE_KID=v2` and `JWT_PRIVATE_KEY_PEM` to `v2`.
  2. **Omit** `v1` from `JWT_PUBLIC_KEYS_JSON`.
  3. Existing `v1` tokens immediately fail with `KEY_ROTATED` (`401`), forcing clients to exchange their `refresh_token` for a `v2` `access_token`.

---

## 4. Library Usage

### Constructing the Token Service

```go
// Production / configured keypair
tokens, err := auth.NewES256TokenService(
	cfg.JWTActiveKID,
	cfg.JWTPrivateKeyPEM,
	cfg.JWTPublicKeysJSON, // optional JSON map of {"old-kid": "pem"}
	cfg.JWTIssuer,
	cfg.JWTAudience,
	cfg.JWTAccessTTL,
)

// Local dev / unit tests (ephemeral in-memory keypair)
devTokens, err := auth.NewEphemeralES256TokenService("v1", "home-api", "home-web", 15*time.Minute)
```

### Issuing & Verifying Tokens

```go
// Issue an access token for user ID 42 with READER role
jwtStr, err := tokens.IssueAccessToken(42, auth.RoleReader)

// Verify an incoming token
claims, err := tokens.VerifyAccessToken(jwtStr)
if errors.Is(err, auth.ErrTokenExpired) || errors.Is(err, auth.ErrKeyRotated) {
	// Prompt client to refresh
}
```

### Protecting Gin Routes & Reading `Actor`

```go
// Populate Actor when an access_token cookie or Bearer header is present
r.POST("/query", auth.AuthMiddleware(tokens), graphqlHandler)

// Require authentication and/or specific roles on REST endpoints
adminGroup := r.Group("/admin", auth.AuthMiddleware(tokens), auth.RequireRole(auth.RoleAdmin))
editorGroup := r.Group("/posts", auth.AuthMiddleware(tokens), auth.RequireRole(auth.RoleWriter, auth.RoleAdmin))

// Read Actor inside a service or GraphQL resolver
func (s *myService) DoWork(ctx context.Context) error {
	actor := auth.ActorFrom(ctx)
	if actor == nil {
		return errors.New("unauthenticated")
	}
	if !auth.HasRole(actor, auth.RoleWriter, auth.RoleAdmin) {
		return errors.New("forbidden")
	}
	// Query Postgres using actor.UserID...
	return nil
}
```
