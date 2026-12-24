terraform {
  required_providers {
    digitalocean = {
      source  = "digitalocean/digitalocean"
      version = "~> 2.40"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "digitalocean" {
  token = var.do_token
}

provider "aws" {
  region = "us-east-1"
  default_tags {
    tags = {
      Project     = "average.dev"
      Environment = "prod"
      Application = "goofy-goofer-api"
    }
  }
}

data "aws_route53_zone" "goofy_goofer" {
  name = "goofygoofer.com"
}

module "droplet" {
  source         = "../../modules/goofy-goofer-droplet"
  ssh_public_key = var.ssh_public_key
  region         = var.region
  size           = var.size
  api_domain     = var.api_domain
  hosted_zone_id = data.aws_route53_zone.goofy_goofer.id
}
