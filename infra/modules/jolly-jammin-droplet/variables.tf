variable "ssh_public_key" {
  type        = string
  description = "Ed25519 SSH public key used by GitHub Actions to manage the Droplet"
}

variable "region" {
  type        = string
  description = "DigitalOcean region slug (e.g. sfo3)"
  default     = "sfo3"
}

variable "size" {
  type        = string
  description = "DigitalOcean Droplet size slug (e.g. s-1vcpu-1gb)"
  default     = "s-1vcpu-1gb"
}

variable "droplet_name" {
  type        = string
  description = "Name of the DigitalOcean Droplet"
  default     = "jolly-jammin-api"
}

variable "api_domain" {
  type        = string
  description = "FQDN pointing to the Droplet (e.g. api.jollyjammin.com)"
}

variable "hosted_zone_id" {
  type        = string
  description = "Route53 hosted zone ID for jollyjammin.com"
}

variable "tags" {
  type        = list(string)
  description = "DigitalOcean tags applied to the Droplet"
  default     = ["jolly-jammin", "jolly-jammin-api"]
}
