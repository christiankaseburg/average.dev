# Deploy Configuration

This directory contains Docker Compose and Caddy configuration files for each service hosted on the Raspberry Pi lab.

## Structure

```
deploy/
  home/
    docker-compose.yml   — Home website API + Caddy
    Caddyfile            — Caddy routing rules for home-web
```

## Home Stack

The home stack serves the average.dev home page website via a Go API + Caddy.

## Deploying

Deployment is handled automatically by the GitHub Actions workflows on push to `main`.
You can also trigger manually via `workflow_dispatch` in the GitHub Actions UI.
