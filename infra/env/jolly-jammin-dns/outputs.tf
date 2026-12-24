output "zone_id" {
  value = aws_route53_zone.jolly_jammin.zone_id
}

output "name_servers" {
  value       = aws_route53_zone.jolly_jammin.name_servers
  description = "Copy these 4 Name Servers into Squarespace Domains Custom Name Servers for jollyjammin.com"
}
