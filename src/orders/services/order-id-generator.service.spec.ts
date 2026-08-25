import { OrderIdGeneratorService } from './order-id-generator.service';

describe('OrderIdGeneratorService', () => {
    let service: OrderIdGeneratorService;
    let prisma: any;

    beforeEach(() => {
        prisma = {
            sequence: {
                upsert: jest.fn(),
            },
        };
        service = new OrderIdGeneratorService(prisma);
    });

    it('generates purchase IDs in the P + YYMMDD + 6-digit serial format', async () => {
        prisma.sequence.upsert.mockResolvedValue({ current: 1 });

        const id = await service.nextPurchaseId({ sequence: prisma.sequence } as any);

        expect(id).toMatch(/^P\d{6}\d{6}$/);
    });

    it('generates order IDs in the YYMMDD + 8-digit serial format', async () => {
        prisma.sequence.upsert.mockResolvedValue({ current: 12 });

        const id = await service.nextOrderId({ sequence: prisma.sequence } as any);

        expect(id).toMatch(/^\d{6}\d{8}$/);
    });
});
