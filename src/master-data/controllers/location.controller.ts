import { Controller, Get, Param, Query } from '@nestjs/common';
import { LocationService } from '../services/location.service';

@Controller('locations')
export class LocationController {
    constructor(private readonly locationService: LocationService) { }

    // ============================================
    // COUNTRY ENDPOINTS
    // ============================================

    /**
     * GET /locations/countries
     * Get all active countries with full details
     */
    @Get('countries')
    async getAllCountries() {
        const countries = await this.locationService.getAllCountries();
        return {
            success: true,
            data: countries,
            count: countries.length,
        };
    }

    /**
     * GET /locations/countries/flat
     * Get all countries with minimal fields for dropdown
     */
    @Get('countries/flat')
    async getAllCountriesFlat() {
        const countries = await this.locationService.getAllCountriesFlat();
        return {
            success: true,
            data: countries,
            count: countries.length,
        };
    }

    /**
     * GET /locations/countries/search?q=sri
     * Search countries by name or code
     */
    @Get('countries/search')
    async searchCountries(@Query('q') query: string) {
        if (!query || query.trim().length < 1) {
            return {
                success: true,
                data: [],
                count: 0,
            };
        }

        const countries = await this.locationService.searchCountries(query.trim());
        return {
            success: true,
            data: countries,
            count: countries.length,
        };
    }

    /**
     * GET /locations/countries/code/:code
     * Get country by ISO code (e.g., LK) with provinces
     */
    @Get('countries/code/:code')
    async getCountryByCode(@Param('code') code: string) {
        const country = await this.locationService.getCountryByCode(code);
        return {
            success: true,
            data: country,
        };
    }

    /**
     * GET /locations/countries/:id
     * Get country by ID with provinces
     */
    @Get('countries/:id')
    async getCountryById(@Param('id') id: string) {
        const country = await this.locationService.getCountryById(id);
        return {
            success: true,
            data: country,
        };
    }

    // ============================================
    // PROVINCE ENDPOINTS
    // ============================================

    /**
     * GET /locations/provinces/country/:countryId
     * Get all provinces of a country by country ID
     */
    @Get('provinces/country/:countryId')
    async getProvincesByCountryId(@Param('countryId') countryId: string) {
        const provinces = await this.locationService.getProvincesByCountryId(countryId);
        return {
            success: true,
            data: provinces,
            count: provinces.length,
        };
    }

    /**
     * GET /locations/provinces/country/:countryId/flat
     * Get provinces with minimal fields for dropdown
     */
    @Get('provinces/country/:countryId/flat')
    async getProvincesByCountryIdFlat(@Param('countryId') countryId: string) {
        const provinces = await this.locationService.getProvincesByCountryIdFlat(countryId);
        return {
            success: true,
            data: provinces,
            count: provinces.length,
        };
    }

    /**
     * GET /locations/provinces/country-code/:countryCode
     * Get all provinces by country code (e.g., LK)
     */
    @Get('provinces/country-code/:countryCode')
    async getProvincesByCountryCode(@Param('countryCode') countryCode: string) {
        const provinces = await this.locationService.getProvincesByCountryCode(countryCode);
        return {
            success: true,
            data: provinces,
            count: provinces.length,
        };
    }

    /**
     * GET /locations/provinces/country-name/:countryName
     * Get all provinces by country name (e.g., "Sri Lanka")
     */
    @Get('provinces/country-name/:countryName')
    async getProvincesByCountryName(@Param('countryName') countryName: string) {
        const provinces = await this.locationService.getProvincesByCountryName(countryName);
        return {
            success: true,
            data: provinces,
            count: provinces.length,
        };
    }

    /**
     * GET /locations/provinces/country-name/:countryName/flat
     * Get provinces by country name with minimal fields for dropdown
     */
    @Get('provinces/country-name/:countryName/flat')
    async getProvincesByCountryNameFlat(@Param('countryName') countryName: string) {
        const provinces = await this.locationService.getProvincesByCountryNameFlat(countryName);
        return {
            success: true,
            data: provinces,
            count: provinces.length,
        };
    }

    /**
     * GET /locations/provinces/:id
     * Get province by ID with districts
     */
    @Get('provinces/:id')
    async getProvinceById(@Param('id') id: string) {
        const province = await this.locationService.getProvinceById(id);
        return {
            success: true,
            data: province,
        };
    }

    // ============================================
    // DISTRICT ENDPOINTS
    // ============================================

    /**
     * GET /locations/districts/province/:provinceId
     * Get all districts of a province by province ID
     */
    @Get('districts/province/:provinceId')
    async getDistrictsByProvinceId(@Param('provinceId') provinceId: string) {
        const districts = await this.locationService.getDistrictsByProvinceId(provinceId);
        return {
            success: true,
            data: districts,
            count: districts.length,
        };
    }

    /**
     * GET /locations/districts/province/:provinceId/flat
     * Get districts with minimal fields for dropdown
     */
    @Get('districts/province/:provinceId/flat')
    async getDistrictsByProvinceIdFlat(@Param('provinceId') provinceId: string) {
        const districts = await this.locationService.getDistrictsByProvinceIdFlat(provinceId);
        return {
            success: true,
            data: districts,
            count: districts.length,
        };
    }

