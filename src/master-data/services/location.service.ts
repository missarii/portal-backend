import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class LocationService {
    constructor(private prisma: PrismaService) { }

    // ============================================
    // COUNTRY METHODS
    // ============================================

    /**
     * Get all active countries with full details
     */
    async getAllCountries() {
        return this.prisma.country.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                iso3: true,
                name: true,
                officialName: true,
                capital: true,
                currency: true,
                currencyName: true,
                currencySymbol: true,
                phoneCode: true,
                region: true,
                subregion: true,
                flagEmoji: true,
                flagUrl: true,
                sortOrder: true,
            },
        });
    }

    /**
     * Get all countries with minimal fields for dropdown
     */
    async getAllCountriesFlat() {
        return this.prisma.country.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                phoneCode: true,
                flagEmoji: true,
            },
        });
    }

    /**
     * Get country by ID
     */
    async getCountryById(id: string) {
        const country = await this.prisma.country.findUnique({
            where: { id },
            include: {
                provinces: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        nameLocal: true,
                        nameTamil: true,
                    },
                },
            },
        });

        if (!country) {
            throw new NotFoundException(`Country with ID ${id} not found`);
        }

        return country;
    }

    /**
     * Get country by code (e.g., "LK")
     */
    async getCountryByCode(code: string) {
        const country = await this.prisma.country.findUnique({
            where: { code: code.toUpperCase() },
            include: {
                provinces: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        nameLocal: true,
                        nameTamil: true,
                    },
                },
            },
        });

        if (!country) {
            throw new NotFoundException(`Country with code ${code} not found`);
        }

        return country;
    }

    /**
     * Search countries by name
     */
    async searchCountries(query: string) {
        return this.prisma.country.findMany({
            where: {
                isActive: true,
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { officialName: { contains: query, mode: 'insensitive' } },
                    { code: { contains: query, mode: 'insensitive' } },
                ],
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                phoneCode: true,
                flagEmoji: true,
            },
        });
    }

    // ============================================
    // PROVINCE METHODS
    // ============================================

    /**
     * Get all provinces of a country by country ID
     */
    async getProvincesByCountryId(countryId: string) {
        const country = await this.prisma.country.findUnique({
            where: { id: countryId },
        });

        if (!country) {
            throw new NotFoundException(`Country with ID ${countryId} not found`);
        }

        return this.prisma.province.findMany({
            where: { countryId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                sortOrder: true,
                country: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
            },
        });
    }

    /**
     * Get all provinces of a country by country code (e.g., "LK")
     */
    async getProvincesByCountryCode(countryCode: string) {
        const country = await this.prisma.country.findUnique({
            where: { code: countryCode.toUpperCase() },
        });

        if (!country) {
            throw new NotFoundException(`Country with code ${countryCode} not found`);
        }

        return this.prisma.province.findMany({
            where: { countryId: country.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                sortOrder: true,
            },
        });
    }

    /**
     * Get all provinces of a country by country name (case-insensitive)
     */
    async getProvincesByCountryName(countryName: string) {
        const country = await this.prisma.country.findFirst({
            where: {
                OR: [
                    { name: { equals: countryName, mode: 'insensitive' } },
                    { officialName: { equals: countryName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!country) {
            throw new NotFoundException(`Country with name "${countryName}" not found`);
        }

        return this.prisma.province.findMany({
            where: { countryId: country.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                sortOrder: true,
                country: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
            },
        });
    }

    /**
     * Get provinces by country name with minimal fields for dropdown
     */
    async getProvincesByCountryNameFlat(countryName: string) {
        const country = await this.prisma.country.findFirst({
            where: {
                OR: [
                    { name: { equals: countryName, mode: 'insensitive' } },
                    { officialName: { equals: countryName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!country) {
            throw new NotFoundException(`Country with name "${countryName}" not found`);
        }

        return this.prisma.province.findMany({
            where: { countryId: country.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
            },
        });
    }

    /**
     * Get provinces with minimal fields for dropdown
     */
    async getProvincesByCountryIdFlat(countryId: string) {
        const country = await this.prisma.country.findUnique({
            where: { id: countryId },
        });

        if (!country) {
            throw new NotFoundException(`Country with ID ${countryId} not found`);
        }

        return this.prisma.province.findMany({
            where: { countryId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
            },
        });
    }

    /**
     * Get province by ID with districts
     */
    async getProvinceById(id: string) {
        const province = await this.prisma.province.findUnique({
            where: { id },
            include: {
                country: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
                districts: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        nameLocal: true,
                        nameTamil: true,
                    },
                },
            },
        });

        if (!province) {
            throw new NotFoundException(`Province with ID ${id} not found`);
        }

        return province;
    }

    // ============================================
    // DISTRICT METHODS
    // ============================================

    /**
     * Get all districts of a province by province ID
     */
    async getDistrictsByProvinceId(provinceId: string) {
        const province = await this.prisma.province.findUnique({
            where: { id: provinceId },
        });

        if (!province) {
            throw new NotFoundException(`Province with ID ${provinceId} not found`);
        }

        return this.prisma.district.findMany({
            where: { provinceId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                sortOrder: true,
                province: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        country: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });
    }

    /**
     * Get districts with minimal fields for dropdown
     */
    async getDistrictsByProvinceIdFlat(provinceId: string) {
        const province = await this.prisma.province.findUnique({
            where: { id: provinceId },
        });

        if (!province) {
            throw new NotFoundException(`Province with ID ${provinceId} not found`);
        }

        return this.prisma.district.findMany({
            where: { provinceId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
            },
        });
    }

    /**
     * Get districts by province name (case-insensitive)
     */
    async getDistrictsByProvinceName(provinceName: string) {
        const province = await this.prisma.province.findFirst({
            where: {
                OR: [
                    { name: { equals: provinceName, mode: 'insensitive' } },
                    { nameLocal: { equals: provinceName, mode: 'insensitive' } },
                    { nameTamil: { equals: provinceName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!province) {
            throw new NotFoundException(`Province with name "${provinceName}" not found`);
        }

        return this.prisma.district.findMany({
            where: { provinceId: province.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                sortOrder: true,
                province: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        country: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });
    }

    /**
     * Get districts by province name with minimal fields for dropdown
     */
    async getDistrictsByProvinceNameFlat(provinceName: string) {
        const province = await this.prisma.province.findFirst({
            where: {
                OR: [
                    { name: { equals: provinceName, mode: 'insensitive' } },
                    { nameLocal: { equals: provinceName, mode: 'insensitive' } },
                    { nameTamil: { equals: provinceName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!province) {
            throw new NotFoundException(`Province with name "${provinceName}" not found`);
        }

        return this.prisma.district.findMany({
            where: { provinceId: province.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
            },
        });
    }

    /**
     * Get district by ID with cities
     */
    async getDistrictById(id: string) {
        const district = await this.prisma.district.findUnique({
            where: { id },
            include: {
                province: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        country: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                            },
                        },
                    },
                },
                cities: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        nameLocal: true,
                        nameTamil: true,
                        postalCode: true,
                    },
                },
            },
        });

        if (!district) {
            throw new NotFoundException(`District with ID ${id} not found`);
        }

        return district;
    }

    /**
     * Search districts by name across all provinces
     */
    async searchDistricts(query: string, countryCode?: string) {
        const where: any = {
            isActive: true,
            name: { contains: query, mode: 'insensitive' },
        };

        if (countryCode) {
            where.province = {
                country: {
                    code: countryCode.toUpperCase(),
                },
            };
        }

        return this.prisma.district.findMany({
            where,
            orderBy: { name: 'asc' },
            select: {
                id: true,
                code: true,
                name: true,
                province: {
                    select: {
                        id: true,
                        name: true,
                        country: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                            },
                        },
                    },
                },
            },
            take: 20,
        });
    }

    // ============================================
    // CITY METHODS
    // ============================================

    /**
     * Get all cities of a district by district ID
     */
    async getCitiesByDistrictId(districtId: string) {
        const district = await this.prisma.district.findUnique({
            where: { id: districtId },
        });

        if (!district) {
            throw new NotFoundException(`District with ID ${districtId} not found`);
        }

        return this.prisma.city.findMany({
            where: { districtId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                postalCode: true,
                latitude: true,
                longitude: true,
                sortOrder: true,
            },
        });
    }

    /**
     * Get cities with minimal fields for dropdown
     */
    async getCitiesByDistrictIdFlat(districtId: string) {
        const district = await this.prisma.district.findUnique({
            where: { id: districtId },
        });

        if (!district) {
            throw new NotFoundException(`District with ID ${districtId} not found`);
        }

        return this.prisma.city.findMany({
            where: { districtId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                name: true,
                postalCode: true,
            },
        });
    }

    /**
     * Get cities by district name (case-insensitive)
     */
    async getCitiesByDistrictName(districtName: string) {
        const district = await this.prisma.district.findFirst({
            where: {
                OR: [
                    { name: { equals: districtName, mode: 'insensitive' } },
                    { nameLocal: { equals: districtName, mode: 'insensitive' } },
                    { nameTamil: { equals: districtName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!district) {
            throw new NotFoundException(`District with name "${districtName}" not found`);
        }

        return this.prisma.city.findMany({
            where: { districtId: district.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                code: true,
                name: true,
                nameLocal: true,
                nameTamil: true,
                postalCode: true,
                latitude: true,
                longitude: true,
                sortOrder: true,
                district: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        province: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                                country: {
                                    select: {
                                        id: true,
                                        code: true,
                                        name: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
    }

    /**
     * Get cities by district name with minimal fields for dropdown
     */
    async getCitiesByDistrictNameFlat(districtName: string) {
        const district = await this.prisma.district.findFirst({
            where: {
                OR: [
                    { name: { equals: districtName, mode: 'insensitive' } },
                    { nameLocal: { equals: districtName, mode: 'insensitive' } },
                    { nameTamil: { equals: districtName, mode: 'insensitive' } },
                ],
                isActive: true,
            },
        });

        if (!district) {
            throw new NotFoundException(`District with name "${districtName}" not found`);
        }

        return this.prisma.city.findMany({
            where: { districtId: district.id, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
                id: true,
                name: true,
                postalCode: true,
            },
        });
    }

    /**
     * Get city by ID with full details
     */
    async getCityById(id: string) {
        const city = await this.prisma.city.findUnique({
            where: { id },
            include: {
                district: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        province: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                                country: {
                                    select: {
                                        id: true,
                                        code: true,
                                        name: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        if (!city) {
            throw new NotFoundException(`City with ID ${id} not found`);
        }

        return city;
    }

    /**
     * Search cities by name across all districts
     */
    async searchCities(query: string, countryCode?: string, limit = 20) {
        const where: any = {
            isActive: true,
            name: { contains: query, mode: 'insensitive' },
        };

        if (countryCode) {
            where.district = {
                province: {
                    country: {
                        code: countryCode.toUpperCase(),
                    },
                },
            };
        }

        return this.prisma.city.findMany({
            where,
            orderBy: { name: 'asc' },
            select: {
                id: true,
                name: true,
                postalCode: true,
                district: {
                    select: {
                        id: true,
                        name: true,
                        province: {
                            select: {
                                id: true,
                                name: true,
                                country: {
                                    select: {
                                        id: true,
                                        code: true,
                                        name: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
            take: limit,
        });
    }

    /**
     * Search cities by postal code
     */
    async searchCitiesByPostalCode(postalCode: string, countryCode?: string) {
        const where: any = {
            isActive: true,
            postalCode: { contains: postalCode },
        };

        if (countryCode) {
            where.district = {
                province: {
                    country: {
                        code: countryCode.toUpperCase(),
                    },
                },
            };
        }

        return this.prisma.city.findMany({
            where,
            orderBy: { name: 'asc' },
            select: {
                id: true,
                name: true,
                postalCode: true,
                district: {
                    select: {
                        id: true,
                        name: true,
                        province: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
            },
            take: 20,
        });
    }

    // ============================================
    // STATISTICS & UTILITY METHODS
    // ============================================

    /**
     * Get location statistics
     */
    async getLocationStatistics() {
        const [countries, provinces, districts, cities] = await Promise.all([
            this.prisma.country.count({ where: { isActive: true } }),
            this.prisma.province.count({ where: { isActive: true } }),
            this.prisma.district.count({ where: { isActive: true } }),
            this.prisma.city.count({ where: { isActive: true } }),
        ]);

        return {
            totalCountries: countries,
            totalProvinces: provinces,
            totalDistricts: districts,
            totalCities: cities,
            lastUpdated: new Date().toISOString(),
        };
    }

    /**
     * Get full location hierarchy for a country
     */
    async getFullLocationHierarchy(countryCode: string) {
        const country = await this.prisma.country.findUnique({
            where: { code: countryCode.toUpperCase() },
            include: {
                provinces: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    include: {
                        districts: {
                            where: { isActive: true },
                            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                            include: {
                                cities: {
                                    where: { isActive: true },
                                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                                    select: {
                                        id: true,
                                        name: true,
                                        postalCode: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        if (!country) {
            throw new NotFoundException(`Country with code ${countryCode} not found`);
        }

        return country;
    }
}
