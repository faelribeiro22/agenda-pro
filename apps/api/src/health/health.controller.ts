import { Controller, Get } from "@nestjs/common";

export interface HealthStatus {
  status: "ok";
  service: "api";
}

@Controller("health")
export class HealthController {
  @Get()
  getHealth(): HealthStatus {
    return { status: "ok", service: "api" };
  }
}
