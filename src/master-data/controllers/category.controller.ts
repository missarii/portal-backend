import { Controller, Get, Param, Query, BadRequestException } from '@nestjs/common';
import { CategoryService } from '../services/category.service';

/**
 * Controller for Category API endpoints
 * Provides public endpoints for retrieving product categories
 */
@Controller('categories')
export class CategoryController {
    constructor(private readonly categoryService: CategoryService) { }

    /**
     * GET /categories
     * Get all Level 1 (top-level) categories
     */
    @Get()
    async getLevel1Categories() {
        const categories = await this.categoryService.getLevel1Categories();
        return {
            message: 'Level 1 categories retrieved successfully',
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/tree
     * Get the full category tree (all levels nested)
     */
    @Get('tree')
    async getCategoryTree() {
        const tree = await this.categoryService.getCategoryTree();
        return {
            message: 'Category tree retrieved successfully',
            tree,
        };
    }

    /**
     * GET /categories/all
     * Get all categories as a flat list, optionally filtered by ?q=
     * When q is provided, returns the full family of matching categories:
     * ancestors up to level 1 and descendants down to level 3.
     */
    @Get('all')
    async getAllCategories(@Query('q') q?: string) {
        const categories = await this.categoryService.getAllCategories(q);
        return {
            message: 'All categories retrieved successfully',
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/search?q=query
     * Search categories by name
     */
    @Get('search')
    async searchCategories(@Query('q') query: string) {
        if (!query || query.trim().length < 2) {
            return {
                message: 'Search query must be at least 2 characters',
                categories: [],
            };
        }
        const categories = await this.categoryService.searchCategories(query);
        return {
            message: 'Search results',
            query,
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/flat/level1
     * Get all Level 1 categories with minimal fields (id, slug, name, level)
     */
    @Get('flat/level1')
    async getLevel1CategoriesFlat() {
        const categories = await this.categoryService.getLevel1CategoriesFlat();
        return {
            message: 'Level 1 categories (flat) retrieved successfully',
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/flat/level2
     * Get all Level 2 categories with minimal fields (id, slug, name, level)
     */
    @Get('flat/level2')
    async getLevel2CategoriesFlat() {
        const categories = await this.categoryService.getLevel2CategoriesFlat();
        return {
            message: 'Level 2 categories (flat) retrieved successfully',
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/flat/level3
     * Get all Level 3 categories with minimal fields (id, slug, name, level)
     */
    @Get('flat/level3')
    async getLevel3CategoriesFlat() {
        const categories = await this.categoryService.getLevel3CategoriesFlat();
        return {
            message: 'Level 3 categories (flat) retrieved successfully',
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/flat/level2/:parentId
     * Get Level 2 categories under a specific Level 1 parent with minimal fields
     */
    @Get('flat/level2/:parentId')
    async getLevel2CategoriesByParentFlat(@Param('parentId') parentId: string) {
        const categories = await this.categoryService.getLevel2CategoriesByParentFlat(parentId);
        return {
            message: 'Level 2 categories (flat) for parent retrieved successfully',
            parentId,
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/flat/level3/:parentId
     * Get Level 3 categories under a specific Level 2 parent with minimal fields
     */
    @Get('flat/level3/:parentId')
    async getLevel3CategoriesByParentFlat(@Param('parentId') parentId: string) {
        const categories = await this.categoryService.getLevel3CategoriesByParentFlat(parentId);
        return {
            message: 'Level 3 categories (flat) for parent retrieved successfully',
            parentId,
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/level/:level
     * Get all categories at a specific level
     */
    @Get('level/:level')
    async getCategoriesByLevel(@Param('level') level: string) {
        const levelNum = parseInt(level, 10);
        if (isNaN(levelNum) || levelNum < 1 || levelNum > 10) {
            return {
                message: 'Invalid level. Must be between 1 and 10.',
                categories: [],
            };
        }
        const categories = await this.categoryService.getCategoriesByLevel(levelNum);
        return {
            message: `Level ${levelNum} categories retrieved successfully`,
            level: levelNum,
            count: categories.length,
            categories,
        };
    }

    /**
     * GET /categories/slug/:slug
     * Get a category by its slug
     */
    @Get('slug/:slug')
    async getCategoryBySlug(@Param('slug') slug: string) {
        const category = await this.categoryService.getCategoryBySlugWithChildren(slug);
        return {
            message: 'Category retrieved successfully',
            category,
        };
    }

    /**
     * GET /categories/slug/:slug/children
     * Get subcategories of a category by its slug
     */
    @Get('slug/:slug/children')
    async getSubcategoriesBySlug(@Param('slug') slug: string) {
        const children = await this.categoryService.getSubcategoriesBySlug(slug);
        return {
            message: 'Subcategories retrieved successfully',
            parentSlug: slug,
            count: children.length,
            children,
        };
    }

    /**
     * GET /categories/slug/:slug/breadcrumb
     * Get breadcrumb path for a category by slug
     */
    @Get('slug/:slug/breadcrumb')
    async getCategoryBreadcrumbBySlug(@Param('slug') slug: string) {
        const breadcrumb = await this.categoryService.getCategoryBreadcrumbBySlug(slug);
        return {
            message: 'Breadcrumb retrieved successfully',
            slug,
            breadcrumb,
        };
    }

    /**
     * GET /categories/product-picker?title=...&q=...
     *
     * Two independent sections in one response:
     *   suggestions — L2-rooted nodes (with L1 parent + L3 children) scored by
     *                 how many title keywords match L2/L3 names. Empty when no title.
     *   tree        — Full L1 → L2 → L3 tree. When ?q= is provided, only branches
     *                 that contain a name matching q are included.
     */
    @Get('product-picker')
    async getProductPicker(
        @Query('title') title?: string,
        @Query('q') q?: string,
    ) {
        const result = await this.categoryService.getProductPicker(title, q);
        return {
            message: 'Product picker categories retrieved successfully',
            ...result,
        };
    }

    /**
     * GET /categories/:id
     * Get a category by its ID
     */
    @Get(':id')
    async getCategoryById(@Param('id') id: string) {
        const category = await this.categoryService.getCategoryWithChildren(id);
        return {
            message: 'Category retrieved successfully',
            category,
        };
    }

    /**
     * GET /categories/:id/children
     * Get subcategories of a specific category
     */
    @Get(':id/children')
    async getSubcategories(@Param('id') parentId: string) {
        const children = await this.categoryService.getSubcategories(parentId);
        return {
            message: 'Subcategories retrieved successfully',
            parentId,
            count: children.length,
            children,
        };
    }

    /**
     * GET /categories/:id/breadcrumb
     * Get breadcrumb path for a category
     */
    @Get(':id/breadcrumb')
    async getCategoryBreadcrumb(@Param('id') id: string) {
        const breadcrumb = await this.categoryService.getCategoryBreadcrumb(id);
        return {
            message: 'Breadcrumb retrieved successfully',
            id,
            breadcrumb,
        };
    }

    /**
     * GET /categories/:id/specifications
     * Get specifications template for a Level 3 category
     * Returns the predefined specification names and suggested values
     */
    @Get(':id/specifications')
    async getCategorySpecifications(@Param('id') id: string) {
        const specifications = await this.categoryService.getCategorySpecifications(id);
        return {
            message: 'Category specifications retrieved successfully',
            categoryId: id,
            count: specifications.length,
            specifications,
        };
    }
}
