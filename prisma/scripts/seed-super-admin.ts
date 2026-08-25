/**
 * One-time script: wipe all admin users and create a single SUPER_ADMIN.
 * Handles FK-constrained records (SellerReview, AccountUpdateReview) by
 * deleting them first inside a transaction.
 *
 * WARNING: This permanently deletes all existing admin users and their
 * linked review records. Do not run unless you intend a full admin reset.
 *
 * Run:
 *   npx ts-node --project tsconfig.json prisma/scripts/seed-super-admin.ts
 *
 * Delete this file after use — it contains a hardcoded password.
 */

import { PrismaClient, AdminRole } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

function generateSalt(): string {
    return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password: string, salt: string): string {
    return crypto.createHash('sha256').update(password + salt).digest('hex');
}

function generateAdminId(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `AD-LK-${result}`;
}

const NEW_SUPER_ADMIN = {
    email: 'fouzan@portal.lk',
    password: '~?3)OK"k3<#0mr$',
    fullName: 'Mohamed Fouzan',
    mobile: '767475903',
    role: AdminRole.SUPER_ADMIN,
    permissions: ['*'],
};

async function main() {
    console.log('========================================');
    console.log('  ADMIN RESET — SUPER ADMIN SEED SCRIPT');
    console.log('========================================\n');

    // Count what will be wiped
    const [existingAdmins, sellerReviews, accountUpdateReviews] = await Promise.all([
        prisma.adminUser.count(),
        prisma.sellerReview.count(),
        prisma.accountUpdateReview.count(),
    ]);

    console.log('Records that will be DELETED:');
    console.log(`  admin_users           : ${existingAdmins}`);
    console.log(`  seller_reviews        : ${sellerReviews}`);
    console.log(`  account_update_reviews: ${accountUpdateReviews}`);
    console.log('');

    // Execute reset in a single transaction
    const newAdmin = await prisma.$transaction(async (tx) => {
        // 1. Delete FK-referencing records first
        if (accountUpdateReviews > 0) {
            await tx.accountUpdateReview.deleteMany({});
            console.log(`Deleted ${accountUpdateReviews} account update review(s).`);
        }
        if (sellerReviews > 0) {
            await tx.sellerReview.deleteMany({});
            console.log(`Deleted ${sellerReviews} seller review(s).`);
        }

        // 2. Delete all existing admin users
        const deleted = await tx.adminUser.deleteMany({});
        console.log(`Deleted ${deleted.count} admin user(s).\n`);

        // 3. Create the new SUPER_ADMIN
        const salt = generateSalt();
        const passwordHash = hashPassword(NEW_SUPER_ADMIN.password, salt);
        const adminId = generateAdminId();

        return tx.adminUser.create({
            data: {
                adminId,
                email: NEW_SUPER_ADMIN.email,
                fullName: NEW_SUPER_ADMIN.fullName,
                mobile: NEW_SUPER_ADMIN.mobile,
                passwordHash,
                salt,
                role: NEW_SUPER_ADMIN.role,
                permissions: NEW_SUPER_ADMIN.permissions,
                isActive: true,
            },
        });
    });

    console.log('SUPER_ADMIN created successfully:');
    console.log(`  Admin ID : ${newAdmin.adminId}`);
    console.log(`  Email    : ${newAdmin.email}`);
    console.log(`  Full Name: ${newAdmin.fullName}`);
    console.log(`  Mobile   : ${newAdmin.mobile}`);
    console.log(`  Role     : ${newAdmin.role}`);
    console.log(`  Active   : ${newAdmin.isActive}`);
    console.log('\n========================================');
    console.log('  Done. Delete this script after use.');
    console.log('========================================\n');
}

main()
    .catch(e => { console.error('Error:', e); process.exit(1); })
    .finally(() => prisma.$disconnect());
