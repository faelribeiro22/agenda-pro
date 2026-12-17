import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Identity } from "@agenda-pro/contracts";
import {
  AuditAction,
  CurrentIdentity,
  RequirePermission,
  RequireTenant,
} from "../auth/decorators.js";
import { ApiPaginationQuery, ApiZodBody } from "../common/openapi.js";
import { uuidSchema } from "../common/schemas.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import {
  assignRolesSchema,
  inviteMemberSchema,
  listMembersQuerySchema,
} from "./members.schemas.js";
import type { MembersService } from "./members.service.js";

@ApiTags("members")
@ApiBearerAuth()
@Controller("api/v1/members")
@RequireTenant()
export class MembersController {
  constructor(private readonly service: MembersService) {}

  @Get()
  @RequirePermission("users.read")
  @ApiOperation({ summary: "Lista membros/convites do tenant com busca e paginação" })
  @ApiPaginationQuery()
  list(
    @CurrentIdentity() identity: Identity,
    @Query(new ZodValidationPipe(listMembersQuerySchema))
    query: Parameters<MembersService["list"]>[1],
  ) {
    return this.service.list(identity.tenant!.id, query);
  }

  @Get(":id")
  @RequirePermission("users.read")
  @ApiOperation({ summary: "Detalhe de membro do tenant" })
  get(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.service.get(identity.tenant!.id, id);
  }

  @Post("invitations")
  @RequirePermission("users.manage")
  @AuditAction("membership.invite")
  @ApiZodBody(inviteMemberSchema)
  @ApiOperation({ summary: "Convida usuário para o tenant com token de uso único" })
  invite(
    @CurrentIdentity() identity: Identity,
    @Body(new ZodValidationPipe(inviteMemberSchema))
    body: Parameters<MembersService["invite"]>[2],
  ) {
    return this.service.invite(identity.tenant!.id, identity.tenant!.name, body, identity.user.id);
  }

  @Post(":id/invitations/resend")
  @HttpCode(200)
  @RequirePermission("users.manage")
  @AuditAction("invitation.resend")
  @ApiOperation({ summary: "Revoga convite pendente e emite novo token" })
  resend(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.service.resendInvitation(
      identity.tenant!.id,
      identity.tenant!.name,
      id,
      identity.user.id,
    );
  }

  @Delete(":id/invitations")
  @HttpCode(204)
  @RequirePermission("users.manage")
  @AuditAction("invitation.cancel")
  @ApiOperation({ summary: "Cancela convite pendente e remove convite não aceito" })
  @ApiNoContentResponse({ description: "Convite cancelado" })
  async cancelInvitation(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ): Promise<void> {
    await this.service.cancelInvitation(identity.tenant!.id, id, identity.user.id);
  }

  @Post(":id/deactivate")
  @HttpCode(200)
  @RequirePermission("users.manage")
  @AuditAction("membership.deactivate")
  @ApiOperation({ summary: "Desativa membro ativo e revoga suas sessões" })
  deactivate(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.service.deactivate(identity.tenant!.id, id, identity.user.id);
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  @RequirePermission("users.manage")
  @AuditAction("membership.reactivate")
  @ApiOperation({ summary: "Reativa membro inativo" })
  reactivate(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.service.reactivate(identity.tenant!.id, id, identity.user.id);
  }

  @Put(":id/roles")
  @RequirePermission("users.manage")
  @AuditAction("membership.roles")
  @ApiZodBody(assignRolesSchema)
  @ApiOperation({ summary: "Substitui roles atribuídas ao membro" })
  assignRoles(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(assignRolesSchema)) body: Parameters<
      MembersService["assignRoles"]
    >[2],
  ) {
    return this.service.assignRoles(identity.tenant!.id, id, body, identity.user.id);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermission("users.manage")
  @AuditAction("membership.delete")
  @ApiOperation({ summary: "Exclui membro (soft delete) e anonimiza os dados do vínculo" })
  @ApiNoContentResponse({ description: "Membro excluído e anonimizado" })
  async remove(
    @CurrentIdentity() identity: Identity,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
  ): Promise<void> {
    await this.service.remove(identity.tenant!.id, id, identity.user.id);
  }
}
