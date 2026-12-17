import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Identity } from "@agenda-pro/contracts";
import {
  AuditAction,
  CurrentIdentity,
  RequirePermission,
  RequireTenant,
} from "../auth/decorators.js";
import { ApiZodBody } from "../common/openapi.js";
import { uuidSchema } from "../common/schemas.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import type { RolesService } from "./roles.service.js";
import { roleCreateSchema, roleUpdateSchema } from "./roles.service.js";

@ApiTags("roles")
@ApiBearerAuth()
@Controller("api/v1/roles")
@RequireTenant()
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get()
  @RequirePermission("roles.read")
  @ApiOperation({ summary: "Lista roles do tenant com suas permissões" })
  list(@CurrentIdentity() identity: Identity) {
    return this.service.list(identity.tenant!.id);
  }

  @Get(":id")
  @RequirePermission("roles.read")
  @ApiOperation({ summary: "Detalhe de uma role do tenant" })
  get(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.service.get(identity.tenant!.id, id);
  }

  @Post()
  @RequirePermission("roles.manage")
  @AuditAction("role.create")
  @ApiZodBody(roleCreateSchema)
  @ApiOperation({ summary: "Cria role customizada no tenant" })
  create(
    @CurrentIdentity() identity: Identity,
    @Body(new ZodValidationPipe(roleCreateSchema)) body: Parameters<RolesService["create"]>[1],
  ) {
    return this.service.create(identity.tenant!.id, body, identity.user.id);
  }

  @Patch(":id")
  @RequirePermission("roles.manage")
  @AuditAction("role.update")
  @ApiZodBody(roleUpdateSchema)
  @ApiOperation({ summary: "Atualiza nome/descrição/permissões de role do tenant" })
  update(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(roleUpdateSchema)) body: Parameters<RolesService["update"]>[2],
  ) {
    return this.service.update(identity.tenant!.id, id, body);
  }

  @Delete(":id")
  @RequirePermission("roles.manage")
  @AuditAction("role.delete")
  @HttpCode(204)
  @ApiOperation({ summary: "Remove role customizada não utilizada" })
  @ApiNoContentResponse({ description: "Role removida" })
  async remove(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ): Promise<void> {
    await this.service.remove(identity.tenant!.id, id);
  }
}
