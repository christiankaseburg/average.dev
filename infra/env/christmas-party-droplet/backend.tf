terraform {
  backend "s3" {
    bucket         = "average-dev-tofu-state-bucket"
    key            = "env/christmas-party-droplet/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "average-dev-tofu-state-lock"
    encrypt        = true
  }
}
