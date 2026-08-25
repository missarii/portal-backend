# Migration playbook

How to move this repo toward the canonical product → feature architecture without a big-bang rewrite.

Canonical layout and layering are defined in [ARCHITECTURE.md](./ARCHITECTURE.md) and [`.cursor/rules/clean-architecture-solid.mdc`](../.cursor/rules/clean-architecture-solid.mdc). Layout reference in source: `src/portal-business/` (folder shape only).

## Target shape

```text
src/{product}/
  {product}.module.ts
  shared/                         # optional
  {feature}/
    {feature}.module.ts
    controllers/
    services/
    dto/
```

`AppModule` should import **product parents** (and shared infra), not dozens of leaf feature modules.

## Rules of engagement

1. **New features** always use the canonical layout. Never copy deep trees like `partner-registration/ecommerce/...` or flat single-folder dumps.
2. **Touching legacy** — improve toward canonical when practical (boy scout). Do not expand legacy shapes.
3. **Parent modules** own children; reduce flat leaf imports in [`src/app.module.ts`](../src/app.module.ts) over time (mirror how `PortalBusinessModule` is imported once).
4. **Response contracts** — named envelopes + typed `*-response.dto.ts` on endpoints you touch ([`api-response-envelope.mdc`](../.cursor/rules/api-response-envelope.mdc)).
5. **Auth audiences stay separated** — buyer / seller / admin / control panel ([`nestjs-auth-guards.mdc`](../.cursor/rules/nestjs-auth-guards.mdc)).
6. **Shared infra** stays in `src/common/` (S3, logging helpers). Do not reimplement inside feature services.
7. Controllers stay thin; services do not take Nest `Request` / `@Res()`.

## Suggested waves

Priority is pain × isolation. Update the matching [features/](./features/) sheet status when a wave lands.

### Wave 1 — Easy wins

Flatten modules that already sit at `src/{name}/` but lack `controllers/` / `services/` / `dto/` (example: `buyer-account`). Keep public route prefixes stable.

**Done when:** folder matches the feature trio; controller only delegates; response DTO where touched.

### Wave 2 — Product / domain aggregators

Introduce or strengthen parent Nest modules so `AppModule` imports fewer leaves (pattern already used by `ProductsModule` and `PortalBusinessModule`). Prefer grouping by product or clear domain root rather than new deep nesting.

**Done when:** related features import through one parent; `AppModule` import list shrinks for that area.

### Wave 3 — Deep seller trees

`partner-registration` and `partner-account` (and related `partners-auth` channel nesting):

- Flatten `ecommerce/` channel nesting where possible.
- One feature folder per concern under a seller/product root.
- Move cross-slice helpers into `shared/`.
- Keep route prefixes stable unless a versioned API change is planned.

**Done when:** no unnecessary multi-level channel folders; parent module wires children; layout matches canonical.

### Wave 4 — Admin and control panel

Align `src/admin/*` and `src/control-panel/*` to `controllers/` / `services/` / `dto/` consistently. Keep auth modules and role guards at the product boundary.

**Done when:** consistent feature folders; no Prisma in controllers; audience guards unchanged.

### Wave 5 — Contracts pass

On any endpoint you modify:

- Add or reuse response DTOs and named envelopes.
- Stop returning raw Prisma rows or bare arrays.
- Prefer shared `select` + `GetPayload` types where the same row shape is reused.

**Done when:** touched endpoints match [api-response-envelope](../.cursor/rules/api-response-envelope.mdc).

### Wave 6 — Docs hygiene

After a module migrates:

- Update [FEATURES.md](./FEATURES.md) status (`legacy` → `partial` → `canonical`).
- Update the area sheet under [features/](./features/).
- Optionally move obsolete `*_IMPLEMENTATION_COMPLETE*` / notion dumps to `docs/archive/` and label them historical (separate cleanup PR).

## PR checklist

**Do**

- [ ] New code under `src/{product}/{feature}/` with `controllers/` / `services/` / `dto/`
- [ ] Thin controller; service owns rules; Prisma only in services (or shared infra)
- [ ] Audience-correct guard; IDs passed as args into services
- [ ] Request DTOs with class-validator; response envelope + response DTO when changing the contract
- [ ] Reuse `CommonModule` / S3 instead of duplicating upload logic
- [ ] Update feature sheet + inventory status if layout changed

**Don’t**

- [ ] Add new leaves directly to `AppModule` when a parent product module should own them
- [ ] Deepen `.../ecommerce/...` or other legacy nesting for new work
- [ ] Put business workflows in DTOs or Prisma in controllers
- [ ] Mix buyer/seller/admin/CP auth in one module
- [ ] Return bare arrays / untyped Prisma payloads from new or touched endpoints

## Out of scope

- Rewriting product domain logic “because docs said so”
- Mobile app changes (see [`.cursor/rules/portal-mobile-app.mdc`](../.cursor/rules/portal-mobile-app.mdc) if touching the sibling app)
- Data migrations unless a folder move requires path-only code refactors
- Deleting all legacy API markdown in the same PR as a structural move

## Status vocabulary

Used in [FEATURES.md](./FEATURES.md) and feature sheets:

| Status | Meaning |
|--------|---------|
| `canonical` | Product → feature layout; parent module; trio folders; good contract hygiene |
| `partial` | Mostly `controllers/`/`services/`/`dto/` but missing product parent, mixed responses, or leftover nesting |
| `legacy` | Deep nesting, flat dumps, or many leaf imports in `AppModule` |
