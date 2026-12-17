import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@agenda-pro/contracts";
import { RequirePermission, RequireTenant } from "../auth/decorators.js";

@ApiTags("permissions")
@ApiBearerAuth()
@Controller("api/v1/permissions")
@RequireTenant()
export class PermissionsController {
  @Get()
  @RequirePermission("roles.read")
  @ApiOperation({ summary: "Catálogo estável de permissões do produto" })
  list() {
    return PERMISSIONS;
  }
}
