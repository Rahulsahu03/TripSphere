# Deployment, Backups & Operations Guide

## Environment Separation
- **Local**: `.env` copied from `.env.example`, `COOKIE_SECURE=false`, sandbox providers.
- **Staging**: Separate PostgreSQL/Redis instances, `COOKIE_SECURE=true`, TLS via reverse proxy (Caddy/Nginx).
- **Production**: Managed PostgreSQL (private VPC, no public port 5432), managed Redis, rotated 64-byte JWT & webhook secrets, manual GitHub Actions environment approval.

## Database Backup & Restore Procedure
```bash
# Backup (compressed custom format)
pg_dump -Fc -U tripsphere -d tripsphere -f tripsphere_$(date +%Y%m%d).dump

# Restore
pg_restore -c -U tripsphere -d tripsphere tripsphere_20261221.dump
```

## Reverse Proxy HTTPS Checklist
- Terminate TLS 1.2/1.3 at Nginx/Caddy/Cloud Load Balancer.
- Forward `X-Forwarded-Proto: https` and `X-Request-Id`.
- Expose only ports 80/443 publicly; keep PostgreSQL (5432), Redis (6379), and FastAPI (8000) on internal Docker network.
