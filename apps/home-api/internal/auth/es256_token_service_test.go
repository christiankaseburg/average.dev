package auth

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func mustGenerateECKeyPEM(t *testing.T) (*ecdsa.PrivateKey, string, string) {
	t.Helper()
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatalf("generate EC key: %v", err)
	}

	privBytes, err := x509.MarshalPKCS8PrivateKey(priv)
	if err != nil {
		t.Fatalf("marshal private key: %v", err)
	}
	privPEM := string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: privBytes}))

	pubBytes, err := x509.MarshalPKIXPublicKey(&priv.PublicKey)
	if err != nil {
		t.Fatalf("marshal public key: %v", err)
	}
	pubPEM := string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: pubBytes}))

	return priv, privPEM, pubPEM
}

func TestES256TokenService_IssueAndVerify(t *testing.T) {
	svc, err := NewEphemeralES256TokenService("v1", "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create token service: %v", err)
	}

	tokenStr, err := svc.IssueAccessToken(42, RoleAdmin)
	if err != nil {
		t.Fatalf("issue token: %v", err)
	}

	claims, err := svc.VerifyAccessToken(tokenStr)
	if err != nil {
		t.Fatalf("verify token: %v", err)
	}

	if claims.Subject != "42" {
		t.Errorf("expected subject 42, got %q", claims.Subject)
	}
	if claims.Role != RoleAdmin {
		t.Errorf("expected role ADMIN, got %q", claims.Role)
	}
	if claims.Issuer != "home-api" {
		t.Errorf("expected issuer home-api, got %q", claims.Issuer)
	}
}

func TestES256TokenService_ExpiredToken(t *testing.T) {
	priv, privPEM, _ := mustGenerateECKeyPEM(t)
	svc, err := NewES256TokenService("v1", privPEM, "", "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create token service: %v", err)
	}

	expiredClaims := AccessClaims{
		Role: RoleReader,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    "home-api",
			Audience:  jwt.ClaimStrings{"home-web"},
			Subject:   "7",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-5 * time.Minute)),
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-20 * time.Minute)),
		},
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodES256, expiredClaims)
	tok.Header["kid"] = "v1"
	signed, err := tok.SignedString(priv)
	if err != nil {
		t.Fatalf("sign expired token: %v", err)
	}

	_, err = svc.VerifyAccessToken(signed)
	if !errors.Is(err, ErrTokenExpired) {
		t.Fatalf("expected ErrTokenExpired, got %v", err)
	}
}

func TestES256TokenService_KeyRotation(t *testing.T) {
	_, privPEMv1, pubPEMv1 := mustGenerateECKeyPEM(t)
	_, privPEMv2, _ := mustGenerateECKeyPEM(t)

	svcV1, err := NewES256TokenService("v1", privPEMv1, "", "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create v1 service: %v", err)
	}
	tokenV1, err := svcV1.IssueAccessToken(10, RoleWriter)
	if err != nil {
		t.Fatalf("issue v1 token: %v", err)
	}

	extraJSON, err := json.Marshal(map[string]string{"v1": pubPEMv1})
	if err != nil {
		t.Fatalf("marshal extra keys: %v", err)
	}
	svcV2Grace, err := NewES256TokenService("v2", privPEMv2, string(extraJSON), "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create v2 grace service: %v", err)
	}
	if _, err := svcV2Grace.VerifyAccessToken(tokenV1); err != nil {
		t.Fatalf("expected v1 token to verify during rotation grace period, got %v", err)
	}

	svcV2Strict, err := NewES256TokenService("v2", privPEMv2, "", "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create v2 strict service: %v", err)
	}
	_, err = svcV2Strict.VerifyAccessToken(tokenV1)
	if !errors.Is(err, ErrKeyRotated) {
		t.Fatalf("expected ErrKeyRotated when v1 key removed, got %v", err)
	}
}

func TestES256TokenService_RejectsInvalidTokens(t *testing.T) {
	svc, err := NewEphemeralES256TokenService("v1", "home-api", "home-web", 15*time.Minute)
	if err != nil {
		t.Fatalf("create token service: %v", err)
	}

	// Reject HS256 token even if kid matches.
	hsToken := jwt.NewWithClaims(jwt.SigningMethodHS256, AccessClaims{
		Role: RoleAdmin,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    "home-api",
			Audience:  jwt.ClaimStrings{"home-web"},
			Subject:   "1",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(10 * time.Minute)),
		},
	})
	hsToken.Header["kid"] = "v1"
	hsSigned, err := hsToken.SignedString([]byte("secret"))
	if err != nil {
		t.Fatalf("sign hs256 token: %v", err)
	}
	if _, err := svc.VerifyAccessToken(hsSigned); !errors.Is(err, ErrTokenInvalid) {
		t.Fatalf("expected ErrTokenInvalid for HS256 token, got %v", err)
	}

	// Reject wrong audience.
	otherAudSvc, err := NewES256TokenService("v1", func() string {
		_, pemStr, _ := mustGenerateECKeyPEM(t)
		return pemStr
	}(), "", "home-api", "other-app", 15*time.Minute)
	if err != nil {
		t.Fatalf("create other aud service: %v", err)
	}
	badAudTok, _ := otherAudSvc.IssueAccessToken(1, RoleReader)
	if _, err := svc.VerifyAccessToken(badAudTok); !errors.Is(err, ErrKeyRotated) && !errors.Is(err, ErrTokenInvalid) {
		t.Fatalf("expected error for mismatched key/aud, got %v", err)
	}
}
