# Control panel

## Purpose

Control-panel operator authentication and payout operations (ops tooling distinct from seller hub and admin console).

## Location

- `src/control-panel/auth/`
- `src/control-panel/payouts/`

## Audience + auth

Control-panel JWT (`ControlPanelJwtAuthGuard`).

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Auth | `/control-panel/auth` |
| Payouts | `/control-panel/payouts` |

## Dependencies

Prisma; payouts domain (`src/payouts/` and related); `ConfigService` for JWT secrets.

## Related docs

- [CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md](../CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md)
- [PAYMENT_DETAILS_API_DOCUMENTATION.md](../PAYMENT_DETAILS_API_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — Wave 4. Align folder trio; keep CP auth isolated from admin and seller. Parent `ControlPanelModule` recommended for AppModule. See [MIGRATION.md](../MIGRATION.md) and [payouts.md](./payouts.md).
