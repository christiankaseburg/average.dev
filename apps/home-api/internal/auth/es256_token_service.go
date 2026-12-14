package auth

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var (
	// ErrTokenExpired indicates the access token's exp claim has passed.
	ErrTokenExpired = errors.New("access token expired")
	// ErrKeyRotated indicates the token's kid is unknown or has been retired.
	ErrKeyRotated = errors.New("signing key rotated or unknown")
	// ErrTokenInvalid indicates the token is malformed or failed signature/claim checks.
	ErrTokenInvalid = errors.New("invalid access token")
)

// AccessClaims defines the minimal claims carried inside an access token JWT.
type AccessClaims struct {
	Role Role `json:"role"`
	jwt.RegisteredClaims
}

// AccessTokenService issues and verifies short-lived access tokens.
type AccessTokenService interface {
	IssueAccessToken(userID int64, role Role) (string, error)
	VerifyAccessToken(tokenStr string) (*AccessClaims, error)
}

// ES256TokenService issues and verifies ES256 (ECDSA P-256) JWTs with kid rotation support.
type ES256TokenService struct {
	activeKID  string
	privateKey *ecdsa.PrivateKey
	publicKeys map[string]*ecdsa.PublicKey
	issuer     string
	audience   string
	accessTTL  time.Duration
}

// NewES256TokenService constructs an ES256TokenService from a PEM-encoded EC private key
// and optional JSON map of extra trusted public keys (kid -> PEM) for zero-downtime rotation.
func NewES256TokenService(
	activeKID string,
	privateKeyPEM string,
	extraPublicKeysJSON string,
	issuer string,
	audience string,
	accessTTL time.Duration,
) (*ES256TokenService, error) {
	if strings.TrimSpace(activeKID) == "" {
		return nil, errors.New("active kid must not be empty")
	}
	privKey, err := parseECPrivateKeyPEM(privateKeyPEM)
	if err != nil {
		return nil, fmt.Errorf("parse active private key: %w", err)
	}

	pubKeys := map[string]*ecdsa.PublicKey{
		activeKID: &privKey.PublicKey,
	}

	if strings.TrimSpace(extraPublicKeysJSON) != "" {
		var rawMap map[string]string
		if err := json.Unmarshal([]byte(extraPublicKeysJSON), &rawMap); err != nil {
			return nil, fmt.Errorf("parse extra public keys json: %w", err)
		}
		for kid, pemStr := range rawMap {
			pubKey, err := parseECPublicKeyPEM(pemStr)
			if err != nil {
				return nil, fmt.Errorf("parse public key %q: %w", kid, err)
			}
			pubKeys[kid] = pubKey
		}
	}

	return &ES256TokenService{
		activeKID:  activeKID,
		privateKey: privKey,
		publicKeys: pubKeys,
		issuer:     issuer,
		audience:   audience,
		accessTTL:  accessTTL,
	}, nil
}

// NewEphemeralES256TokenService generates an in-memory P-256 keypair for local development or tests.
func NewEphemeralES256TokenService(
	activeKID string,
	issuer string,
	audience string,
	accessTTL time.Duration,
) (*ES256TokenService, error) {
	privKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("generate ephemeral P-256 key: %w", err)
	}
	return &ES256TokenService{
		activeKID:  activeKID,
		privateKey: privKey,
		publicKeys: map[string]*ecdsa.PublicKey{activeKID: &privKey.PublicKey},
		issuer:     issuer,
		audience:   audience,
		accessTTL:  accessTTL,
	}, nil
}

// IssueAccessToken creates and signs a short-lived ES256 access token for the given user.
func (s *ES256TokenService) IssueAccessToken(userID int64, role Role) (string, error) {
	now := time.Now().UTC()
	claims := AccessClaims{
		Role: ParseRole(string(role)),
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    s.issuer,
			Audience:  jwt.ClaimStrings{s.audience},
			Subject:   strconv.FormatInt(userID, 10),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.accessTTL)),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ID:        uuid.NewString(),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodES256, claims)
	token.Header["kid"] = s.activeKID

	signed, err := token.SignedString(s.privateKey)
	if err != nil {
		return "", fmt.Errorf("sign ES256 access token: %w", err)
	}
	return signed, nil
}

// VerifyAccessToken validates signature, algorithm, kid, issuer, audience, and expiration.
func (s *ES256TokenService) VerifyAccessToken(tokenStr string) (*AccessClaims, error) {
	claims := &AccessClaims{}
	parsed, err := jwt.ParseWithClaims(
		tokenStr,
		claims,
		func(t *jwt.Token) (any, error) {
			kid, ok := t.Header["kid"].(string)
			if !ok || kid == "" {
				return nil, ErrKeyRotated
			}
			pubKey, exists := s.publicKeys[kid]
			if !exists {
				return nil, ErrKeyRotated
			}
			return pubKey, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodES256.Alg()}),
		jwt.WithIssuer(s.issuer),
		jwt.WithAudience(s.audience),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(30*time.Second),
	)
	if err != nil {
		if errors.Is(err, ErrKeyRotated) {
			return nil, ErrKeyRotated
		}
		if errors.Is(err, jwt.ErrTokenExpired) {
			return nil, ErrTokenExpired
		}
		return nil, fmt.Errorf("%w: %v", ErrTokenInvalid, err)
	}

	if !parsed.Valid {
		return nil, ErrTokenInvalid
	}

	return claims, nil
}

func parseECPrivateKeyPEM(rawPEM string) (*ecdsa.PrivateKey, error) {
	normalized := strings.ReplaceAll(rawPEM, `\n`, "\n")
	block, _ := pem.Decode([]byte(normalized))
	if block == nil {
		return nil, errors.New("failed to decode PEM block")
	}

	if key, err := x509.ParseECPrivateKey(block.Bytes); err == nil {
		return key, nil
	}

	pkcs8Key, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, fmt.Errorf("failed to parse EC private key: %w", err)
	}
	ecKey, ok := pkcs8Key.(*ecdsa.PrivateKey)
	if !ok {
		return nil, errors.New("private key is not ECDSA")
	}
	return ecKey, nil
}

func parseECPublicKeyPEM(rawPEM string) (*ecdsa.PublicKey, error) {
	normalized := strings.ReplaceAll(rawPEM, `\n`, "\n")
	block, _ := pem.Decode([]byte(normalized))
	if block == nil {
		return nil, errors.New("failed to decode public key PEM block")
	}

	pub, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, fmt.Errorf("failed to parse EC public key: %w", err)
	}
	ecPub, ok := pub.(*ecdsa.PublicKey)
	if !ok {
		return nil, errors.New("public key is not ECDSA")
	}
	return ecPub, nil
}
