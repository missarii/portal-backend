import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Script to activate all deactivated admin accounts
 * This should be run before removing the automatic deactivation feature
 */
async function activateDeactivatedAdmins() {
    try {
        console.log('🔍 Finding deactivated admin accounts...');
        
        // Find all deactivated admins
        const deactivatedAdmins = await prisma.adminUser.findMany({
            where: {
                isActive: false
            },
            select: {
                id: true,
                adminId: true,
                email: true,
                fullName: true,
            }
        });

        if (deactivatedAdmins.length === 0) {
            console.log('✅ No deactivated admin accounts found.');
            return;
        }

        console.log(`📋 Found ${deactivatedAdmins.length} deactivated admin account(s):`);
        deactivatedAdmins.forEach((admin, index) => {
            console.log(`   ${index + 1}. ${admin.fullName} (${admin.email}) - ID: ${admin.adminId}`);
        });

        console.log('\n🔄 Activating all deactivated admin accounts...');

        // Activate all deactivated admins
        const result = await prisma.adminUser.updateMany({
            where: {
                isActive: false
            },
            data: {
                isActive: true,
            }
        });

        console.log(`✅ Successfully activated ${result.count} admin account(s).`);
        
        // Verify the activation
        const stillDeactivated = await prisma.adminUser.count({
            where: {
                isActive: false
            }
        });

        if (stillDeactivated === 0) {
            console.log('✅ Verification: All admin accounts are now active.');
        } else {
            console.log(`⚠️  Warning: ${stillDeactivated} admin account(s) are still deactivated.`);
        }

    } catch (error) {
        console.error('❌ Error activating admin accounts:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Run the script
if (require.main === module) {
    activateDeactivatedAdmins()
        .then(() => {
            console.log('\n🎉 Script completed successfully!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Script failed:', error);
            process.exit(1);
        });
}

export { activateDeactivatedAdmins };