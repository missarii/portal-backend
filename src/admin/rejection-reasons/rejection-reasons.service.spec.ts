import { Test, TestingModule } from '@nestjs/testing';
import { RejectionReasonsService } from './rejection-reasons.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('RejectionReasonsService', () => {
    let service: RejectionReasonsService;
    let prisma: Partial<PrismaService>;

    beforeEach(async () => {
        prisma = {
            rejectionReason: {
                create: jest.fn(),
                findMany: jest.fn(),
                findUnique: jest.fn(),
            } as any,
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RejectionReasonsService,
                { provide: PrismaService, useValue: prisma },
            ],
        }).compile();

        service = module.get<RejectionReasonsService>(RejectionReasonsService);
    });

    it('should create a rejection reason without a code', async () => {
        const created = { id: 'cl1', section: 'STORE', fieldName: 'storeName', code: null, label: 'No brand similarity' };
        (prisma.rejectionReason!.create as jest.Mock).mockResolvedValue(created);

        const res = await service.create({ section: 'STORE', fieldName: 'storeName', label: 'No brand similarity' });

        expect(prisma.rejectionReason!.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ code: null }) }));
        expect(res).toEqual(created);
    });

    it('should find reasons by ids returning only active ones', async () => {
        const rows = [{ id: 'a' }, { id: 'b' }];
        (prisma.rejectionReason!.findMany as jest.Mock).mockResolvedValue(rows);

        const res = await service.findByIds(['a', 'b']);
        expect(prisma.rejectionReason!.findMany).toHaveBeenCalledWith({ where: { id: { in: ['a', 'b'] }, isActive: true } });
        expect(res).toEqual(rows);
    });
});