import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { KoombiyoHttpService } from '../http/koombiyo-http.service';
import { OUR_DISTRICT_TO_KOOMBIYO_ID } from '../constants/koombiyo-districts.map';

@Injectable()
export class KoombiyoLocationSyncService {
    private readonly logger = new Logger(KoombiyoLocationSyncService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly koombiyo: KoombiyoHttpService,
    ) {}

    /**
     * Syncs Koombiyo district_id and city_id values into our District and City records.
     * Safe to run multiple times (idempotent).
     * Run once after deploy, or whenever Koombiyo adds new locations.
     */
    async sync(): Promise<{ districtsMatched: number; citiesMatched: number; citiesUnmatched: string[] }> {
        let districtsMatched = 0;
        let citiesMatched = 0;
        const citiesUnmatched: string[] = [];

        const ourDistricts = await this.prisma.district.findMany({ include: { cities: true } });

        for (const district of ourDistricts) {
            const koombiyoDistrictId = OUR_DISTRICT_TO_KOOMBIYO_ID[district.name];
            if (!koombiyoDistrictId) {
                this.logger.warn(`No Koombiyo district_id for our district: ${district.name}`);
                continue;
            }

            await this.prisma.district.update({
                where: { id: district.id },
                data: { koombiyoId: koombiyoDistrictId },
            });
            districtsMatched++;

            this.logger.log(`District "${district.name}" → koombiyoId=${koombiyoDistrictId}. Fetching cities...`);

            let koombiyoCities: Array<{ city_id: number; city_name: string }>;
            try {
                const res = await this.koombiyo.getCitiesByDistrict(koombiyoDistrictId);
                koombiyoCities = this.parseCities(res);
            } catch (err: any) {
                this.logger.error(`Failed to fetch cities for district ${district.name}: ${err.message}`);
                continue;
            }

            // Build lookup: normalizedName → lowest Koombiyo city_id
            const koombiyoCityMap = new Map<string, number>();
            for (const kc of koombiyoCities) {
                const norm = this.normalizeName(kc.city_name);
                const existing = koombiyoCityMap.get(norm);
                if (!existing || kc.city_id < existing) {
                    koombiyoCityMap.set(norm, kc.city_id);
                }
            }

            for (const city of district.cities) {
                const norm = this.normalizeName(city.name);
                const koombiyoCityId = koombiyoCityMap.get(norm);

                if (koombiyoCityId) {
                    await this.prisma.city.update({
                        where: { id: city.id },
                        data: { koombiyoId: koombiyoCityId },
                    });
                    citiesMatched++;
                } else {
                    // Fallback: partial/contains match
                    const fallback = this.findBestMatch(norm, koombiyoCityMap);
                    if (fallback) {
                        await this.prisma.city.update({
                            where: { id: city.id },
                            data: { koombiyoId: fallback },
                        });
                        citiesMatched++;
                        this.logger.debug(`City "${city.name}" fuzzy matched to Koombiyo ID ${fallback}`);
                    } else {
                        citiesUnmatched.push(`${district.name}/${city.name}`);
                        this.logger.warn(`No Koombiyo city match for "${district.name}/${city.name}"`);
                    }
                }
            }
        }

        this.logger.log(
            `Location sync complete. Districts: ${districtsMatched}, Cities matched: ${citiesMatched}, Unmatched: ${citiesUnmatched.length}`,
        );
        return { districtsMatched, citiesMatched, citiesUnmatched };
    }

    private parseCities(res: any): Array<{ city_id: number; city_name: string }> {
        if (Array.isArray(res)) {
            return res.map((c: any) => ({
                city_id: Number(c.city_id ?? c.id ?? 0),
                city_name: String(c.city_name ?? c.name ?? ''),
            }));
        }
        const arr = res?.cities ?? res?.data ?? [];
        return arr.map((c: any) => ({
            city_id: Number(c.city_id ?? c.id ?? 0),
            city_name: String(c.city_name ?? c.name ?? ''),
        }));
    }

    private normalizeName(name: string): string {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    private findBestMatch(normalized: string, map: Map<string, number>): number | null {
        // Try contains: our name is contained in koombiyo name or vice versa
        for (const [kNorm, id] of map.entries()) {
            if (kNorm.includes(normalized) || normalized.includes(kNorm)) {
                return id;
            }
        }
        // Try word-level similarity: at least one word matches
        const ourWords = normalized.split(' ').filter(w => w.length > 3);
        for (const [kNorm, id] of map.entries()) {
            const kWords = kNorm.split(' ');
            if (ourWords.some(w => kWords.includes(w))) {
                return id;
            }
        }
        return null;
    }
}
