import { Controller, Get, Param, Query } from '@nestjs/common';
import { BankService } from '../services/bank.service';

@Controller('banks')
export class BankController {
    constructor(private readonly bankService: BankService) { }

    // ============================================
    // BANK ENDPOINTS
    // ============================================

    /**
     * GET /banks
     * Get all active banks
     */
    @Get()
    async getAllBanks() {
        const banks = await this.bankService.getAllBanks();
        return {
            message: 'Banks retrieved successfully',
            count: banks.length,
            banks,
        };
    }

    /**
     * GET /banks/flat
     * Get all banks with minimal fields (for dropdowns)
     */
    @Get('flat')
    async getAllBanksFlat() {
        const banks = await this.bankService.getAllBanksFlat();
        return {
            message: 'Banks (flat) retrieved successfully',
            count: banks.length,
            banks,
        };
    }

    /**
     * GET /banks/search?q=query
     * Search banks by name
     */
    @Get('search')
    async searchBanks(@Query('q') query: string) {
        if (!query || query.trim().length < 2) {
            return {
                message: 'Search query must be at least 2 characters',
                banks: [],
            };
        }
        const banks = await this.bankService.searchBanks(query);
        return {
            message: 'Search results',
            query,
            count: banks.length,
            banks,
        };
    }

    /**
     * GET /banks/statistics
     * Get bank and branch count statistics
     */
    @Get('statistics')
    async getStatistics() {
        const stats = await this.bankService.getStatistics();
        return {
            message: 'Statistics retrieved successfully',
            ...stats,
        };
    }

    /**
     * GET /banks/code/:bankCode
     * Get bank by bank code
     */
    @Get('code/:bankCode')
    async getBankByCode(@Param('bankCode') bankCode: string) {
        const bank = await this.bankService.getBankByCode(bankCode);
        return {
            message: 'Bank retrieved successfully',
            bank,
        };
    }

    /**
     * GET /banks/code/:bankCode/branches
     * Get all branches of a bank by bank code
     */
    @Get('code/:bankCode/branches')
    async getBranchesByBankCode(@Param('bankCode') bankCode: string) {
        const branches = await this.bankService.getBranchesByBankCode(bankCode);
        return {
            message: 'Branches retrieved successfully',
            bankCode,
            count: branches.length,
            branches,
        };
    }

    /**
     * GET /banks/code/:bankCode/branches/flat
     * Get branches with minimal fields by bank code (for dropdowns)
     */
    @Get('code/:bankCode/branches/flat')
    async getBranchesByBankCodeFlat(@Param('bankCode') bankCode: string) {
        const branches = await this.bankService.getBranchesByBankCodeFlat(bankCode);
        return {
            message: 'Branches (flat) retrieved successfully',
            bankCode,
            count: branches.length,
            branches,
        };
    }

    /**
     * GET /banks/:id
     * Get bank by ID with all branches
     */
    @Get(':id')
    async getBankById(@Param('id') id: string) {
        const bank = await this.bankService.getBankById(id);
        return {
            message: 'Bank retrieved successfully',
            bank,
        };
    }

    /**
     * GET /banks/:id/branches
     * Get all branches of a bank by bank ID
     */
    @Get(':id/branches')
    async getBranchesByBankId(@Param('id') bankId: string) {
        const branches = await this.bankService.getBranchesByBankId(bankId);
        return {
            message: 'Branches retrieved successfully',
            bankId,
            count: branches.length,
            branches,
        };
    }

    /**
     * GET /banks/:id/branches/flat
     * Get branches with minimal fields for a bank (for dropdowns)
     */
    @Get(':id/branches/flat')
    async getBranchesByBankIdFlat(@Param('id') bankId: string) {
        const branches = await this.bankService.getBranchesByBankIdFlat(bankId);
        return {
            message: 'Branches (flat) retrieved successfully',
            bankId,
            count: branches.length,
            branches,
        };
    }

    /**
     * GET /banks/:id/branches/search?q=query
     * Search branches within a bank
     */
    @Get(':id/branches/search')
    async searchBranches(@Param('id') bankId: string, @Query('q') query: string) {
        if (!query || query.trim().length < 2) {
            return {
                message: 'Search query must be at least 2 characters',
                branches: [],
            };
        }
        const branches = await this.bankService.searchBranches(bankId, query);
        return {
            message: 'Search results',
            bankId,
            query,
            count: branches.length,
            branches,
        };
    }
}

@Controller('branches')
export class BranchController {
    constructor(private readonly bankService: BankService) { }

    /**
     * GET /branches
     * Get all branches across all banks
     */
    @Get()
    async getAllBranches() {
        const branches = await this.bankService.getAllBranches();
        return {
            message: 'All branches retrieved successfully',
            count: branches.length,
            branches,
        };
    }

    /**
     * GET /branches/:id
     * Get branch by ID
     */
    @Get(':id')
    async getBranchById(@Param('id') id: string) {
        const branch = await this.bankService.getBranchById(id);
        return {
            message: 'Branch retrieved successfully',
            branch,
        };
    }

    /**
     * GET /branches/code/:bankCode/:branchCode
     * Get branch by bank code and branch code
     */
    @Get('code/:bankCode/:branchCode')
    async getBranchByCode(
        @Param('bankCode') bankCode: string,
        @Param('branchCode') branchCode: string,
    ) {
        const branch = await this.bankService.getBranchByCode(bankCode, branchCode);
        return {
            message: 'Branch retrieved successfully',
            branch,
        };
    }
}
