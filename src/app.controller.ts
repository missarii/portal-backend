import {
  BadRequestException,
  Controller,
  Get,
  InternalServerErrorException,
  Query,
} from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) { }

  @Get()
  getHello(@Query('error') error?: string): any {
    // if (error === '400') {
    //   throw new BadRequestException('Test 400 Bad Request');
    // }
    // if (error === '500') {
    //   throw new InternalServerErrorException('Test 500 Internal Server Error');
    // }
    return this.appService.getHello();
  }
}
