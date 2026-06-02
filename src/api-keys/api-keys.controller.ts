import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiKeysService } from './api-keys.service';
import { CombinedAuthGuard } from '../auth/combined-auth.guard';

@Controller('api-keys')
@UseGuards(CombinedAuthGuard)
export class ApiKeysController {
  constructor(private apiKeysService: ApiKeysService) {}

  @Post()
  criar(@Body() body: { nome: string }, @Req() req: any) {
    return this.apiKeysService.criar(req.adminId, body.nome, req.adminId);
  }

  @Get()
  listar(@Req() req: any) {
    return this.apiKeysService.listar(req.adminId);
  }

  @Delete(':id')
  revogar(@Param('id') id: string, @Req() req: any) {
    return this.apiKeysService.revogar(id, req.adminId);
  }
}
