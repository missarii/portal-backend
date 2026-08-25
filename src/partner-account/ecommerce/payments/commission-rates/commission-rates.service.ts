import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
    L1RateNode,
    L2RateNode,
    L3RateNode,
} from './dto/commission-rate-response.dto';

@Injectable()
export class SellerCommissionRatesService {
    constructor(private readonly prisma: PrismaService) {}

    async getCommissionRates(search?: string): Promise<L1RateNode[]> {
        const l1Categories = await this.prisma.category.findMany({
            where: { level: 1, isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
                id: true,
                name: true,
                iconUrl: true,
                children: {
                    where: { isActive: true },
                    orderBy: { sortOrder: 'asc' },
                    select: {
                        id: true,
                        name: true,
                        children: {
                            where: { isActive: true, level: 3 },
                            orderBy: { sortOrder: 'asc' },
                            select: {
                                id: true,
                                name: true,
                                commissionRate: {
                                    select: { rate: true },
                                },
                            },
                        },
                    },
                },
            },
        });

        const tree = l1Categories.map((l1) => this.buildL1RateNode(l1));

        if (!search?.trim()) {
            return tree.filter((l1) => l1.children.length > 0);
        }

        return this.filterTree(tree, search.trim().toLowerCase());
    }

    private buildL1RateNode(l1: any): L1RateNode {
        const children: L2RateNode[] = l1.children.map((l2: any) =>
            this.buildL2RateNode(l2),
        );

        const allL3Rates = children.flatMap((l2) =>
            l2.children.map((l3) => l3.rate).filter((r): r is number => r !== null),
        );

        return {
            id: l1.id,
            name: l1.name,
            level: 1,
            iconUrl: l1.iconUrl ?? null,
            rateRange: this.computeRange(allL3Rates),
            children,
        };
    }

    private buildL2RateNode(l2: any): L2RateNode {
        const children: L3RateNode[] = l2.children.map((l3: any) => ({
            id: l3.id,
            name: l3.name,
            level: 3 as const,
            rate: l3.commissionRate ? Number(l3.commissionRate.rate) : null,
        }));

        const rates = children
            .map((l3) => l3.rate)
            .filter((r): r is number => r !== null);

        return {
            id: l2.id,
            name: l2.name,
            level: 2,
            rateRange: this.computeRange(rates),
            children,
        };
    }

    private computeRange(
        rates: number[],
    ): { min: number; max: number } | null {
        if (rates.length === 0) return null;
        return { min: Math.min(...rates), max: Math.max(...rates) };
    }

    private filterTree(tree: L1RateNode[], term: string): L1RateNode[] {
        const result: L1RateNode[] = [];

        for (const l1 of tree) {
            const l1Matches = l1.name.toLowerCase().includes(term);

            if (l1Matches) {
                // Return entire L1 subtree
                result.push(l1);
                continue;
            }

            const filteredL2s: L2RateNode[] = [];

            for (const l2 of l1.children) {
                const l2Matches = l2.name.toLowerCase().includes(term);

                if (l2Matches) {
                    // Return entire L2 subtree
                    filteredL2s.push(l2);
                    continue;
                }

                const matchedL3s = l2.children.filter((l3) =>
                    l3.name.toLowerCase().includes(term),
                );

                if (matchedL3s.length > 0) {
                    const rates = matchedL3s
                        .map((l3) => l3.rate)
                        .filter((r): r is number => r !== null);

                    filteredL2s.push({
                        ...l2,
                        rateRange: this.computeRange(rates),
                        children: matchedL3s,
                    });
                }
            }

            if (filteredL2s.length > 0) {
                const allRates = filteredL2s.flatMap((l2) =>
                    l2.children.map((l3) => l3.rate).filter((r): r is number => r !== null),
                );

                result.push({
                    ...l1,
                    rateRange: this.computeRange(allRates),
                    children: filteredL2s,
                });
            }
        }

        return result;
    }
}
