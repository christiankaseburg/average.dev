output "web_bucket_name" {
  value = module.goofy_goofer_web.bucket_name
}

output "cloudfront_distribution_id" {
  value = module.goofy_goofer_web.cloudfront_distribution_id
}

output "cloudfront_domain_name" {
  value = module.goofy_goofer_web.cloudfront_domain_name
}

output "ecr_repository_url" {
  value = module.goofy_goofer_ecr.repository_url
}

output "github_actions_role_arn" {
  value = aws_iam_role.github_actions.arn
}
