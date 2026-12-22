variable "repository_name" {
  type        = string
  description = "Name of the AWS ECR repository"
}

variable "max_image_count" {
  type        = number
  description = "Maximum number of tagged images to retain in ECR"
  default     = 20
}

variable "untagged_expire_days" {
  type        = number
  description = "Number of days before untagged ECR images expire"
  default     = 7
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to resources"
  default     = {}
}
