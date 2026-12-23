variable "bucket_name" {
  type        = string
  description = "Name of the S3 bucket"
}

variable "domain_name" {
  type        = string
  description = "The fully qualified domain name for the web app (e.g. dev.average.dev)"
}

variable "certificate_arn" {
  type        = string
  description = "The ARN of the ACM certificate for the CloudFront distribution"
}

variable "hosted_zone_id" {
  type        = string
  description = "The ID of the Route53 hosted zone to create the A record in"
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to resources"
  default     = {}
}

variable "enable_versioning" {
  type        = bool
  description = "Enable S3 bucket versioning for deployment safety"
  default     = false
}

variable "compress" {
  type        = bool
  description = "Enable CloudFront gzip/brotli compression for default cache behavior"
  default     = true
}

variable "www_redirect" {
  type        = bool
  description = "Add www.<domain_name> alias/DNS record and 301-redirect it to <domain_name>"
  default     = false
}
