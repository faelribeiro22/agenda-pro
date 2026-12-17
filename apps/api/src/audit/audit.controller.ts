import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import type { Identity } from "@agenda-pro/contracts";
import type { AuditService } from "./audit.service.js";
import {
  CurrentIdentity,
  RequirePermission,
  RequirePlatformOwner,
  RequireTenant,
} from "../auth/decorators.js";
import { ApiPaginationQuery } from "../common/openapi.js";
import { isoDateSchema, uuidSchema } from "../common/schemas.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";

const auditBaseQuery = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().max(120).optional(),
  resourceType: z.string().trim().max(80).optional(),
  actorUserId: z.string().trim().max(120).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
};

export const tenantAuditQuerySchema = z.object(auditBaseQuery);
export const platformAuditQuerySchema = z.object({
  ...auditBaseQuery,
  tenantId: uuidSchema.optional(),
});

@ApiTags("audit")
@ApiBearerAuth()
@Controller("api/v1/audit-logs")
@RequireTenant()
export class TenantAuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermission("audit.read")
  @ApiOperation({ summary: "Auditoria do tenant atual" })
  @ApiPaginationQuery()
  list(
    @CurrentIdentity() identity: Identity,
    @Query(new ZodValidationPipe(tenantAuditQuerySchema)) query: z.infer<
      typeof tenantAuditQuerySchema
    >,
  ) {
    return this.auditService.list({ ...query, tenantId: identity.tenant!.id });
  }
}

@ApiTags("admin-audit")
@ApiBearerAuth()
@Controller("api/v1/admin/audit-logs")
@RequirePlatformOwner()
export class PlatformAuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: "Auditoria global da plataforma" })
  @ApiPaginationQuery()
  list(
    @Query(new ZodValidationPipe(platformAuditQuerySchema))
    query: z.infer<typeof platformAuditQuerySchema>,
  ) {
    return this.auditService.list(query);
  }
}
