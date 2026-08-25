import { IsEmail } from 'class-validator';

export class RequestNewEmailDto {
    @IsEmail({}, { message: 'Please provide a valid email address' })
    newEmail: string;
}
