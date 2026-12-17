import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AdminTenantsController } from "./admin/tenants.controller.js";
import { TenantAdminService } from "./admin/tenants.service.js";
import { AuditInterceptor } from "./audit/audit.interceptor.js";
import { AuditService } from "./audit/audit.service.js";
import { PlatformAuditController, TenantAuditController } from "./audit/audit.controller.js";
import { AccessGuard } from "./auth/access.guard.js";
import { AuthService } from "./auth/auth.service.js";
import { EmailService } from "./auth/email.service.js";
import { APP_CONFIG, loadConfig } from "./config/config.js";
import type { AppConfig } from "./config/config.js";
import { AllExceptionsFilter } from "./common/exception.filter.js";
import { AppLogger } from "./common/logger.js";
import { DatabaseService } from "./database/db.js";
import { TenantContextService } from "./database/tenant-context.js";
import { HealthController } from "./health/health.controller.js";
import { MeController } from "./identity/me.controller.js";
import { InvitationsController } from "./invitations/invitations.controller.js";
import { InvitationsService } from "./invitations/invitations.service.js";
import { MembersController } from "./members/members.controller.js";
import { MembersService } from "./members/members.service.js";
import { PermissionsController } from "./rbac/permissions.controller.js";
import { PermissionsService } from "./rbac/permissions.service.js";
import { RolesController } from "./rbac/roles.controller.js";
import { RolesService } from "./rbac/roles.service.js";
import { SettingsController } from "./settings/settings.controller.js";
import { SeedService } from "./database/seed.service.js";
import { TenantContextInterceptor } from "./tenancy/tenant-context.interceptor.js";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const config = loadConfig(process.env);
        return [{ ttl: config.throttleTtlMs, limit: config.throttleLimit }];
      },
    }),
  ],
  controllers: [
    HealthController,
    MeController,
    AdminTenantsController,
    RolesController,
    PermissionsController,
    MembersController,
    InvitationsController,
    SettingsController,
    TenantAuditController,
    PlatformAuditController,
  ],
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => loadConfig(process.env),
    },
    {
      provide: DatabaseService,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        new DatabaseService(config.databaseUrl ?? "postgres://localhost/agenda_pro"),
    },
    AppLogger,
    EmailService,
    TenantContextService,
    AuthService,
    PermissionsService,
    RolesService,
    MembersService,
    InvitationsService,
    TenantAdminService,
    AuditService,
    SeedService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
