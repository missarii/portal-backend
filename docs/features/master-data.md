# Master data

## Purpose

Public reference data for clients: product categories, banks/branches, brands, and location hierarchy.

## Location

`src/master-data/`

Admin-editable brand (and related) endpoints live under `src/admin/master-data/` — see [admin.md](./admin.md).

## Audience + auth

Public read APIs for buyer/seller clients. Admin writes use admin auth.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Categories | `/categories` |
| Banks / branches | `/banks`, `/branches` |
| Brands | `/brands` |
| Locations | `/locations` |

## Dependencies

Prisma; seed scripts under `prisma/seeds/`.

## Related docs

- Root README historically listed master-data capabilities; prefer this sheet + seeds.
- [PORTAL_DATABASE_DOCUMENTATION.MD](../PORTAL_DATABASE_DOCUMENTATION.MD) (schema-oriented, historical)
- [ENVIRONMENT_VARIABLES_GUIDE.md](../ENVIRONMENT_VARIABLES_GUIDE.md) where env affects seeds/runtime

## Architecture notes

**Status:** partial — standard controllers layout. Keep public master-data separate from admin master-data module; optional shared `shared/` for mappers. See [MIGRATION.md](../MIGRATION.md).
