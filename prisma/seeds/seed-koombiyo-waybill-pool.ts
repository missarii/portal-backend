/**
 * seed-koombiyo-waybill-pool.ts
 *
 * Fetches pre-allocated waybill barcodes from Koombiyo and seeds the pool.
 * Run once on initial deploy, then the daily 6am cron handles refills automatically.
 *
 *   npx ts-node prisma/seeds/seed-koombiyo-waybill-pool.ts
 */

import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import * as qs from 'qs';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const API_KEY = process.env.KOOMBIYO_API_KEY ?? '';
const BASE_URL = process.env.KOOMBIYO_API_BASE_URL ?? 'https://application.koombiyodelivery.lk/api';
const LIMIT = Number(process.env.KOOMBIYO_WAYBILL_POOL_REFILL_LIMIT ?? '50');

async function main() {
    if (!API_KEY) {
        console.error('❌  KOOMBIYO_API_KEY is not set in .env');
        process.exit(1);
    }

    console.log(`Fetching ${LIMIT} waybills from Koombiyo...`);

    const payload = qs.stringify({ apikey: API_KEY, limit: LIMIT });
    const res = await axios.post(`${BASE_URL}/Waybils/users`, payload, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
    });

    const data = res.data;
    let rawWaybills: any[] = Array.isArray(data) ? data : (data?.waybills ?? data?.data ?? []);

    if (!rawWaybills.length) {
        console.warn('⚠️  Koombiyo returned no waybills. Check your API key or account.');
        return;
    }

    // Parse waybills from different possible response formats
    const waybills: string[] = rawWaybills.map((w: any) => {
        if (typeof w === 'string') return w.trim();
        if (typeof w === 'object') {
            // Try various field names Koombiyo might use
            const value = w.waybill_id || w.waybillId || w.barcode || w.id || w.number || String(w).trim();
            return String(value).trim();
        }
        return String(w).trim();
    }).filter((w: string) => w && w.length > 0);

    if (!waybills.length) {
        console.warn('⚠️  Failed to parse waybills from Koombiyo response.');
        console.warn('   Raw data:', JSON.stringify(rawWaybills.slice(0, 2)));
        return;
    }

    console.log(`Received ${waybills.length} barcodes. Inserting into pool...`);

    let added = 0;
    let skipped = 0;

    for (const number of waybills) {
        if (!number) continue;

        const exists = await prisma.koombiyoWaybill.findUnique({ where: { waybillNumber: number } });
        if (exists) {
            skipped++;
        } else {
            await prisma.koombiyoWaybill.create({ data: { waybillNumber: number } });
            added++;
        }
    }

    const total = await prisma.koombiyoWaybill.count({ where: { isUsed: false } });

    console.log(`\n✅  Waybill pool seeded`);
    console.log(`   Added:    ${added}`);
    console.log(`   Skipped:  ${skipped} (already in pool)`);
    console.log(`   Available in pool: ${total}`);
}

main()
    .catch((err) => {
        console.error('❌  Seed failed:', err.message);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
