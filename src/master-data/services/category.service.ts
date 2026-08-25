import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Category } from '@prisma/client';

/**
 * Category specification response type
 */
export interface CategorySpecificationResponse {
    id: string;
    name: string;
    values: string[];
    sortOrder: number;
}

/**
 * Service for managing hierarchical product categories
 * Supports multiple levels (Level 1 → Level 2 → Level 3 → Level 4, etc.)
 */
@Injectable()
export class CategoryService {
    private readonly logger = new Logger(CategoryService.name);

    constructor(private prisma: PrismaService) { }

    /**
     * Get all top-level (Level 1) categories
     * @returns Array of Level 1 categories
     */
    async getLevel1Categories(): Promise<Category[]> {
        return this.prisma.category.findMany({
            where: {
                level: 1,
                isActive: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get all categories at a specific level
     * @param level - The level number (1, 2, 3, etc.)
     * @returns Array of categories at that level
     */
    async getCategoriesByLevel(level: number): Promise<Category[]> {
        return this.prisma.category.findMany({
            where: {
                level,
                isActive: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get subcategories (children) of a specific category
     * @param parentId - The parent category ID
     * @returns Array of child categories
     */
    async getSubcategories(parentId: string): Promise<Category[]> {
        // First verify parent exists
        const parent = await this.prisma.category.findUnique({
            where: { id: parentId },
        });

        if (!parent) {
            throw new NotFoundException('Parent category not found');
        }

        return this.prisma.category.findMany({
            where: {
                parentId,
                isActive: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get subcategories by parent slug
     * @param parentSlug - The parent category slug (URL-friendly name)
     * @returns Array of child categories
     */
    async getSubcategoriesBySlug(parentSlug: string): Promise<Category[]> {
        const parent = await this.prisma.category.findUnique({
            where: { slug: parentSlug },
        });

        if (!parent) {
            throw new NotFoundException('Parent category not found');
        }

        return this.prisma.category.findMany({
            where: {
                parentId: parent.id,
                isActive: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get a single category by ID with its immediate children
     * @param id - Category ID
     * @returns Category with children
     */
    async getCategoryWithChildren(id: string) {
        const category = await this.prisma.category.findUnique({
            where: { id },
            include: {
                children: {
                    where: { isActive: true },
                    orderBy: { sortOrder: 'asc' },
                },
                parent: true,
            },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        return category;
    }

    /**
     * Get a single category by slug with its immediate children
     * @param slug - Category slug
     * @returns Category with children
     */
    async getCategoryBySlugWithChildren(slug: string) {
        const category = await this.prisma.category.findUnique({
            where: { slug },
            include: {
                children: {
                    where: { isActive: true },
                    orderBy: { sortOrder: 'asc' },
                },
                parent: true,
            },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        return category;
    }

    /**
     * Get the full category tree (all levels nested)
     * Useful for building navigation menus
     * @returns Full hierarchical category tree
     */
    async getCategoryTree() {
        // Get all Level 1 categories with nested children
        const level1Categories = await this.prisma.category.findMany({
            where: {
                level: 1,
                isActive: true,
            },
            orderBy: { sortOrder: 'asc' },
            include: {
                children: {
                    where: { isActive: true },
                    orderBy: { sortOrder: 'asc' },
                    include: {
                        children: {
                            where: { isActive: true },
                            orderBy: { sortOrder: 'asc' },
                            include: {
                                children: {
                                    where: { isActive: true },
                                    orderBy: { sortOrder: 'asc' },
                                },
                            },
                        },
                    },
                },
            },
        });

        return level1Categories;
    }

    /**
     * Get category breadcrumb (path from root to current category)
     * @param id - Category ID
     * @returns Array of categories from root to current
     */
    async getCategoryBreadcrumb(id: string): Promise<Category[]> {
        const breadcrumb: Category[] = [];
        let currentId: string | null = id;

        while (currentId) {
            const category = await this.prisma.category.findUnique({
                where: { id: currentId },
            });

            if (!category) break;

            breadcrumb.unshift(category); // Add to beginning
            currentId = category.parentId;
        }

        if (breadcrumb.length === 0) {
            throw new NotFoundException('Category not found');
        }

        return breadcrumb;
    }

    /**
     * Get category breadcrumb by slug
     * @param slug - Category slug
     * @returns Array of categories from root to current
     */
    async getCategoryBreadcrumbBySlug(slug: string): Promise<Category[]> {
        const category = await this.prisma.category.findUnique({
            where: { slug },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        return this.getCategoryBreadcrumb(category.id);
    }

    /**
     * Search categories by name
     * @param query - Search query
     * @returns Matching categories
     */
    async searchCategories(query: string): Promise<Category[]> {
        return this.prisma.category.findMany({
            where: {
                isActive: true,
                name: {
                    contains: query,
                    mode: 'insensitive',
                },
            },
            orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }],
            take: 20,
        });
    }

    /**
     * Get all categories (flat list), with optional family-aware search.
     * When q is provided, finds all name matches at any level, then expands
     * upward to include ancestors and downward to include all descendants.
     */
    async getAllCategories(q?: string): Promise<Category[]> {
        const all = await this.prisma.category.findMany({
            where: { isActive: true },
            orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }],
        });

        if (!q) return all;

        const byId = new Map(all.map(c => [c.id, c]));
        const childrenOf = new Map<string, string[]>();
        for (const c of all) {
            if (c.parentId) {
                if (!childrenOf.has(c.parentId)) childrenOf.set(c.parentId, []);
                childrenOf.get(c.parentId)!.push(c.id);
            }
        }

        const lower = q.toLowerCase();
        const matches = all.filter(c => c.name.toLowerCase().includes(lower));

        const resultIds = new Set<string>();

        const addAncestors = (id: string) => {
            const cat = byId.get(id);
            if (!cat) return;
            resultIds.add(id);
            if (cat.parentId) addAncestors(cat.parentId);
        };

        const addDescendants = (id: string) => {
            resultIds.add(id);
            for (const childId of childrenOf.get(id) ?? []) addDescendants(childId);
        };

        for (const match of matches) {
            addAncestors(match.id);
            addDescendants(match.id);
        }

        return all.filter(c => resultIds.has(c.id));
    }

    /**
     * Get category by ID
     * @param id - Category ID
     * @returns Category
     */
    async getCategoryById(id: string): Promise<Category> {
        const category = await this.prisma.category.findUnique({
            where: { id },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        return category;
    }

    /**
     * Get category by slug
     * @param slug - Category slug
     * @returns Category
     */
    async getCategoryBySlug(slug: string): Promise<Category> {
        const category = await this.prisma.category.findUnique({
            where: { slug },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        return category;
    }

    /**
     * Get Level 1 categories with minimal fields (id, slug, name, level)
     * @returns Flat list of Level 1 categories
     */
    async getLevel1CategoriesFlat(): Promise<{ id: string; slug: string; name: string; level: number }[]> {
        return this.prisma.category.findMany({
            where: {
                level: 1,
                isActive: true,
            },
            select: {
                id: true,
                slug: true,
                name: true,
                level: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get Level 2 categories with minimal fields (id, slug, name, level)
     * @returns Flat list of Level 2 categories
     */
    async getLevel2CategoriesFlat(): Promise<{ id: string; slug: string; name: string; level: number }[]> {
        return this.prisma.category.findMany({
            where: {
                level: 2,
                isActive: true,
            },
            select: {
                id: true,
                slug: true,
                name: true,
                level: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get Level 3 categories with minimal fields (id, slug, name, level)
     * @returns Flat list of Level 3 categories
     */
    async getLevel3CategoriesFlat(): Promise<{ id: string; slug: string; name: string; level: number }[]> {
        return this.prisma.category.findMany({
            where: {
                level: 3,
                isActive: true,
            },
            select: {
                id: true,
                slug: true,
                name: true,
                level: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get Level 2 categories under a specific Level 1 parent with minimal fields
     * @param parentId - Parent category ID (Level 1)
     * @returns Flat list of Level 2 categories under the parent
     */
    async getLevel2CategoriesByParentFlat(parentId: string): Promise<{ id: string; slug: string; name: string; level: number }[]> {
        // Verify parent exists and is Level 1
        const parent = await this.prisma.category.findUnique({
            where: { id: parentId },
        });

        if (!parent) {
            throw new NotFoundException('Parent category not found');
        }

        if (parent.level !== 1) {
            throw new NotFoundException('Parent category must be Level 1');
        }

        return this.prisma.category.findMany({
            where: {
                parentId: parentId,
                level: 2,
                isActive: true,
            },
            select: {
                id: true,
                slug: true,
                name: true,
                level: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Get Level 3 categories under a specific Level 2 parent with minimal fields
     * @param parentId - Parent category ID (Level 2)
     * @returns Flat list of Level 3 categories under the parent
     */
    async getLevel3CategoriesByParentFlat(parentId: string): Promise<{ id: string; slug: string; name: string; level: number }[]> {
        // Verify parent exists and is Level 2
        const parent = await this.prisma.category.findUnique({
            where: { id: parentId },
        });

        if (!parent) {
            throw new NotFoundException('Parent category not found');
        }

        if (parent.level !== 2) {
            throw new NotFoundException('Parent category must be Level 2');
        }

        return this.prisma.category.findMany({
            where: {
                parentId: parentId,
                level: 3,
                isActive: true,
            },
            select: {
                id: true,
                slug: true,
                name: true,
                level: true,
            },
            orderBy: { sortOrder: 'asc' },
        });
    }

    /**
     * Product picker: suggestions from title keywords + full/filtered tree.
     * Used on the add-product screen to auto-suggest relevant categories from
     * the product title and provide a browsable/searchable full tree alongside.
     *
     * @param title  Product title — keywords extracted and matched against L2/L3 names
     * @param q      Optional search term — filters the full tree from L1 down
     */
    async getProductPicker(title?: string, q?: string) {
        // Single flat fetch — all processing done in-memory.
        const all = await this.prisma.category.findMany({
            where: { isActive: true },
            orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }],
            select: { id: true, name: true, slug: true, level: true, parentId: true },
        });

        const byId = new Map(all.map(c => [c.id, c]));

        // childrenOf[parentId] = sorted child nodes
        const childrenOf = new Map<string, typeof all>();
        for (const c of all) {
            if (!c.parentId) continue;
            if (!childrenOf.has(c.parentId)) childrenOf.set(c.parentId, []);
            childrenOf.get(c.parentId)!.push(c);
        }

        return {
            suggestions: this.buildSuggestions(all, childrenOf, byId, title),
            tree: this.buildPickerTree(childrenOf, all, q),
        };
    }

    // ─── Product picker helpers ───────────────────────────────────────────────

    private buildSuggestions(
        all: { id: string; name: string; slug: string; level: number; parentId: string | null }[],
        childrenOf: Map<string, typeof all>,
        byId: Map<string, typeof all[0]>,
        title?: string,
    ) {
        if (!title?.trim()) return [];

        const STOP_WORDS = new Set([
            'the', 'and', 'for', 'with', 'from', 'this', 'that', 'into',
            'over', 'about', 'under', 'after', 'before', 'within', 'without',
        ]);

        const keywords = [...new Set(
            title
                .toLowerCase()
                .split(/[\s\-\/,.()+&]+/)
                .map(w => w.replace(/[^a-z0-9]/g, ''))
                .filter(w => w.length >= 3 && !STOP_WORDS.has(w)),
        )];

        if (!keywords.length) return [];

        // Score each L2 by direct name hits and by hits on its L3 children.
        const l2Scores = new Map<string, number>();

        for (const cat of all) {
            const nameLower = cat.name.toLowerCase();
            const hits = keywords.filter(k => nameLower.includes(k)).length;
            if (hits === 0) continue;

            if (cat.level === 2) {
                l2Scores.set(cat.id, (l2Scores.get(cat.id) ?? 0) + hits);
            }
            if (cat.level === 3 && cat.parentId) {
                // L3 hit surfaces its L2 parent
                l2Scores.set(cat.parentId, (l2Scores.get(cat.parentId) ?? 0) + hits);
            }
        }

        if (!l2Scores.size) return [];

        // Group matched L2s under their L1 parent — same L1 → L2 → L3 shape as the tree section.
        const l1Groups = new Map<string, { score: number; l2Nodes: object[] }>();

        for (const [l2Id, score] of l2Scores.entries()) {
            const l2 = byId.get(l2Id);
            if (!l2 || !l2.parentId) continue;
            const l3s = (childrenOf.get(l2Id) ?? []).filter(c => c.level === 3);
            const l2Node = {
                id: l2.id, name: l2.name, slug: l2.slug, level: 2,
                children: l3s.map(c => ({ id: c.id, name: c.name, slug: c.slug, level: 3 })),
            };
            const group = l1Groups.get(l2.parentId);
            if (group) {
                group.score += score;
                group.l2Nodes.push(l2Node);
            } else {
                l1Groups.set(l2.parentId, { score, l2Nodes: [l2Node] });
            }
        }

        return [...l1Groups.entries()]
            .sort((a, b) => b[1].score - a[1].score)
            .map(([l1Id, { l2Nodes }]) => {
                const l1 = byId.get(l1Id)!;
                return {
                    id: l1.id, name: l1.name, slug: l1.slug, level: 1,
                    children: l2Nodes,
                };
            });
    }

    private buildPickerTree(
        childrenOf: Map<string, { id: string; name: string; slug: string; level: number; parentId: string | null }[]>,
        all: { id: string; name: string; slug: string; level: number; parentId: string | null }[],
        q?: string,
    ) {
        const l1s = all.filter(c => c.level === 1);

        const toL3Node = (c: typeof all[0]) => ({ id: c.id, name: c.name, slug: c.slug, level: 3 });
        const toL2Node = (l2: typeof all[0], l3s: typeof all) => ({
            id: l2.id, name: l2.name, slug: l2.slug, level: 2,
            children: l3s.map(toL3Node),
        });

        if (!q?.trim()) {
            // No filter — return full L1 → L2 → L3 tree.
            return l1s.map(l1 => ({
                id: l1.id, name: l1.name, slug: l1.slug, level: 1,
                children: (childrenOf.get(l1.id) ?? []).map(l2 =>
                    toL2Node(l2, childrenOf.get(l2.id) ?? []),
                ),
            }));
        }

        const lower = q.trim().toLowerCase();
        const result: object[] = [];

        for (const l1 of l1s) {
            const l2s = childrenOf.get(l1.id) ?? [];

            if (l1.name.toLowerCase().includes(lower)) {
                // L1 matches — include the entire branch.
                result.push({
                    id: l1.id, name: l1.name, slug: l1.slug, level: 1,
                    children: l2s.map(l2 => toL2Node(l2, childrenOf.get(l2.id) ?? [])),
                });
                continue;
            }

            // Check L2 / L3 for matches.
            const matchedL2s: object[] = [];
            for (const l2 of l2s) {
                const l3s = childrenOf.get(l2.id) ?? [];
                if (l2.name.toLowerCase().includes(lower)) {
                    // L2 matches — include all its L3 children.
                    matchedL2s.push(toL2Node(l2, l3s));
                } else {
                    const matchedL3s = l3s.filter(l3 => l3.name.toLowerCase().includes(lower));
                    if (matchedL3s.length) {
                        matchedL2s.push(toL2Node(l2, matchedL3s));
                    }
                }
            }

            if (matchedL2s.length) {
                result.push({ id: l1.id, name: l1.name, slug: l1.slug, level: 1, children: matchedL2s });
            }
        }

        return result;
    }

    /**
     * Get specifications for a Level 3 category
     * Returns the predefined specification names and suggested values for a category
     * @param categoryId - The Level 3 category ID
     * @returns Array of category specifications with predefined values
     */
    async getCategorySpecifications(categoryId: string): Promise<CategorySpecificationResponse[]> {
        // Validate category exists
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        if (category.level !== 3) {
            throw new BadRequestException('Specifications are only available for Level 3 categories');
        }

        // Fetch specifications with a single query
        const specifications = await this.prisma.categorySpecification.findMany({
            where: {
                categoryId,
                isActive: true,
            },
            orderBy: {
                sortOrder: 'asc',
            },
            select: {
                id: true,
                name: true,
                values: true,
                sortOrder: true,
            },
        });

        return specifications;
    }
}
