variable "do_token" {
  type        = string
  description = "DigitalOcean API token"
  sensitive   = true
}

variable "ssh_public_key" {
  type        = string
  description = "SSH public key for GitHub Actions deployment access"
}

variable "region" {
  type        = string
  description = "DigitalOcean region slug"
  default     = "sfo3"
}

variable "size" {
  type        = string
  description = "DigitalOcean Droplet size slug"
  default     = "s-1vcpu-1gb"
}

variable "api_domain" {
  type        = string
  description = "FQDN for the Christmas Party API"
  default     = "api.christmaspartywithfriends.com"
}
