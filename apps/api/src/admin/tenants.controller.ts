import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import type { Identity } from "@agenda-pro/contracts";
import { AuditAction, CurrentIdentity, RequirePlatformOwner } from "../auth/decorators.js";
import { ApiPaginationQuery, ApiZodBody } from "../common/openapi.js";
import { uuidSchema } from "../common/schemas.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import type { TenantAdminService } from "./tenants.service.js";
import {
  createTenantSchema,
  listTenantsQuerySchema,
  updateTenantSchema,
} from "./tenants.service.js";

@ApiTags("admin-tenants")
@ApiBearerAuth()
@Controller("api/v1/admin/tenants")
@RequirePlatformOwner()
export class AdminTenantsController {
  constructor(private readonly service: TenantAdminService) {}

  @Get()
  @ApiOperation({ summary: "Lista tenants com paginação, busca e filtro de status" })
  @ApiPaginationQuery()
  @ApiOkResponse({ description: "Lista paginada de tenants" })
  list(
    @Query(new ZodValidationPipe(listTenantsQuerySchema)) query: Parameters<
      TenantAdminService["list"]
    >[0],
  ) {
    return this.service.list(query);
  }

  @Post()
  @ApiOperation({ summary: "Cria tenant, roles iniciais e convite do primeiro administrador" })
  @ApiZodBody(createTenantSchema)
  @AuditAction("tenant.create")
  @ApiCreatedResponse({ description: "Tenant criado com convite do owner" })
  create(
    @Body(new ZodValidationPipe(createTenantSchema)) body: Parameters<
      TenantAdminService["create"]
    >[0],
    @CurrentIdentity() identity: Identity,
  ) {
    return this.service.create(body, identity.user.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Detalhe do tenant com status, uso e usuários" })
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  get(@Param("id", new ZodValidationPipe(uuidSchema)) id: string) {
    return this.service.getDetail(id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edita dados cadastrais/plano de tenant ativo" })
  @ApiZodBody(updateTenantSchema)
  @AuditAction("tenant.update")
  update(
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(updateTenantSchema)) body: Parameters<
      TenantAdminService["update"]
    >[1],
  ) {
    return this.service.update(id, body);
  }

  @Post(":id/suspend")
  @HttpCode(200)
  @ApiOperation({ summary: "Suspende tenant e revoga sessões dos membros" })
  @AuditAction("tenant.suspend")
  suspend(@Param("id", new ZodValidationPipe(uuidSchema)) id: string) {
    return this.service.suspend(id);
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  @ApiOperation({ summary: "Reativa tenant suspenso" })
  @AuditAction("tenant.reactivate")
  reactivate(@Param("id", new ZodValidationPipe(uuidSchema)) id: string) {
    return this.service.reactivate(id);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Exclusão lógica (soft delete) do tenant" })
  @AuditAction("tenant.delete")
  @ApiNoContentResponse({ description: "Tenant excluído" })
  async remove(@Param("id", new ZodValidationPipe(uuidSchema)) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
