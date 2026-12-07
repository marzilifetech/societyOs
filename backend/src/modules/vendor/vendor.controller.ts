import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { CreateVendorOrderDto, UpdateVendorOrderStatusDto } from './dto/create-order.dto';
import { CreateVendorDto, UpdateVendorDto } from './dto/create-vendor.dto';
import { VendorService } from './vendor.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { ActiveUserGuard } from '../../common/guards/active-user.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ParseEntityIdPipe } from '../../common/pipes/parse-entity-id.pipe';

@ApiTags('vendors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ActiveUserGuard, RolesGuard)
@Controller('vendors')
export class VendorController {
  constructor(private vendorService: VendorService) {}

  // ── Vendor ────────────────────────────────────────────────────────────────────

  @Get()
  @Roles(UserRole.RESIDENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  listVendors(
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
    @Query('category') category?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    // The office sees switched-off vendors too, to switch them back on.
    const includeInactive = user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN;
    return this.vendorService.listVendors(societyId, category, +page, +limit, {
      includeInactive,
    });
  }

  @Get('orders/mine')
  @Roles(UserRole.RESIDENT)
  myOrders(
    @CurrentUser() user: JwtPayload,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('vendorId') vendorId?: string,
  ) {
    return this.vendorService.myOrders(user.sub, +page, +limit, vendorId);
  }

  @Get('orders')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  allOrders(
    @SocietyId() societyId: string,
    @Query('status') status?: string,
    @Query('vendorId') vendorId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.vendorService.allOrders(societyId, status, vendorId, +page, +limit);
  }

  @Patch('orders/:id/status')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateOrderStatus(
    @Param('id', ParseEntityIdPipe) id: string,
    @SocietyId() societyId: string,
    @Body() dto: UpdateVendorOrderStatusDto,
  ) {
    return this.vendorService.updateOrderStatus(id, societyId, dto);
  }

  @Get(':id')
  @Roles(UserRole.RESIDENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getVendor(@Param('id', ParseEntityIdPipe) id: string, @SocietyId() societyId: string) {
    return this.vendorService.getVendor(id, societyId);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createVendor(@SocietyId() societyId: string, @Body() dto: CreateVendorDto) {
    return this.vendorService.createVendor(societyId, dto);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateVendor(
    @Param('id', ParseEntityIdPipe) id: string,
    @SocietyId() societyId: string,
    @Body() dto: UpdateVendorDto,
  ) {
    return this.vendorService.updateVendor(id, societyId, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  deleteVendor(@Param('id', ParseEntityIdPipe) id: string, @SocietyId() societyId: string) {
    return this.vendorService.softDeleteVendor(id, societyId);
  }

  // ── Orders ────────────────────────────────────────────────────────────────────

  @Post(':id/orders')
  @Roles(UserRole.RESIDENT)
  placeOrder(
    @Param('id', ParseEntityIdPipe) vendorId: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CreateVendorOrderDto,
  ) {
    return this.vendorService.placeOrder(vendorId, user.sub, societyId, dto);
  }
}
