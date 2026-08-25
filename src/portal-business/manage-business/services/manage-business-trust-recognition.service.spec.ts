import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BusinessListingStatus } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { ManageBusinessTrustRecognitionService } from './manage-business-trust-recognition.service';

describe('ManageBusinessTrustRecognitionService', () => {
  let service: ManageBusinessTrustRecognitionService;
  let prisma: {
    business: {
      findFirst: jest.Mock;
    };
    businessAward: {
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      aggregate: jest.Mock;
    };
    businessCertificate: {
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      aggregate: jest.Mock;
    };
    businessProfessionalAssociation: {
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      aggregate: jest.Mock;
    };
  };
  let s3: {
    uploadPortalBusinessAward: jest.Mock;
    uploadPortalBusinessCertificate: jest.Mock;
    deleteFile: jest.Mock;
  };

  const ownerUserId = 'user-1';
  const businessPublicId = 'PP-LK-BS-ABCDEFGH';
  const businessInternalId = 'biz-cuid-1';

  const emptyTrustRow = {
    id: businessInternalId,
    businessId: businessPublicId,
    awards: [],
    certificates: [],
    professionalAssociations: [],
  };

  const imageFile = {
    originalname: 'award.jpg',
    mimetype: 'image/jpeg',
    size: 1024,
    buffer: Buffer.from('img'),
  } as Express.Multer.File;

  beforeEach(async () => {
    prisma = {
      business: {
        findFirst: jest.fn(),
      },
      businessAward: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: null } }),
      },
      businessCertificate: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: null } }),
      },
      businessProfessionalAssociation: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: null } }),
      },
    };

    s3 = {
      uploadPortalBusinessAward: jest
        .fn()
        .mockResolvedValue('https://cdn.example/awards/1.jpg'),
      uploadPortalBusinessCertificate: jest
        .fn()
        .mockResolvedValue('https://cdn.example/certificates/1.jpg'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ManageBusinessTrustRecognitionService,
        { provide: PrismaService, useValue: prisma },
        { provide: S3Service, useValue: s3 },
      ],
    }).compile();

    service = module.get(ManageBusinessTrustRecognitionService);
  });

  it('rejects access when business is not owned or is draft', async () => {
    prisma.business.findFirst.mockResolvedValue(null);

    await expect(
      service.getTrustAndRecognition(ownerUserId, businessPublicId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.business.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          businessId: businessPublicId,
          ownerUserId,
          status: { not: BusinessListingStatus.DRAFT },
        },
      }),
    );
  });

  it('returns the trust envelope ordered as returned by prisma select', async () => {
    prisma.business.findFirst.mockResolvedValue({
      ...emptyTrustRow,
      awards: [
        {
          id: 'a1',
          title: 'Award',
          awardedBy: 'Body',
          month: 8,
          year: 2025,
          photoUrl: 'https://cdn.example/a.jpg',
          sortOrder: 0,
          createdAt: new Date('2025-01-01'),
        },
      ],
      certificates: [
        {
          id: 'c1',
          title: 'Cert',
          certifiedBy: 'ISO',
          month: 1,
          year: 2024,
          photoUrl: 'https://cdn.example/c.jpg',
          sortOrder: 0,
          createdAt: new Date('2025-01-02'),
        },
      ],
      professionalAssociations: [
        {
          id: 'p1',
          name: 'Society',
          sortOrder: 0,
          createdAt: new Date('2025-01-03'),
        },
      ],
    });

    const res = await service.getTrustAndRecognition(
      ownerUserId,
      businessPublicId,
    );

    expect(res.trustAndRecognition.businessId).toBe(businessPublicId);
    expect(res.trustAndRecognition.awards).toHaveLength(1);
    expect(res.trustAndRecognition.certificates[0].title).toBe('Cert');
    expect(res.trustAndRecognition.professionalAssociations[0].name).toBe(
      'Society',
    );
  });

  it('creates an award with required photo and returns envelope', async () => {
    prisma.business.findFirst
      .mockResolvedValueOnce(emptyTrustRow)
      .mockResolvedValueOnce({
        ...emptyTrustRow,
        awards: [
          {
            id: 'a1',
            title: 'Best Service',
            awardedBy: 'City Awards',
            month: 8,
            year: 2025,
            photoUrl: 'https://cdn.example/awards/1.jpg',
            sortOrder: 0,
            createdAt: new Date(),
          },
        ],
      });
    prisma.businessAward.create.mockResolvedValue({ id: 'a1' });

    const res = await service.createAward(
      ownerUserId,
      businessPublicId,
      {
        title: 'Best Service',
        awardedBy: 'City Awards',
        month: 8,
        year: 2025,
      },
      imageFile,
    );

    expect(s3.uploadPortalBusinessAward).toHaveBeenCalled();
    expect(prisma.businessAward.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: businessInternalId,
          title: 'Best Service',
          photoUrl: 'https://cdn.example/awards/1.jpg',
          sortOrder: 0,
        }),
      }),
    );
    expect(res.trustAndRecognition.awards[0].id).toBe('a1');
  });

  it('rejects award create without photo', async () => {
    prisma.business.findFirst.mockResolvedValue(emptyTrustRow);

    await expect(
      service.createAward(
        ownerUserId,
        businessPublicId,
        {
          title: 'Best Service',
          awardedBy: 'City Awards',
          month: 8,
          year: 2025,
        },
        undefined as unknown as Express.Multer.File,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates award fields without replacing photo', async () => {
    prisma.business.findFirst
      .mockResolvedValueOnce(emptyTrustRow)
      .mockResolvedValueOnce(emptyTrustRow);
    prisma.businessAward.findFirst.mockResolvedValue({
      id: 'a1',
      photoUrl: 'https://cdn.example/old.jpg',
    });
    prisma.businessAward.update.mockResolvedValue({ id: 'a1' });

    await service.updateAward(ownerUserId, businessPublicId, 'a1', {
      title: 'Updated',
    });

    expect(s3.uploadPortalBusinessAward).not.toHaveBeenCalled();
    expect(s3.deleteFile).not.toHaveBeenCalled();
    expect(prisma.businessAward.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { title: 'Updated' },
    });
  });

  it('replaces award photo and deletes the old object', async () => {
    prisma.business.findFirst
      .mockResolvedValueOnce(emptyTrustRow)
      .mockResolvedValueOnce(emptyTrustRow);
    prisma.businessAward.findFirst.mockResolvedValue({
      id: 'a1',
      photoUrl: 'https://cdn.example/old.jpg',
    });
    prisma.businessAward.update.mockResolvedValue({ id: 'a1' });
    s3.uploadPortalBusinessAward.mockResolvedValue(
      'https://cdn.example/new.jpg',
    );

    await service.updateAward(
      ownerUserId,
      businessPublicId,
      'a1',
      { title: 'Updated' },
      imageFile,
    );

    expect(prisma.businessAward.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: {
        title: 'Updated',
        photoUrl: 'https://cdn.example/new.jpg',
      },
    });
    expect(s3.deleteFile).toHaveBeenCalledWith('https://cdn.example/old.jpg');
  });

  it('deletes award and cleans up image', async () => {
    prisma.business.findFirst
      .mockResolvedValueOnce(emptyTrustRow)
      .mockResolvedValueOnce(emptyTrustRow);
    prisma.businessAward.findFirst.mockResolvedValue({
      id: 'a1',
      photoUrl: 'https://cdn.example/a.jpg',
    });
    prisma.businessAward.delete.mockResolvedValue({ id: 'a1' });

    await service.deleteAward(ownerUserId, businessPublicId, 'a1');

    expect(prisma.businessAward.delete).toHaveBeenCalledWith({
      where: { id: 'a1' },
    });
    expect(s3.deleteFile).toHaveBeenCalledWith('https://cdn.example/a.jpg');
  });

  it('protects awards belonging to another business', async () => {
    prisma.business.findFirst.mockResolvedValue(emptyTrustRow);
    prisma.businessAward.findFirst.mockResolvedValue(null);

    await expect(
      service.deleteAward(ownerUserId, businessPublicId, 'foreign-award'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates, updates, and deletes certificates with image lifecycle', async () => {
    prisma.business.findFirst.mockResolvedValue(emptyTrustRow);
    prisma.businessCertificate.create.mockResolvedValue({ id: 'c1' });
    prisma.businessCertificate.findFirst.mockResolvedValue({
      id: 'c1',
      photoUrl: 'https://cdn.example/certificates/old.jpg',
    });
    prisma.businessCertificate.update.mockResolvedValue({ id: 'c1' });
    prisma.businessCertificate.delete.mockResolvedValue({ id: 'c1' });
    s3.uploadPortalBusinessCertificate
      .mockResolvedValueOnce('https://cdn.example/certificates/1.jpg')
      .mockResolvedValueOnce('https://cdn.example/certificates/2.jpg');

    await service.createCertificate(
      ownerUserId,
      businessPublicId,
      {
        title: 'ISO 9001',
        certifiedBy: 'ISO',
        month: 3,
        year: 2024,
      },
      imageFile,
    );

    await service.updateCertificate(
      ownerUserId,
      businessPublicId,
      'c1',
      { title: 'ISO 9001:2015' },
      imageFile,
    );

    await service.deleteCertificate(ownerUserId, businessPublicId, 'c1');

    expect(prisma.businessCertificate.create).toHaveBeenCalled();
    expect(s3.deleteFile).toHaveBeenCalledWith(
      'https://cdn.example/certificates/old.jpg',
    );
    expect(prisma.businessCertificate.delete).toHaveBeenCalledWith({
      where: { id: 'c1' },
    });
  });

  it('creates, updates, and deletes professional associations', async () => {
    prisma.business.findFirst.mockResolvedValue(emptyTrustRow);
    prisma.businessProfessionalAssociation.create.mockResolvedValue({
      id: 'p1',
    });
    prisma.businessProfessionalAssociation.findFirst.mockResolvedValue({
      id: 'p1',
    });
    prisma.businessProfessionalAssociation.update.mockResolvedValue({
      id: 'p1',
    });
    prisma.businessProfessionalAssociation.delete.mockResolvedValue({
      id: 'p1',
    });

    await service.createProfessionalAssociation(
      ownerUserId,
      businessPublicId,
      { name: 'Chartered accountants society' },
    );
    await service.updateProfessionalAssociation(
      ownerUserId,
      businessPublicId,
      'p1',
      { name: 'Updated society' },
    );
    await service.deleteProfessionalAssociation(
      ownerUserId,
      businessPublicId,
      'p1',
    );

    expect(prisma.businessProfessionalAssociation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Chartered accountants society',
          sortOrder: 0,
        }),
      }),
    );
    expect(prisma.businessProfessionalAssociation.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { name: 'Updated society' },
    });
    expect(prisma.businessProfessionalAssociation.delete).toHaveBeenCalledWith({
      where: { id: 'p1' },
    });
  });
});
