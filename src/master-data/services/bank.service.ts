import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Bank, Branch } from '@prisma/client';

@Injectable()
export class BankService {
    constructor(private readonly prisma: PrismaService) { }

    // ============================================
    // BANK METHODS
    // ============================================

    /**
     * Get all active banks
     * @returns List of all active banks ordered by name
     */
    async getAllBanks(): Promise<Bank[]> {
        return this.prisma.bank.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get all banks with minimal fields (for dropdowns)
     * @returns List of banks with id, bankCode, and name only
     */
    async getAllBanksFlat(): Promise<{ id: string; bankCode: string; name: string }[]> {
        return this.prisma.bank.findMany({
            where: { isActive: true },
            select: {
                id: true,
                bankCode: true,
                name: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get bank by ID
     * @param id - Bank ID
     * @returns Bank with branches
     */
    async getBankById(id: string): Promise<Bank & { branches: Branch[] }> {
        const bank = await this.prisma.bank.findUnique({
            where: { id },
            include: {
                branches: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                },
            },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return bank;
    }

    /**
     * Get bank by bank code
     * @param bankCode - Bank code (e.g., "7010")
     * @returns Bank with branches
     */
    async getBankByCode(bankCode: string): Promise<Bank & { branches: Branch[] }> {
        const bank = await this.prisma.bank.findUnique({
            where: { bankCode },
            include: {
                branches: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                },
            },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return bank;
    }

    /**
     * Search banks by name
     * @param query - Search query
     * @returns Matching banks
     */
    async searchBanks(query: string): Promise<Bank[]> {
        return this.prisma.bank.findMany({
            where: {
                isActive: true,
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { shortName: { contains: query, mode: 'insensitive' } },
                ],
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            take: 20,
        });
    }

    // ============================================
    // BRANCH METHODS
    // ============================================

    /**
     * Get all branches of a bank by bank ID
     * @param bankId - Bank ID
     * @returns List of branches
     */
    async getBranchesByBankId(bankId: string): Promise<Branch[]> {
        // Verify bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { id: bankId },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return this.prisma.branch.findMany({
            where: {
                bankId,
                isActive: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get all branches of a bank by bank code
     * @param bankCode - Bank code (e.g., "7010")
     * @returns List of branches
     */
    async getBranchesByBankCode(bankCode: string): Promise<Branch[]> {
        // Verify bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { bankCode },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return this.prisma.branch.findMany({
            where: {
                bankId: bank.id,
                isActive: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get branches with minimal fields for a bank (for dropdowns)
     * @param bankId - Bank ID
     * @returns List of branches with id, branchCode, and name only
     */
    async getBranchesByBankIdFlat(bankId: string): Promise<{ id: string; branchCode: string; name: string }[]> {
        // Verify bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { id: bankId },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return this.prisma.branch.findMany({
            where: {
                bankId,
                isActive: true,
            },
            select: {
                id: true,
                branchCode: true,
                name: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get branches with minimal fields by bank code (for dropdowns)
     * @param bankCode - Bank code
     * @returns List of branches with id, branchCode, and name only
     */
    async getBranchesByBankCodeFlat(bankCode: string): Promise<{ id: string; branchCode: string; name: string }[]> {
        // Verify bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { bankCode },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return this.prisma.branch.findMany({
            where: {
                bankId: bank.id,
                isActive: true,
            },
            select: {
                id: true,
                branchCode: true,
                name: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
    }

    /**
     * Get branch by ID
     * @param id - Branch ID
     * @returns Branch with bank info
     */
    async getBranchById(id: string): Promise<Branch & { bank: Bank }> {
        const branch = await this.prisma.branch.findUnique({
            where: { id },
            include: { bank: true },
        });

        if (!branch) {
            throw new NotFoundException('Branch not found');
        }

        return branch;
    }

    /**
     * Get branch by bank code and branch code
     * @param bankCode - Bank code
     * @param branchCode - Branch code
     * @returns Branch with bank info
     */
    async getBranchByCode(bankCode: string, branchCode: string): Promise<Branch & { bank: Bank }> {
        const bank = await this.prisma.bank.findUnique({
            where: { bankCode },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        const branch = await this.prisma.branch.findUnique({
            where: {
                bankId_branchCode: {
                    bankId: bank.id,
                    branchCode,
                },
            },
            include: { bank: true },
        });

        if (!branch) {
            throw new NotFoundException('Branch not found');
        }

        return branch;
    }

    /**
     * Search branches within a bank
     * @param bankId - Bank ID
     * @param query - Search query
     * @returns Matching branches
     */
    async searchBranches(bankId: string, query: string): Promise<Branch[]> {
        // Verify bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { id: bankId },
        });

        if (!bank) {
            throw new NotFoundException('Bank not found');
        }

        return this.prisma.branch.findMany({
            where: {
                bankId,
                isActive: true,
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { city: { contains: query, mode: 'insensitive' } },
                    { branchCode: { contains: query, mode: 'insensitive' } },
                ],
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            take: 30,
        });
    }

    /**
     * Get all branches (across all banks)
     * @returns All active branches with bank info
     */
    async getAllBranches(): Promise<(Branch & { bank: { id: string; bankCode: string; name: string } })[]> {
        return this.prisma.branch.findMany({
            where: { isActive: true },
            include: {
                bank: {
                    select: {
                        id: true,
                        bankCode: true,
                        name: true,
                    },
                },
            },
            orderBy: [{ bank: { name: 'asc' } }, { name: 'asc' }],
        });
    }

    /**
     * Get bank and branch count statistics
     * @returns Count of banks and branches
     */
    async getStatistics(): Promise<{ bankCount: number; branchCount: number }> {
        const [bankCount, branchCount] = await Promise.all([
            this.prisma.bank.count({ where: { isActive: true } }),
            this.prisma.branch.count({ where: { isActive: true } }),
        ]);

        return { bankCount, branchCount };
    }
}