    /**
     * GET /locations/districts/province-name/:provinceName
     * Get districts by province name (case-insensitive)
     */
    @Get('districts/province-name/:provinceName')
    async getDistrictsByProvinceName(@Param('provinceName') provinceName: string) {
        const districts = await this.locationService.getDistrictsByProvinceName(provinceName);
        return {
            success: true,
            data: districts,
            count: districts.length,
        };
    }

    /**
     * GET /locations/districts/province-name/:provinceName/flat
     * Get districts by province name with minimal fields for dropdown
     */
    @Get('districts/province-name/:provinceName/flat')
    async getDistrictsByProvinceNameFlat(@Param('provinceName') provinceName: string) {
        const districts = await this.locationService.getDistrictsByProvinceNameFlat(provinceName);
        return {
            success: true,
            data: districts,
            count: districts.length,
        };
    }

    /**
     * GET /locations/districts/search?q=colombo&country=LK
     * Search districts by name
     */
    @Get('districts/search')
    async searchDistricts(
        @Query('q') query: string,
        @Query('country') countryCode?: string,
    ) {
        if (!query || query.trim().length < 2) {
            return {
                success: true,
                data: [],
                count: 0,
            };
        }

        const districts = await this.locationService.searchDistricts(
            query.trim(),
            countryCode,
        );
        return {
            success: true,
            data: districts,
            count: districts.length,
        };
    }

    /**
     * GET /locations/districts/:id
     * Get district by ID with cities
     */
    @Get('districts/:id')
    async getDistrictById(@Param('id') id: string) {
        const district = await this.locationService.getDistrictById(id);
        return {
            success: true,
            data: district,
        };
    }

    // ============================================
    // CITY ENDPOINTS
    // ============================================

    /**
     * GET /locations/cities/district/:districtId
     * Get all cities of a district by district ID
     */
    @Get('cities/district/:districtId')
    async getCitiesByDistrictId(@Param('districtId') districtId: string) {
        const cities = await this.locationService.getCitiesByDistrictId(districtId);
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/district/:districtId/flat
     * Get cities with minimal fields for dropdown
     */
    @Get('cities/district/:districtId/flat')
    async getCitiesByDistrictIdFlat(@Param('districtId') districtId: string) {
        const cities = await this.locationService.getCitiesByDistrictIdFlat(districtId);
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/district-name/:districtName
     * Get cities by district name (case-insensitive)
     */
    @Get('cities/district-name/:districtName')
    async getCitiesByDistrictName(@Param('districtName') districtName: string) {
        const cities = await this.locationService.getCitiesByDistrictName(districtName);
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/district-name/:districtName/flat
     * Get cities by district name with minimal fields for dropdown
     */
    @Get('cities/district-name/:districtName/flat')
    async getCitiesByDistrictNameFlat(@Param('districtName') districtName: string) {
        const cities = await this.locationService.getCitiesByDistrictNameFlat(districtName);
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/search?q=nugegoda&country=LK
     * Search cities by name
     */
    @Get('cities/search')
    async searchCities(
        @Query('q') query: string,
        @Query('country') countryCode?: string,
        @Query('limit') limit?: string,
    ) {
        if (!query || query.trim().length < 2) {
            return {
                success: true,
                data: [],
                count: 0,
            };
        }

        const cities = await this.locationService.searchCities(
            query.trim(),
            countryCode,
            limit ? parseInt(limit, 10) : 20,
        );
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/postal-code?code=10250&country=LK
     * Search cities by postal code
     */
    @Get('cities/postal-code')
    async searchCitiesByPostalCode(
        @Query('code') postalCode: string,
        @Query('country') countryCode?: string,
    ) {
        if (!postalCode || postalCode.trim().length < 3) {
            return {
                success: true,
                data: [],
                count: 0,
            };
        }

        const cities = await this.locationService.searchCitiesByPostalCode(
            postalCode.trim(),
            countryCode,
        );
        return {
            success: true,
            data: cities,
            count: cities.length,
        };
    }

    /**
     * GET /locations/cities/:id
     * Get city by ID with full location hierarchy
     */
    @Get('cities/:id')
    async getCityById(@Param('id') id: string) {
        const city = await this.locationService.getCityById(id);
        return {
            success: true,
            data: city,
        };
    }

    // ============================================
    // UTILITY ENDPOINTS
    // ============================================

    /**
     * GET /locations/statistics
     * Get location data statistics
     */
    @Get('statistics')
    async getLocationStatistics() {
        const stats = await this.locationService.getLocationStatistics();
        return {
            success: true,
            data: stats,
        };
    }

    /**
     * GET /locations/hierarchy/:countryCode
     * Get full location hierarchy for a country (heavy query - use sparingly)
     */
    @Get('hierarchy/:countryCode')
    async getFullLocationHierarchy(@Param('countryCode') countryCode: string) {
        const hierarchy = await this.locationService.getFullLocationHierarchy(countryCode);
        return {
            success: true,
            data: hierarchy,
        };
    }
}
