import { BusinessOfferingKind, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const OFFERINGS: {
  code: string;
  name: string;
  iconKey: string;
  kind: BusinessOfferingKind;
  sortOrder: number;
}[] = [
  {
    code: 'BEST_SERVICES',
    name: 'Best Services',
    iconKey: 'best_services',
    kind: BusinessOfferingKind.SERVICE,
    sortOrder: 1,
  },
  {
    code: 'HOME_SERVICE',
    name: 'Home Service',
    iconKey: 'home_service',
    kind: BusinessOfferingKind.SERVICE,
    sortOrder: 2,
  },
  {
    code: 'ONLINE_BOOKING',
    name: 'Online Booking',
    iconKey: 'online_booking',
    kind: BusinessOfferingKind.SERVICE,
    sortOrder: 3,
  },
  {
    code: 'CONSULTATION',
    name: 'Consultation',
    iconKey: 'consultation',
    kind: BusinessOfferingKind.SERVICE,
    sortOrder: 4,
  },
  {
    code: 'SAME_DAY_SERVICE',
    name: 'Same Day Service',
    iconKey: 'same_day_service',
    kind: BusinessOfferingKind.SERVICE,
    sortOrder: 5,
  },
  {
    code: 'VEGETARIAN_MENU',
    name: 'Vegetarian Menu',
    iconKey: 'vegetarian_menu',
    kind: BusinessOfferingKind.FOOD,
    sortOrder: 1,
  },
  {
    code: 'HALAL_MENU',
    name: 'Halal Menu',
    iconKey: 'halal_menu',
    kind: BusinessOfferingKind.FOOD,
    sortOrder: 2,
  },
  {
    code: 'TAKEAWAY_FOOD',
    name: 'Takeaway',
    iconKey: 'takeaway_food',
    kind: BusinessOfferingKind.FOOD,
    sortOrder: 3,
  },
  {
    code: 'DINE_IN',
    name: 'Dine In',
    iconKey: 'dine_in',
    kind: BusinessOfferingKind.FOOD,
    sortOrder: 4,
  },
  {
    code: 'ONLINE_ORDERING',
    name: 'Online Ordering',
    iconKey: 'online_ordering',
    kind: BusinessOfferingKind.FOOD,
    sortOrder: 5,
  },
];

async function main(): Promise<void> {
  for (const offering of OFFERINGS) {
    await prisma.businessOffering.upsert({
      where: { code: offering.code },
      create: {
        code: offering.code,
        name: offering.name,
        iconKey: offering.iconKey,
        kind: offering.kind,
        sortOrder: offering.sortOrder,
        isActive: true,
      },
      update: {
        name: offering.name,
        iconKey: offering.iconKey,
        kind: offering.kind,
        sortOrder: offering.sortOrder,
        isActive: true,
      },
    });
  }
  console.log(`Seeded ${OFFERINGS.length} business offerings`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
