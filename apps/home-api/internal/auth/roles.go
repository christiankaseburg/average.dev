package auth

import "strings"

// Role represents an authorization role assigned to an authenticated user.
type Role string

const (
	RoleReader Role = "READER"
	RoleWriter Role = "WRITER"
	RoleAdmin  Role = "ADMIN"
)

// ParseRole normalizes a persisted role string into a supported Role, defaulting to RoleReader.
func ParseRole(raw string) Role {
	switch Role(strings.ToUpper(strings.TrimSpace(raw))) {
	case RoleAdmin:
		return RoleAdmin
	case RoleWriter:
		return RoleWriter
	case RoleReader:
		return RoleReader
	default:
		return RoleReader
	}
}

// HasRole returns true if actor is non-nil and holds at least one of the allowed roles.
func HasRole(actor *Actor, allowed ...Role) bool {
	if actor == nil {
		return false
	}
	for _, r := range allowed {
		if actor.Role == r {
			return true
		}
	}
	return false
}
