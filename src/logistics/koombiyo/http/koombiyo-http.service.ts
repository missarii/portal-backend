import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as qs from 'qs';

@Injectable()
export class KoombiyoHttpService {
    private readonly logger = new Logger(KoombiyoHttpService.name);
    private readonly http: AxiosInstance;
    private readonly apiKey: string;

    constructor(private readonly config: ConfigService) {
        const baseURL = this.config.get<string>('KOOMBIYO_API_BASE_URL', 'https://application.koombiyodelivery.lk/api');
        this.apiKey = this.config.get<string>('KOOMBIYO_API_KEY', '');
        this.http = axios.create({ baseURL, timeout: 15000 });
    }

    async getWaybills(limit = 50): Promise<any> {
        return this.post('/Waybils/users', { limit });
    }

    async getDistricts(): Promise<any> {
        return this.post('/Districts/users', {});
    }

    async getCitiesByDistrict(districtId: number): Promise<any> {
        return this.post('/Cities/users', { district_id: districtId });
    }

    async addOrder(params: {
        orderWaybillid: string;
        orderNo: string;
        receiverName: string;
        receiverStreet: string;
        receiverDistrict: number;
        receiverCity: number;
        receiverPhone: string;
        description: string;
        spclNote?: string;
        getCod: number;
    }): Promise<any> {
        return this.post('/Addorders/users', params);
    }

    async addPickupRequest(params: {
        vehicleType: string;
        pickup_remark?: string;
        pickup_address: string;
        latitude: number;
        longitude: number;
        phone: string;
        qty: number;
    }): Promise<any> {
        return this.post('/Pickups/users', params);
    }

    async trackOrders(waybillId?: string, offset = 0, limit = 10): Promise<any> {
        return this.post('/Allorders/users', { waybillid: waybillId ?? '', offset, limit });
    }

    async getOrderHistory(waybillId: string): Promise<any> {
        return this.post('/Orderhistory/users', { waybillid: waybillId });
    }

    async deleteOrder(waybillId: string): Promise<any> {
        return this.post('/Orderclear/users', { waybill: waybillId });
    }

    async getReturnNotes(): Promise<any> {
        return this.post('/Returnnotes/users', {});
    }

    async getReturnItems(noteId: number): Promise<any> {
        return this.post('/Returnitems/users', { noteid: noteId });
    }

    async receiveReturn(waybillId: string): Promise<any> {
        return this.post('/Returnreceive/users', { orderWaybillid: waybillId });
    }

    async getPod(waybillNumber: string, format: 'POD' | 'A6' | 'THERMAL' | 'DOT' = 'A6'): Promise<any> {
        return this.post('/pod/selected', {
            api_key: this.apiKey,
            format,
            waybills: waybillNumber,
        });
    }

    private async post(path: string, body: Record<string, any>): Promise<any> {
        const payload = qs.stringify({ apikey: this.apiKey, ...body });
        try {
            const res = await this.http.post(path, payload, {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            });
            return res.data;
        } catch (err: any) {
            this.logger.error(`Koombiyo API call failed [${path}]: ${err.message}`);
            throw err;
        }
    }
}
