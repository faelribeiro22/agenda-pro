import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Identity } from "@agenda-pro/contracts";
import {
  AuditAction,
  CurrentIdentity,
  RequirePermission,
  RequireTenant,
} from "../auth/decorators.js";
import { ApiZodBody } from "../common/openapi.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import type { TenantContextService } from "../database/tenant-context.js";
import { tenantSettings } from "../database/schema.js";

const updateSettingsSchema = z
  .object({
    timezone: z.string().trim().min(1).max(64).optional(),
    locale: z.string().trim().min(2).max(16).optional(),
    supportEmail: z
      .string()
      .trim()
      .max(320)
      .transform((value) => value.toLowerCase())
      .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), { message: "E-mail inválido" })
      .nullable()
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Informe ao menos um campo" });

@ApiTags("settings")
@ApiBearerAuth()
@Controller("api/v1/settings")
@RequireTenant()
export class SettingsController {
  constructor(private readonly tenancy: TenantContextService) {}

  @Get()
  @RequirePermission("settings.read")
  @ApiOperation({ summary: "Configurações do tenant atual" })
  async get(@CurrentIdentity() identity: Identity) {
    const tx = this.tenancy.getTransaction();
    const rows = await tx
      .select({
        timezone: tenantSettings.timezone,
        locale: tenantSettings.locale,
        supportEmail: tenantSettings.supportEmail,
        rbacVersion: tenantSettings.rbacVersion,
      })
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, identity.tenant!.id))
      .limit(1);
    return rows[0];
  }

  @Patch()
  @RequirePermission("settings.update")
  @AuditAction("settings.update")
  @ApiZodBody(updateSettingsSchema)
  @ApiOperation({ summary: "Atualiza configurações do tenant atual" })
  async update(
    @CurrentIdentity() identity: Identity,
    @Body(new ZodValidationPipe(updateSettingsSchema)) body: z.infer<typeof updateSettingsSchema>,
  ) {
    const tx = this.tenancy.getTransaction();
    const [updated] = await tx
      .update(tenantSettings)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(tenantSettings.tenantId, identity.tenant!.id))
      .returning({
        timezone: tenantSettings.timezone,
        locale: tenantSettings.locale,
        supportEmail: tenantSettings.supportEmail,
        rbacVersion: tenantSettings.rbacVersion,
      });
    return updated;
  }
}
