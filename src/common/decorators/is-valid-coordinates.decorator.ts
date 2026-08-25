import { registerDecorator, ValidationOptions, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';

// Sri Lanka bounds — matches frontend Flutter LatLngBounds:
// southwest: LatLng(5.55, 79.35), northeast: LatLng(10.15, 82.25)
const SL_LAT_MIN = 5.55;
const SL_LAT_MAX = 10.15;
const SL_LON_MIN = 79.35;
const SL_LON_MAX = 82.25;

@ValidatorConstraint({ name: 'isValidSriLankaLatitude', async: false })
export class IsValidSriLankaLatitudeConstraint implements ValidatorConstraintInterface {
    validate(value: any): boolean {
        if (value === undefined || value === null) return true;
        const lat = Number(value);
        return !isNaN(lat) && lat >= SL_LAT_MIN && lat <= SL_LAT_MAX;
    }

    defaultMessage(): string {
        return `Latitude must be within Sri Lanka bounds (${SL_LAT_MIN} to ${SL_LAT_MAX})`;
    }
}

@ValidatorConstraint({ name: 'isValidSriLankaLongitude', async: false })
export class IsValidSriLankaLongitudeConstraint implements ValidatorConstraintInterface {
    validate(value: any): boolean {
        if (value === undefined || value === null) return true;
        const lon = Number(value);
        return !isNaN(lon) && lon >= SL_LON_MIN && lon <= SL_LON_MAX;
    }

    defaultMessage(): string {
        return `Longitude must be within Sri Lanka bounds (${SL_LON_MIN} to ${SL_LON_MAX})`;
    }
}

export function IsValidSriLankaLatitude(validationOptions?: ValidationOptions) {
    return function (target: Object, propertyName: string) {
        registerDecorator({
            target: target.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsValidSriLankaLatitudeConstraint,
        });
    };
}

export function IsValidSriLankaLongitude(validationOptions?: ValidationOptions) {
    return function (target: Object, propertyName: string) {
        registerDecorator({
            target: target.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsValidSriLankaLongitudeConstraint,
        });
    };
}
