terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
  default_tags {
    tags = {
      Project     = "average.dev"
      Environment = "prod"
      Application = "jolly-jammin"
    }
  }
}

data "aws_caller_identity" "current" {}

data "aws_route53_zone" "jolly_jammin" {
  name = "jollyjammin.com"
}

resource "aws_acm_certificate" "jolly_jammin" {
  domain_name               = "jollyjammin.com"
  subject_alternative_names = ["*.jollyjammin.com"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }

  tags = {
    Application = "jolly-jammin"
  }
}

resource "aws_route53_record" "cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.jolly_jammin.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }

  allow_overwrite = true
  name            = each.value.name
  records         = [each.value.record]
  ttl             = 60
  type            = each.value.type
  zone_id         = data.aws_route53_zone.jolly_jammin.zone_id
}

resource "aws_acm_certificate_validation" "jolly_jammin" {
  certificate_arn         = aws_acm_certificate.jolly_jammin.arn
  validation_record_fqdns = [for record in aws_route53_record.cert_validation : record.fqdn]
}

data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

module "jolly_jammin_web" {
  source            = "../../modules/average-dev-web"
  bucket_name       = "jollyjammin-com-web"
  domain_name       = "jollyjammin.com"
  hosted_zone_id    = data.aws_route53_zone.jolly_jammin.id
  certificate_arn   = aws_acm_certificate_validation.jolly_jammin.certificate_arn
  enable_versioning = true
  compress          = true
  www_redirect      = true

  tags = {
    Application = "jolly-jammin-web"
  }
}

module "jolly_jammin_ecr" {
  source          = "../../modules/ecr"
  repository_name = "jolly-jammin-api"
  max_image_count = 20

  tags = {
    Application = "jolly-jammin-api"
  }
}

# Least-privilege GitHub Actions OIDC Role for Jolly Jammin deployments
resource "aws_iam_role" "github_actions" {
  name = "github-actions-jolly-jammin"

  tags = {
    Application = "jolly-jammin"
  }

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRoleWithWebIdentity"
        Effect = "Allow"
        Principal = {
          Federated = data.aws_iam_openid_connect_provider.github.arn
        }
        Condition = {
          StringLike = {
            "token.actions.githubusercontent.com:sub" = [
              "repo:christiankaseburg/average.dev:ref:refs/heads/main",
              "repo:christiankaseburg/average.dev:environment:production"
            ]
          }
          StringEquals = {
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          }
        }
      }
    ]
  })
}

resource "aws_iam_role_policy" "github_actions" {
  name = "github-actions-jolly-jammin-policy"
  role = aws_iam_role.github_actions.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "WebBucketAccess"
        Effect = "Allow"
        Action = [
          "s3:ListBucket",
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject"
        ]
        Resource = [
          "arn:aws:s3:::jollyjammin-com-web",
          "arn:aws:s3:::jollyjammin-com-web/*"
        ]
      },
      {
        Sid    = "CloudFrontLookup"
        Effect = "Allow"
        Action = [
          "cloudfront:ListDistributions"
        ]
        Resource = "*"
      },
      {
        Sid    = "CloudFrontInvalidate"
        Effect = "Allow"
        Action = [
          "cloudfront:CreateInvalidation"
        ]
        Resource = module.jolly_jammin_web.cloudfront_distribution_arn
      },
      {
        Sid    = "EcrAuthToken"
        Effect = "Allow"
        Action = [
          "ecr:GetAuthorizationToken"
        ]
        Resource = "*"
      },
      {
        Sid    = "EcrRepositoryAccess"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:CompleteLayerUpload",
          "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
          "ecr:BatchGetImage",
          "ecr:DescribeImages",
          "ecr:DescribeRepositories"
        ]
        Resource = module.jolly_jammin_ecr.repository_arn
      },
      {
        Sid    = "Route53ReadZones"
        Effect = "Allow"
        Action = [
          "route53:ListHostedZones",
          "route53:ListHostedZonesByName",
          "route53:GetChange"
        ]
        Resource = "*"
      },
      {
        Sid    = "Route53ManageRecords"
        Effect = "Allow"
        Action = [
          "route53:ChangeResourceRecordSets",
          "route53:ListResourceRecordSets",
          "route53:GetHostedZone",
          "route53:ListTagsForResource"
        ]
        Resource = data.aws_route53_zone.jolly_jammin.arn
      },
      {
        Sid    = "DropletStateList"
        Effect = "Allow"
        Action = [
          "s3:ListBucket"
        ]
        Resource = "arn:aws:s3:::average-dev-tofu-state-bucket"
      },
      {
        Sid    = "DropletStateObjects"
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject"
        ]
        Resource = [
          "arn:aws:s3:::average-dev-tofu-state-bucket/env/jolly-jammin-droplet/terraform.tfstate",
          "arn:aws:s3:::average-dev-tofu-state-bucket/env/jolly-jammin-droplet/terraform.tfstate.tflock"
        ]
      },
      {
        Sid    = "DropletStateLock"
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:DeleteItem"
        ]
        Resource = "arn:aws:dynamodb:us-east-1:${data.aws_caller_identity.current.account_id}:table/average-dev-tofu-state-lock"
      }
    ]
  })
}
