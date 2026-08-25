# Media center

## Purpose

Seller media library: folders and files on S3 for use when creating products and store assets.

## Location

`src/media-center/`

## Audience + auth

Seller JWT.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Folders | `/seller/media-center/folders` |
| Files | `/seller/media-center/files` |

## Dependencies

`CommonModule` S3; Prisma; seller auth.

## Related docs

- [MEDIA_CENTER_API_DOCUMENTATION.md](../MEDIA_CENTER_API_DOCUMENTATION.md)
- [MEDIA_CENTER_FOLDER_BEHAVIOR.md](../MEDIA_CENTER_FOLDER_BEHAVIOR.md)
- [MEDIA_CENTER_IMPLEMENTATION_COMPLETE.md](../MEDIA_CENTER_IMPLEMENTATION_COMPLETE.md)

## Architecture notes

**Status:** partial — uses `controllers/` / `services/` / `dto/`. Migration: optionally nest under a seller product parent; keep reusing shared S3 (do not fork upload logic). See [MIGRATION.md](../MIGRATION.md).
