output "droplet_id" {
  value = digitalocean_droplet.api.id
}

output "droplet_ipv4" {
  value = digitalocean_droplet.api.ipv4_address
}

output "api_fqdn" {
  value = aws_route53_record.api.fqdn
}
