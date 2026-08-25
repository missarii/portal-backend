import { BusinessCategoryKind, PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

type L3Name = string;

type L2Node = {
  name: string;
  showOnHome?: boolean;
  children: L3Name[];
};

type L1Node = {
  name: string;
  iconKey?: string;
  children: L2Node[];
};

type TaxonomyFile = {
  version: string;
  categories: L1Node[];
};

function slugify(name: string, parentSlug?: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
  return parentSlug ? `${parentSlug}-${slug}` : slug;
}

function loadTaxonomy(): TaxonomyFile {
  const filePath = path.join(
    __dirname,
    'data',
    'portal-business-categories.json',
  );
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as TaxonomyFile;
}

async function wipeCategories(): Promise<void> {
  await prisma.business.updateMany({
    where: { mainCategoryId: { not: null } },
    data: { mainCategoryId: null },
  });
  await prisma.businessSubCategoryLink.deleteMany({});
  await prisma.businessCategory.deleteMany({
    where: { kind: BusinessCategoryKind.L3 },
  });
  await prisma.businessCategory.deleteMany({
    where: { kind: BusinessCategoryKind.L2 },
  });
  await prisma.businessCategory.deleteMany({
    where: { kind: BusinessCategoryKind.L1 },
  });
}

async function createManyChunked(
  data: {
    name: string;
    slug: string;
    kind: BusinessCategoryKind;
    parentId: string | null;
    sortOrder: number;
    showOnHome: boolean;
    iconKey?: string;
    isActive: boolean;
  }[],
  chunkSize = 500,
): Promise<void> {
  for (let i = 0; i < data.length; i += chunkSize) {
    await prisma.businessCategory.createMany({
      data: data.slice(i, i + chunkSize),
    });
  }
}

async function main() {
  const taxonomy = loadTaxonomy();
  console.log(
    `Seeding Portal Business categories (taxonomy v${taxonomy.version})...`,
  );

  await wipeCategories();
  console.log('Cleared existing business category links and rows.');

  const l1Rows = taxonomy.categories.map((l1, i) => {
    const slug = slugify(l1.name);
    return {
      name: l1.name,
      slug,
      kind: BusinessCategoryKind.L1,
      parentId: null as string | null,
      sortOrder: i + 1,
      showOnHome: false,
      iconKey: l1.iconKey ?? `l1_${slug.replace(/-/g, '_')}`,
      isActive: true,
    };
  });
  await createManyChunked(l1Rows);
  const l1BySlug = new Map(
    (
      await prisma.businessCategory.findMany({
        where: { kind: BusinessCategoryKind.L1 },
        select: { id: true, slug: true },
      })
    ).map((r) => [r.slug, r.id]),
  );

  const l2Rows: {
    name: string;
    slug: string;
    kind: BusinessCategoryKind;
    parentId: string;
    sortOrder: number;
    showOnHome: boolean;
    isActive: boolean;
  }[] = [];

  for (const l1 of taxonomy.categories) {
    const l1Slug = slugify(l1.name);
    const l1Id = l1BySlug.get(l1Slug);
    if (!l1Id) throw new Error(`L1 missing after insert: ${l1.name}`);
    for (let j = 0; j < l1.children.length; j++) {
      const l2 = l1.children[j];
      l2Rows.push({
        name: l2.name,
        slug: slugify(l2.name, l1Slug),
        kind: BusinessCategoryKind.L2,
        parentId: l1Id,
        sortOrder: j + 1,
        showOnHome: l2.showOnHome ?? false,
        isActive: true,
      });
    }
  }
  await createManyChunked(l2Rows);
  const l2BySlug = new Map(
    (
      await prisma.businessCategory.findMany({
        where: { kind: BusinessCategoryKind.L2 },
        select: { id: true, slug: true },
      })
    ).map((r) => [r.slug, r.id]),
  );

  const l3Rows: {
    name: string;
    slug: string;
    kind: BusinessCategoryKind;
    parentId: string;
    sortOrder: number;
    showOnHome: boolean;
    isActive: boolean;
  }[] = [];

  for (const l1 of taxonomy.categories) {
    const l1Slug = slugify(l1.name);
    for (const l2 of l1.children) {
      const l2Slug = slugify(l2.name, l1Slug);
      const l2Id = l2BySlug.get(l2Slug);
      if (!l2Id) throw new Error(`L2 missing after insert: ${l2.name}`);
      for (let k = 0; k < l2.children.length; k++) {
        const l3Name = l2.children[k];
        l3Rows.push({
          name: l3Name,
          slug: slugify(l3Name, l2Slug),
          kind: BusinessCategoryKind.L3,
          parentId: l2Id,
          sortOrder: k + 1,
          showOnHome: false,
          isActive: true,
        });
      }
    }
  }
  await createManyChunked(l3Rows);

  console.log(
    `Done: ${l1Rows.length} L1, ${l2Rows.length} L2, ${l3Rows.length} L3`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
