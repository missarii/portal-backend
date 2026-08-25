# Payouts

## Purpose

Seller payout calculation/scheduling/initiation (background) and seller-facing payment summary/payout list APIs; control-panel payout operations are covered under control panel but share the payout domain.

## Location

- `src/payouts/` — background / domain orchestration
- `src/partner-account/ecommerce/payments/` — seller HTTP (summary, payouts, commission views)
- `src/control-panel/payouts/` — CP HTTP (see [control-panel.md](./control-panel.md))
- `src/admin/commission-rates/` — admin rate config (see [admin.md](./admin.md))

## Audience + auth

| Surface | Auth |
|---------|------|
| Background payouts | Scheduled / internal |
| Seller payments APIs | Seller JWT |
| CP payouts | Control-panel JWT |
| Admin commission rates | Admin JWT + roles |

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Seller payouts | `/partners/ecommerce/payments/payouts` |
| Seller payment summary | `/partners/ecommerce/payments/summary` |
| Seller commission rates/calculator | `/partners/ecommerce/payments/commission-rates`, `.../commission-calculator` |
| CP payouts | `/control-panel/payouts` |
| Admin commission rates | `/admin/commission-rates` |

## Dependencies

Prisma; Bull/cron; control-panel and seller auth modules; commission configuration.

## Related docs

- [PAYMENT_DETAILS_API_DOCUMENTATION.md](../PAYMENT_DETAILS_API_DOCUMENTATION.md)
- [CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md](../CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md)
- [CRON_JOBS_DOCUMENTATION.md](../CRON_JOBS_DOCUMENTATION.md)

## Architecture notes

**Status:** partial / legacy mix — domain split across seller payments tree, `payouts/`, and CP. Migration: keep auth boundaries; consider a clear payouts product root with `shared/` for calculation, separate HTTP features per audience. See [MIGRATION.md](../MIGRATION.md).
