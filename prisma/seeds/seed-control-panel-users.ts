import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

function generateSalt(): string {
    return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password: string, salt: string): string {
    return crypto.createHash('sha256').update(password + salt).digest('hex');
}

function generateUserId(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `CP-LK-${result}`;
}

// All control panel users have equal access (no role-based authorization).
const users = [
    {
        email: 'owner@portal.lk',
        fullName: 'Platform Owner',
        password: 'Owner@Portal26',
    },
    {
        email: 'finance@portal.lk',
        fullName: 'Finance Team',
        password: 'Finance@Portal26',
    },
];

async function main() {
    console.log('Seeding control panel users...\n');

    for (const user of users) {
        const existing = await prisma.controlPanelUser.findUnique({
            where: { email: user.email },
        });

        if (existing) {
            console.log(`  ↷ Skipped (exists): ${user.email}`);
            continue;
        }

        const salt = generateSalt();
        const passwordHash = hashPassword(user.password, salt);

        await prisma.controlPanelUser.create({
            data: {
                userId: generateUserId(),
                email: user.email,
                fullName: user.fullName,
                passwordHash,
                salt,
                isActive: true,
            },
        });

        console.log(`  ✓ Created: ${user.email} / ${user.password}`);
    }

    console.log('\nDone.');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
