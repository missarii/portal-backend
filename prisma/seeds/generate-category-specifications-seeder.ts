/**
 * GENERATOR SCRIPT
 * This script reads all markdown files and generates a hardcoded seeder file.
 *
 * Usage: npx ts-node prisma/seeds/generate-category-specifications-seeder.ts
 *
 * After running, you can delete the markdown files and use the generated
 * seed-category-specifications.ts file directly.
 */

import * as fs from 'fs';
import * as path from 'path';

interface ParsedSpecification {
    name: string;
    values: string[];
}

interface CategorySpecData {
    slug: string;
    categoryName: string;
    specifications: ParsedSpecification[];
}

/**
 * Specifications to exclude from seeding
 * These are handled separately (e.g., Brand has its own table)
 */
const EXCLUDED_SPECIFICATIONS = ['brand', 'country of origin'];

/**
 * Check if a specification should be excluded
 */
function shouldExclude(specName: string): boolean {
    return EXCLUDED_SPECIFICATIONS.includes(specName.toLowerCase());
}

/**
 * Parse a markdown file to extract specifications (EXCLUDES Brand, Country of Origin)
 */
function parseSpecificationMarkdown(content: string): ParsedSpecification[] {
    const specs: ParsedSpecification[] = [];
    const lines = content.split('\n');

    let currentSpec: ParsedSpecification | null = null;

    for (const line of lines) {
        // Skip empty lines and header (starts with #)
        if (!line.trim() || line.startsWith('#')) continue;

        // Specification name: starts with "- " at root level (no leading spaces)
        if (line.match(/^- /)) {
            // Save previous spec if exists
            if (currentSpec) {
                // EXCLUDE specified specifications
                if (!shouldExclude(currentSpec.name)) {
                    specs.push(currentSpec);
                }
            }
            currentSpec = {
                name: line.replace(/^- /, '').trim(),
                values: [],
            };
        }
        // Specification value: indented with "    - " (4 spaces + dash)
        else if (line.match(/^    - /) && currentSpec) {
            currentSpec.values.push(line.replace(/^    - /, '').trim());
        }
    }

    // Don't forget the last spec (if not excluded)
    if (currentSpec && !shouldExclude(currentSpec.name)) {
        specs.push(currentSpec);
    }

    return specs;
}

/**
 * Generate slug from category path
 */
function generateSlugFromPath(categoryPath: string): string {
    return categoryPath
        .split('>')
        .map((s) =>
            s
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-'),
        )
        .join('-');
}

/**
 * Recursively find all markdown files in a directory
 */
function findMarkdownFiles(dir: string): string[] {
    const files: string[] = [];

    if (!fs.existsSync(dir)) {
        return files;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...findMarkdownFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
            files.push(fullPath);
        }
    }

    return files;
}

/**
 * Escape string for TypeScript
 */
function escapeString(str: string): string {
    return str
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n');
}

/**
 * Find all category folders (folders starting with a number like "1. ", "2. ", etc.)
 */
function findCategoryFolders(baseDir: string): string[] {
    const folders: string[] = [];

    if (!fs.existsSync(baseDir)) {
        return folders;
    }

    const entries = fs.readdirSync(baseDir, { withFileTypes: true });

    for (const entry of entries) {
        // Match folders like "1. Electronic Devices", "2. Electronic Accessories", etc.
        if (entry.isDirectory() && /^\d+\.\s/.test(entry.name)) {
            folders.push(path.join(baseDir, entry.name));
        }
    }

    // Sort by folder number
    folders.sort((a, b) => {
        const numA = parseInt(path.basename(a).match(/^(\d+)/)?.[1] || '0');
        const numB = parseInt(path.basename(b).match(/^(\d+)/)?.[1] || '0');
        return numA - numB;
    });

    return folders;
}

/**
 * Main generator function
 */
