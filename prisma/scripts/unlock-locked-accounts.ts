/**
 * One-time script: unlock all currently locked seller and admin accounts.
 * Run this after deploying the removal of the account-locking feature
 * to clear any lockedUntil / failedLoginAttempts values still in the DB.
 *
 * Run:
 *   npx ts-node --project tsconfig.json prisma/scripts/unlock-locked-accounts.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    // Columns may already be dropped if prisma db push was run first — that's fine.
    const tryUnlock = async (table: string) => {
        try {
            const result = await prisma.$executeRawUnsafe(`
                UPDATE ${table}
                SET "failedLoginAttempts" = 0,
                    "lockedUntil" = NULL
                WHERE "lockedUntil" IS NOT NULL
                   OR "failedLoginAttempts" > 0
            `);
            return result;
        } catch {
            console.log(`Columns already removed from ${table} — nothing to unlock.`);
            return 0;
        }
    };

    const [sellers, admins] = await Promise.all([
        tryUnlock('seller_accounts'),
        tryUnlock('admin_users'),
    ]);

    console.log(`Unlocked ${sellers} seller account(s)`);
    console.log(`Unlocked ${admins} admin account(s)`);
}

main()
    .catch(e => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
