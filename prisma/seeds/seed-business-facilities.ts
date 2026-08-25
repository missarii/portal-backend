import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const FACILITIES: {
  code: string;
  name: string;
  iconKey: string;
  sortOrder: number;
}[] = [
  { code: 'FREE_WIFI', name: 'Free Wi-Fi', iconKey: 'free_wifi', sortOrder: 1 },
  {
    code: 'FREE_PARKING',
    name: 'Free Parking',
    iconKey: 'free_parking',
    sortOrder: 2,
  },
  {
    code: 'ONLINE_PAYMENT',
    name: 'Online Payment',
    iconKey: 'online_payment',
    sortOrder: 3,
  },
  {
    code: 'CARD_PAYMENT',
    name: 'Card Payment',
    iconKey: 'card_payment',
    sortOrder: 4,
  },
  {
    code: 'CASH_PAYMENT',
    name: 'Cash Payment',
    iconKey: 'cash_payment',
    sortOrder: 5,
  },
  {
    code: 'CHEQUE_PAYMENT',
    name: 'Cheque Payment',
    iconKey: 'cheque_payment',
    sortOrder: 6,
  },
  {
    code: 'HOME_DELIVERY',
    name: 'Home Delivery',
    iconKey: 'home_delivery',
    sortOrder: 7,
  },
  {
    code: 'WHEELCHAIR_ACCESSIBLE',
    name: 'Wheelchair Accessible',
    iconKey: 'wheelchair_accessible',
    sortOrder: 8,
  },
  {
    code: 'AIR_CONDITIONED',
    name: 'Air Conditioned',
    iconKey: 'air_conditioned',
    sortOrder: 9,
  },
  { code: 'TOILET', name: 'Toilet', iconKey: 'toilet', sortOrder: 10 },
  {
    code: 'HOUR_SERVICE_24',
    name: '24 Hour Service',
    iconKey: 'hour_service_24',
    sortOrder: 11,
  },
  {
    code: 'WAITING_AREA',
    name: 'Waiting Area',
    iconKey: 'waiting_area',
    sortOrder: 12,
  },
  {
    code: 'SEATING_AVAILABLE',
    name: 'Seating Available',
    iconKey: 'seating_available',
    sortOrder: 13,
  },
  {
    code: 'BABY_CHANGING',
    name: 'Baby Changing',
    iconKey: 'baby_changing',
    sortOrder: 14,
  },
  {
    code: 'FEEDING_ROOM',
    name: 'Feeding Room',
    iconKey: 'feeding_room',
    sortOrder: 15,
  },
  {
    code: 'PRAYER_ROOM',
    name: 'Prayer Room',
    iconKey: 'prayer_room',
    sortOrder: 16,
  },
  {
    code: 'OUTDOOR_SEATING',
    name: 'Outdoor Seating',
    iconKey: 'outdoor_seating',
    sortOrder: 17,
  },
  {
    code: 'VEGETARIAN_OPTIONS',
    name: 'Vegetarian Options',
    iconKey: 'vegetarian_options',
    sortOrder: 18,
  },
  {
    code: 'HALAL_OPTIONS',
    name: 'Halal Options',
    iconKey: 'halal_options',
    sortOrder: 19,
  },
  { code: 'TAKEAWAY', name: 'Takeaway', iconKey: 'takeaway', sortOrder: 20 },
  {
    code: 'PAID_PARKING',
    name: 'Paid Parking',
    iconKey: 'paid_parking',
    sortOrder: 21,
  },
  {
    code: 'VALET_PARKING',
    name: 'Valet Parking',
    iconKey: 'valet_parking',
    sortOrder: 22,
  },
  {
    code: 'MOTORCYCLE_PARKING',
    name: 'Motorcycle Parking',
    iconKey: 'motorcycle_parking',
    sortOrder: 23,
  },
  {
    code: 'TUK_TUK_PARKING',
    name: 'Tuk Tuk Parking',
    iconKey: 'tuk_tuk_parking',
    sortOrder: 24,
  },
  {
    code: 'VAN_BUS_PARKING',
    name: 'Van & Bus Parking',
    iconKey: 'van_bus_parking',
    sortOrder: 25,
  },
  {
    code: 'EV_CHARGING_STATION',
    name: 'EV Charging Station',
    iconKey: 'ev_charging_station',
    sortOrder: 26,
  },
  {
    code: 'MEETING_ROOM',
    name: 'Meeting Room Available',
    iconKey: 'meeting_room',
    sortOrder: 27,
  },
  {
    code: 'BUSINESS_CENTER',
    name: 'Business Center Available',
    iconKey: 'business_center',
    sortOrder: 28,
  },
  {
    code: 'CCTV_IN_PREMISES',
    name: 'CCTV In Premises',
    iconKey: 'cctv_in_premises',
    sortOrder: 29,
  },
  {
    code: 'APPOINTMENT_REQUIRED',
    name: 'Appointment Required',
    iconKey: 'appointment_required',
    sortOrder: 30,
  },
  {
    code: 'CURBSIDE_PICKUP',
    name: 'Curbside Pickup',
    iconKey: 'curbside_pickup',
    sortOrder: 31,
  },
  {
    code: 'FIRST_AID_KIT',
    name: 'First Aid Kit Available',
    iconKey: 'first_aid_kit',
    sortOrder: 32,
  },
  {
    code: 'PET_FRIENDLY',
    name: 'Pet Friendly',
    iconKey: 'pet_friendly',
    sortOrder: 33,
  },
  {
    code: 'CHILD_FRIENDLY',
    name: 'Child Friendly',
    iconKey: 'child_friendly',
    sortOrder: 34,
  },
  {
    code: 'RECYCLE_BINS',
    name: 'Recycle Bins Available',
    iconKey: 'recycle_bins',
    sortOrder: 35,
  },
  {
    code: 'SOLAR_POWERED',
    name: 'Solar Powered',
    iconKey: 'solar_powered',
    sortOrder: 36,
  },
  {
    code: 'PLASTIC_FREE_PACKED',
    name: 'Plastic Free Packed',
    iconKey: 'plastic_free_packed',
    sortOrder: 37,
  },
];

async function main(): Promise<void> {
  for (const facility of FACILITIES) {
    await prisma.businessFacility.upsert({
      where: { code: facility.code },
      create: {
        code: facility.code,
        name: facility.name,
        iconKey: facility.iconKey,
        sortOrder: facility.sortOrder,
        isActive: true,
      },
      update: {
        name: facility.name,
        iconKey: facility.iconKey,
        sortOrder: facility.sortOrder,
        isActive: true,
      },
    });
  }
  console.log(`Seeded ${FACILITIES.length} business facilities`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
