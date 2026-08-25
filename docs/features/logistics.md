# Logistics

## Purpose

Third-party delivery integration (Koombiyo): HTTP client, waybills, pickup queues, returns, location sync, and inbound webhooks.

## Location

`src/logistics/koombiyo/`

## Audience + auth

Webhook endpoints and internal/service calls (not buyer/seller JWT for provider callbacks). Seller/buyer order modules consume logistics services.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Webhooks | `/webhook/koombiyo` |

Other operations are service-driven from order flows and queues.

## Dependencies

Prisma; Bull queues; external Koombiyo HTTP API; order modules; config/secrets for provider credentials.

## Related docs

- [KOOMBIYO_INTEGRATION.md](../KOOMBIYO_INTEGRATION.md)
- [ORDER_FLOW_DOCUMENTATION.md](../ORDER_FLOW_DOCUMENTATION.md)
- [CRON_JOBS_DOCUMENTATION.md](../CRON_JOBS_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — already grouped under `logistics/`. Keep provider-specific code in its feature folder; shared logistics helpers can live under `logistics/shared/` if a second provider appears. See [MIGRATION.md](../MIGRATION.md).
