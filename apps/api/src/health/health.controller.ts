import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../auth/decorators.js";

export interface HealthStatus {
  status: "ok";
  service: "api";
}

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: "Health check sem dependência de banco" })
  getHealth(): HealthStatus {
    return { status: "ok", service: "api" };
  }
}
