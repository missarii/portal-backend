import { PrismaClient, AdminRole } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

/**
 * Generates a secure salt
 */
function generateSalt(): string {
    return crypto.randomBytes(16).toString('hex');
}

/**
 * Hashes a password with salt using SHA256
 */
function hashPassword(password: string, salt: string): string {
    return crypto.createHash('sha256').update(password + salt).digest('hex');
}

/**
 * Generates unique Admin ID
 * Format: AD-LK-XXXXXXXX (8 alphanumeric characters)
 */
function generateAdminId(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `AD-LK-${result}`;
}

// Default admin users to seed
const adminUsers = [
    {
        email: 'superadmin@portal.lk',
        mobile: '771000001',
        fullName: 'Super Administrator',
        password: 'Portal@Super#2026',
        role: AdminRole.SUPER_ADMIN,
        permissions: ['*'], // All permissions
    },
    {
        email: 'admin@portal.lk',
        mobile: '771000002',
        fullName: 'System Administrator',
        password: 'Portal@Admin#2026',
        role: AdminRole.ADMIN,
        permissions: [
            'seller:read',
            'seller:approve',
            'seller:reject',
            'seller:edit',
            'reports:read',
        ],
    },
    {
        email: 'moderator@portal.lk',
        mobile: '771000003',
        fullName: 'Seller Moderator',
        password: 'Portal@Mod#2026',
        role: AdminRole.MODERATOR,
        permissions: [
            'seller:read',
            'seller:approve',
            'seller:reject',
            'seller:edit',
        ],
    },
    {
        email: 'admin2@portal.lk',
        mobile: '771000004',
        fullName: 'Assistant Administrator',
        password: 'Portal@Admin2#2026',
        role: AdminRole.ADMIN,
        permissions: [
            'seller:read',
            'seller:approve',
            'seller:reject',
            'seller:edit',
            'reports:read',
        ],
    },
    {
        email: 'admin3@portal.lk',
        mobile: '771000005',
        fullName: 'Support Administrator',
        password: 'Portal@Admin3#2026',
        role: AdminRole.ADMIN,
        permissions: [
            'seller:read',
            'seller:edit',
            'support:respond',
        ],
    },
];

async function seedAdminUsers() {
    console.log('🔐 Seeding/Updating Admin Users...\n');

    for (const adminData of adminUsers) {
        // Check if admin already exists
        const existingAdmin = await prisma.adminUser.findUnique({
            where: { email: adminData.email },
        });

        // Generate salt and hash password
        const salt = generateSalt();
        const passwordHash = hashPassword(adminData.password, salt);

        if (existingAdmin) {
            // If admin exists, update their password and other details
            const admin = await prisma.adminUser.update({
                where: { email: adminData.email },
                data: {
                    passwordHash,
                    salt,
                    mobile: adminData.mobile,
                    fullName: adminData.fullName,
                    role: adminData.role,
                    permissions: adminData.permissions,
                },
            });
            console.log(`🔄 Updated admin: ${admin.fullName}`);
            console.log(`   Email: ${admin.email}`);
            console.log(`   New Password: ${adminData.password}`);
            console.log('');
        } else {
            // If admin does not exist, create a new one
            const adminId = generateAdminId();
            const admin = await prisma.adminUser.create({
                data: {
                    adminId,
                    email: adminData.email,
                    mobile: adminData.mobile,
                    fullName: adminData.fullName,
                    passwordHash,
                    salt,
                    role: adminData.role,
                    permissions: adminData.permissions,
                    isActive: true,
                },
            });

            console.log(`✅ Created admin: ${admin.fullName}`);
            console.log(`   Email: ${admin.email}`);
            console.log(`   Admin ID: ${admin.adminId}`);
            console.log(`   Role: ${admin.role}`);
            console.log(`   Password: ${adminData.password}`);
            console.log('');
        }
    }

    console.log('✅ Admin seeding/updating completed!\n');
    console.log('========================================');
    console.log('📋 Admin Credentials Summary:');
    console.log('========================================');
    for (const admin of adminUsers) {
        console.log(`\n${admin.role}:`);
        console.log(`  Email: ${admin.email}`);
        console.log(`  Password: ${admin.password}`);
    }
    console.log('========================================\n');
}

async function main() {
    try {
        await seedAdminUsers();
    } catch (error) {
        console.error('❌ Error seeding admin users:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main();