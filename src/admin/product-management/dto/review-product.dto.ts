import {
    IsIn,
    IsString,
    IsOptional,
    IsArray,
    IsObject,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Per-field review decision.
 */
export class FieldDecisionDto {
    @IsIn(['APPROVED', 'REJECTED', 'EDIT_AND_APPROVE'])
    status: 'APPROVED' | 'REJECTED' | 'EDIT_AND_APPROVE';

    /** IDs from ProductRejectionReason table */
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    rejectionReasonIds?: string[];

    /** Free-text custom reason */
    @IsOptional()
    @IsString()
    customReason?: string;

    /**
     * Required when status = EDIT_AND_APPROVE.
     * Supported fields: title (corrected title), brand (corrected pending brand name),
     * category (valid level-3 category ID to replace seller's submitted category).
     */
    @IsOptional()
    @IsString()
    editedValue?: string;
}

/**
 * Decisions for a single variant option's media (images + video).
 * Used in variantOptionMediaDecisions keyed by optionId.
 */
export class OptionMediaDecisionDto {
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    images?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    video?: FieldDecisionDto;
}

/**
 * Decisions for a single variant combination (SKU).
 * Used in variantCombinationDecisions keyed by variantId.
 *
 * - VARIABLE:          title (if changeTitleWithVariant), highlights/specs/overview/whatInBox/freeItems (overrides), price, package
 * - WHOLESALE_VARIABLE: package only (price tiers are product-level via priceTier flat field)
 */
export class CombinationDecisionDto {
    /** Variant-specific title (only when changeTitleWithVariant=true) */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    title?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    highlights?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    specifications?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    overview?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    whatInBox?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    freeItems?: FieldDecisionDto;

    /** Price per combination — VARIABLE only */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    price?: FieldDecisionDto;

    /** Package dimensions/weight — VARIABLE and WHOLESALE_VARIABLE */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    package?: FieldDecisionDto;
}

/**
 * Full product review submission.
 *
 * ── Common fields (all product types) ──────────────────────────────
 *   title, brand, condition, category
 *   images (product cover)
 *   video (optional)
 *   highlights, specifications, overview, whatInBox (opt), freeItems (opt), warranty (opt), sizeGuide (opt)
 *
 * ── SINGLE ──────────────────────────────────────────────────────────
 *   + price, package  (flat)
 *
 * ── WHOLESALE_SINGLE ────────────────────────────────────────────────
 *   + priceTier, package  (flat)
 *
 * ── VARIABLE ────────────────────────────────────────────────────────
 *   + variantLevelDecisions        { [levelId]: FieldDecision }
 *   + variantOptionMediaDecisions  { [optionId]: { images, video } }
 *   + variantCombinationDecisions  { [variantId]: { title?, highlights?, price, package, ... } }
 *
 * ── WHOLESALE_VARIABLE ──────────────────────────────────────────────
 *   + priceTier  (flat — product-level tiers)
 *   + variantLevelDecisions
 *   + variantOptionMediaDecisions
 *   + variantCombinationDecisions  { [variantId]: { package } }
 *
 * Overall result: any REJECTED → REJECTED, all APPROVED → APPROVED
 */
export class ReviewProductDto {
    // ─── Basics (all types) ──────────────────────────────────────────────────

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    title: FieldDecisionDto;

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    brand: FieldDecisionDto;

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    condition: FieldDecisionDto;

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    category: FieldDecisionDto;

    // ─── Media — product cover (all types) ──────────────────────────────────

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    images: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    video?: FieldDecisionDto;

    // ─── Product Info — common (all types) ──────────────────────────────────

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    highlights: FieldDecisionDto;

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    specifications: FieldDecisionDto;

    @ValidateNested()
    @Type(() => FieldDecisionDto)
    overview: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    whatInBox?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    freeItems?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    warranty?: FieldDecisionDto;

    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    sizeGuide?: FieldDecisionDto;

    // ─── Price & Stock — flat (SINGLE / WHOLESALE_SINGLE) ───────────────────

    /** SINGLE only — flat price decision */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    price?: FieldDecisionDto;

    /** WHOLESALE_SINGLE and WHOLESALE_VARIABLE — flat product-level price tier decision */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    priceTier?: FieldDecisionDto;

    /** SINGLE and WHOLESALE_SINGLE only — flat package decision */
    @IsOptional()
    @ValidateNested()
    @Type(() => FieldDecisionDto)
    package?: FieldDecisionDto;

    // ─── Per-Variant decisions (VARIABLE / WHOLESALE_VARIABLE) ──────────────

    /**
     * Variants tab — one decision per variant LEVEL.
     * Key = VariantLevel.id (or WholesaleVariantLevel.id)
     * e.g. { "level_size_id": { status: "REJECTED", ... }, "level_color_id": { status: "APPROVED" } }
     */
    @IsOptional()
    @IsObject()
    variantLevelDecisions?: Record<string, FieldDecisionDto>;

    /**
     * Media tab — one { images, video } decision per option VALUE that has media.
     * Key = VariantOption.id (or WholesaleVariantOption.id)
     * e.g. { "opt_black_id": { images: { status: "APPROVED" }, video: { status: "APPROVED" } } }
     */
    @IsOptional()
    @IsObject()
    variantOptionMediaDecisions?: Record<string, OptionMediaDecisionDto>;

    /**
     * Product Info (Variant Info) + Price & Stock (Variant) tabs — one entry per SKU combination.
     * Key = ProductVariant.id (or WholesaleProductVariant.id)
     * e.g. { "var_id_1": { title: {...}, price: {...}, package: {...} } }
     */
    @IsOptional()
    @IsObject()
    variantCombinationDecisions?: Record<string, CombinationDecisionDto>;

    // ─── Admin Notes ─────────────────────────────────────────────────────────

    @IsOptional()
    @IsString()
    adminNotes?: string;
}

/**
 * Reject a product for policy / legal violation.
 * Bypasses field-level review — directly sets status → VIOLATION.
 */
export class RejectForViolationDto {
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    rejectionReasonIds?: string[];

    @IsOptional()
    @IsString()
    customReason?: string;

    @IsOptional()
    @IsString()
    adminNotes?: string;
}
