import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateFullNameDto } from '../dto/update-full-name.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';

/**
 * Service for user profile management
 */
@Injectable()
export class UserProfileService {
  private readonly logger = new Logger(UserProfileService.name);

  constructor(private prisma: PrismaService) { }

  /**
   * Get user profile details
   * @param userId - User ID
   * @returns User profile information
   */
  async getUserProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        userId: true,
        fullName: true,
        mobile: true,
        mobileVerified: true,
        whatsappNumber: true,
        whatsappVerified: true,
        email: true,
        emailVerified: true,
        birthday: true,
        gender: true,
        nationality: {
          select: {
            id: true,
            code: true,
            name: true,
            flagEmoji: true,
          },
        },
        profilePictureUrl: true,
        passwordHash: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    return {
      userId: user.userId,
      fullName: user.fullName,
      mobile: user.mobile,
      mobileVerified: user.mobileVerified,
      whatsappNumber: user.whatsappNumber,
      whatsappVerified: user.whatsappVerified,
      email: user.email,
      emailVerified: user.emailVerified,
      birthday: user.birthday,
      gender: user.gender,
      nationality: user.nationality,
      profilePictureUrl: user.profilePictureUrl,
      hasPassword: !!user.passwordHash,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }

  /**
   * Update user's full name
   * @param userId - User ID
   * @param dto - Full name data
   * @returns Updated user profile
   */
  async updateFullName(userId: string, dto: UpdateFullNameDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName.trim(),
      },
      select: {
        userId: true,
        fullName: true,
        mobile: true,
        whatsappNumber: true,
        email: true,
      },
    });

    this.logger.log(`Full name updated for user ${userId}: ${dto.fullName}`);

    return {
      message: 'Full name updated successfully',
      user: updatedUser,
    };
  }

  /**
   * Update multiple profile fields (add or edit)
   * All fields are optional and can be set to null or empty string to clear
   */
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    const data: any = {};

    // fullName: accept string, null, or empty string (empty = null)
    if (Object.prototype.hasOwnProperty.call(dto, 'fullName')) {
      data.fullName = dto.fullName && dto.fullName.trim() ? dto.fullName.trim() : null;
    }

    // birthday: accept ISO date string, null, or empty string (empty = null)
    if (Object.prototype.hasOwnProperty.call(dto, 'birthday')) {
      data.birthday = dto.birthday && dto.birthday.trim() ? new Date(dto.birthday) : null;
    }

    // gender: accept 'MALE' | 'FEMALE', null, or empty string (empty = null)
    if (Object.prototype.hasOwnProperty.call(dto, 'gender')) {
      data.gender = dto.gender && dto.gender.trim() ? dto.gender : null;
    }

    // nationalityId: validate country exists if provided, empty string = null
    if (Object.prototype.hasOwnProperty.call(dto, 'nationalityId')) {
      const nationalityId = dto.nationalityId && dto.nationalityId.trim() ? dto.nationalityId.trim() : null;
      if (nationalityId) {
        // Verify country exists
        const country = await this.prisma.country.findUnique({
          where: { id: nationalityId },
        });
        if (!country) {
          throw new NotFoundException('Invalid nationality country ID');
        }
      }
      data.nationalityId = nationalityId;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        userId: true,
        fullName: true,
        mobile: true,
        whatsappNumber: true,
        email: true,
        birthday: true,
        gender: true,
        nationality: {
          select: {
            id: true,
            code: true,
            name: true,
            flagEmoji: true,
          },
        },
      },
    });

    this.logger.log(`Profile updated for user ${userId}`);

    return {
      message: 'Profile updated successfully',
      user: updatedUser,
    };
  }

  /**
   * Get user's basic profile summary
   * @param userId - User ID
   * @returns Basic profile information
   */
  async getProfileSummary(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        userId: true,
        fullName: true,
        mobile: true,
        mobileVerified: true,
        whatsappNumber: true,
        whatsappVerified: true,
        email: true,
        emailVerified: true,
        profilePictureUrl: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    return {
      userId: user.userId,
      fullName: user.fullName || null,
      mobile: user.mobile,
      mobileVerified: user.mobileVerified,
      whatsappNumber: user.whatsappNumber || null,
      whatsappVerified: user.whatsappVerified,
      email: user.email || null,
      emailVerified: user.emailVerified,
      profilePictureUrl: user.profilePictureUrl || null,
      profileCompleteness: this.calculateProfileCompleteness(user),
    };
  }

  /**
   * Calculate profile completeness percentage
   * @param user - User data
   * @returns Completeness percentage
   */
  private calculateProfileCompleteness(user: any): number {
    const fields = [
      user.fullName,
      user.mobile,
      user.whatsappNumber,
      user.email,
      user.profilePictureUrl,
    ];

    const completedFields = fields.filter(field => field !== null && field !== undefined).length;
    return Math.round((completedFields / fields.length) * 100);
  }
}