async function generateSeeder() {
    console.log('🔧 Generating category specifications seeder...\n');

    // Base directory for specification files
    const baseDir = path.join(__dirname, '../..');

    // Find all category folders (1. Electronic Devices, 2. Electronic Accessories, etc.)
    const categoryFolders = findCategoryFolders(baseDir);

    if (categoryFolders.length === 0) {
        console.log('⚠️  No category folders found. Looking for folders like "1. Category Name"');
        return;
    }

    console.log(`Found ${categoryFolders.length} category folder(s):`);
    categoryFolders.forEach((folder) => console.log(`  📂 ${path.basename(folder)}`));
    console.log('');

    // Collect all markdown files from all category folders
    const markdownFiles: string[] = [];
    for (const folder of categoryFolders) {
        markdownFiles.push(...findMarkdownFiles(folder));
    }

    console.log(`Found ${markdownFiles.length} specification files\n`);

    const allCategorySpecs: CategorySpecData[] = [];

    for (const filePath of markdownFiles) {
        const content = fs.readFileSync(filePath, 'utf-8');

        // Extract category path from header
        const headerMatch = content.match(/^# (.+)$/m);

        if (!headerMatch) {
            console.log(`  ⚠️  Skipping ${path.basename(filePath)}: No header found`);
            continue;
        }

        const categoryPath = headerMatch[1].trim();
        const slug = generateSlugFromPath(categoryPath);
        const categoryName = categoryPath.split('>').pop()?.trim() || '';

        // Parse specifications (Brand is excluded in parseSpecificationMarkdown)
        const specs = parseSpecificationMarkdown(content);

        if (specs.length === 0) {
            console.log(`  ⚠️  No specifications found in: ${path.basename(filePath)}`);
            continue;
        }

        console.log(`✓ ${categoryName}: ${specs.length} specifications`);

        allCategorySpecs.push({
            slug,
            categoryName,
            specifications: specs,
        });
    }

    // Generate the seeder file content
    const seederContent = generateSeederFileContent(allCategorySpecs);

    // Write the generated seeder file
    const outputPath = path.join(__dirname, 'seed-category-specifications.ts');
    fs.writeFileSync(outputPath, seederContent, 'utf-8');

    console.log(`\n✅ Generated seeder file: ${outputPath}`);
    console.log(`   Total categories: ${allCategorySpecs.length}`);
    console.log(`   Total specifications: ${allCategorySpecs.reduce((sum, c) => sum + c.specifications.length, 0)}`);
    console.log('\n📌 You can now delete the markdown files and run:');
    console.log('   npx ts-node prisma/seeds/seed-category-specifications.ts');
}

/**
 * Generate the seeder file content
 */
function generateSeederFileContent(categories: CategorySpecData[]): string {
    let dataContent = '';

    for (const category of categories) {
        dataContent += `    // ${category.categoryName}\n`;
        dataContent += `    '${escapeString(category.slug)}': [\n`;

        for (const spec of category.specifications) {
            const valuesStr = spec.values.map((v) => `'${escapeString(v)}'`).join(', ');
            dataContent += `        { name: '${escapeString(spec.name)}', values: [${valuesStr}] },\n`;
        }

        dataContent += `    ],\n`;
    }

    return `/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY
 * Generated by: npx ts-node prisma/seeds/generate-category-specifications-seeder.ts
 *
 * This seeder contains hardcoded category specifications data.
 * EXCLUDED: Brand, Country of Origin (handled separately)
 *
 * Usage: npx ts-node prisma/seeds/seed-category-specifications.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Category specifications data
 * EXCLUDED: Brand, Country of Origin
 * Key: category slug
 * Value: array of specifications with name and suggested values
 */
const categorySpecificationsData: Record<string, Array<{ name: string; values: string[] }>> = {
${dataContent}};

/**
 * Main seeder function
 */
async function seedCategorySpecifications() {
    console.log('🌱 Starting category specifications seed...\\n');

    let totalSpecs = 0;
    let processedCategories = 0;
    let skippedCategories = 0;

    for (const [slug, specifications] of Object.entries(categorySpecificationsData)) {
        // Find category by slug
        const category = await prisma.category.findUnique({
            where: { slug },
        });

        if (!category) {
            console.log(\`  ⚠️  Category not found for slug: \${slug}\`);
            skippedCategories++;
            continue;
        }

        if (category.level !== 3) {
            console.log(\`  ⚠️  Skipping \${slug}: Not a Level 3 category\`);
            skippedCategories++;
            continue;
        }

        console.log(\`📁 \${category.name}\`);

        // Upsert specifications
        for (let i = 0; i < specifications.length; i++) {
            const spec = specifications[i];

            await prisma.categorySpecification.upsert({
                where: {
                    categoryId_name: {
                        categoryId: category.id,
                        name: spec.name,
                    },
                },
                update: {
                    values: spec.values,
                    sortOrder: i,
                    isActive: true,
                },
                create: {
                    categoryId: category.id,
                    name: spec.name,
                    values: spec.values,
                    sortOrder: i,
                    isActive: true,
                },
            });
        }

        console.log(\`   ✓ Seeded \${specifications.length} specifications\`);
        totalSpecs += specifications.length;
        processedCategories++;
    }

    // Summary
    console.log('\\n✅ Category specifications seed completed!');
    console.log(\`   Processed categories: \${processedCategories}\`);
    console.log(\`   Skipped categories: \${skippedCategories}\`);
    console.log(\`   Total specifications: \${totalSpecs}\`);

    // Show database stats
    const dbStats = await prisma.categorySpecification.groupBy({
        by: ['categoryId'],
        _count: true,
    });
    console.log(\`   Categories with specs in DB: \${dbStats.length}\`);
}

// Run the seeder
seedCategorySpecifications()
    .catch((e) => {
        console.error('❌ Error seeding category specifications:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
`;
}

// Run the generator
generateSeeder().catch((e) => {
    console.error('❌ Error generating seeder:', e);
    process.exit(1);
});