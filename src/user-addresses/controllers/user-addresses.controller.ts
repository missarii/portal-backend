import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { UserAddressesService } from '../services/user-addresses.service';
import { CreateAddressDto } from '../dto/create-address.dto';
import { UpdateAddressDto } from '../dto/update-address.dto';

@Controller('user-addresses')
@UseGuards(JwtAuthGuard)
export class UserAddressesController {
  constructor(private readonly userAddressesService: UserAddressesService) {}

  @Get()
  list(@Request() req) {
    return this.userAddressesService.list(req.user.id);
  }

  @Post()
  create(@Request() req, @Body() dto: CreateAddressDto) {
    return this.userAddressesService.create(req.user.id, dto);
  }

  @Get(':id')
  findOne(@Request() req, @Param('id') id: string) {
    return this.userAddressesService.findOne(req.user.id, id);
  }

  @Put(':id')
  update(@Request() req, @Param('id') id: string, @Body() dto: UpdateAddressDto) {
    return this.userAddressesService.update(req.user.id, id, dto);
  }

  @Patch(':id/set-default')
  @HttpCode(HttpStatus.OK)
  setDefault(@Request() req, @Param('id') id: string) {
    return this.userAddressesService.setDefault(req.user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Request() req, @Param('id') id: string) {
    return this.userAddressesService.remove(req.user.id, id);
  }
}
