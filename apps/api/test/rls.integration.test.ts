import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { INestApplication } from "@nestjs/common";
import { createApiApplication } from "../src/bootstrap.js";
import { SeedService } from "../src/database/seed.service.js";
import { AuthService } from "../src/auth/auth.service.js";
import { PERMISSIONS, SYSTEM_ROLES } from "@agenda-pro/contracts";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

const APP_ROLE = "agenda_pro_app_test";
const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

interface JsonResponse<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

function urlWithCredentials(base: string, user: string, password: string): string {
  const url = new URL(base);
  url.username = user;
  url.password = password;
  return url.toString();
}

describeDb("isolamento multi-tenant, RBAC e API", () => {
  let app: INestApplication;
  let baseUrl: string;
  let adminPool: Pool;
  let appPool: Pool;
  let appDatabaseUrl: string;
  let ownerEmail: string;
  const ownerPassword = `Owner-${randomBytes(12).toString("base64url")}!`;
  const ownerCookies = new Map<string, string>();
  let tenantAId = "";
  let tenantAOwnerEmail: string;
  const tenantAOwnerPassword = `Alice-${randomBytes(12).toString("base64url")}!`;
  const tenantACookies = new Map<string, string>();
  let tenantBId = "";
  let tenantBOwnerEmail: string;
  const tenantBOwnerPassword = `Bob-${randomBytes(12).toString("base64url")}!`;
  const tenantBCookies = new Map<string, string>();
  let tenantAAdminMembershipId = "";

  function cookieHeader(cookies: Map<string, string>): string {
    return [...cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  function storeCookies(target: Map<string, string>, response: Response): void {
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(";")[0];
      if (!pair) {
        continue;
      }
      const index = pair.indexOf("=");
      if (index <= 0) {
        continue;
      }
      target.set(pair.slice(0, index), pair.slice(index + 1));
    }
  }

  async function api<T = any>(
    method: string,
    route: string,
    options: {
      cookies?: Map<string, string>;
      body?: unknown;
      headers?: Record<string, string>;
    } = {},
  ): Promise<JsonResponse<T>> {
    const headers: Record<string, string> = {
      ...(options.headers ?? {}),
    };
    if (options.cookies && options.cookies.size > 0) {
      headers.cookie = cookieHeader(options.cookies);
    }
    if (options.body !== undefined) {
      headers["content-type"] = "application/json";
    }
    const response = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    let body: any = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: response.status, body, headers: response.headers };
  }

  async function login(email: string, password: string): Promise<Map<string, string>> {
    const cookies = new Map<string, string>();
    const response = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(response.status, await response.clone().text()).toBe(200);
    storeCookies(cookies, response);
    expect(cookies.size).toBeGreaterThan(0);
    return cookies;
  }

  function tokenFromInviteUrl(inviteUrl: string): string {
    return new URL(inviteUrl).searchParams.get("token") ?? "";
  }

  beforeAll(async () => {
    if (!TEST_DATABASE_URL) {
      return;
    }
    const admin = new URL(TEST_DATABASE_URL);
    adminPool = new Pool({ connectionString: TEST_DATABASE_URL });

    await migrate(drizzle(adminPool), { migrationsFolder });

    const appPassword = randomBytes(24).toString("base64url");
    await adminPool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
          CREATE ROLE ${APP_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
        END IF;
      END
      $$;
    `);
    await adminPool.query(`ALTER ROLE ${APP_ROLE} PASSWORD '${appPassword}'`);
    const dbName = admin.pathname.replace(/^\//, "");
    await adminPool.query(`GRANT CONNECT ON DATABASE "${dbName}" TO ${APP_ROLE}`);
    await adminPool.query(`GRANT USAGE ON SCHEMA public TO ${APP_ROLE}`);
    await adminPool.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_ROLE}`,
    );
    await adminPool.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE}`);

    await adminPool.query(`
      TRUNCATE TABLE audit_logs, tenant_invitations, membership_roles, role_permissions,
        tenant_memberships, tenant_roles, tenant_settings, tenants, platform_owners,
        permissions, levels, class_types, session, account, verification, "user" CASCADE
    `);

    appDatabaseUrl = urlWithCredentials(TEST_DATABASE_URL, APP_ROLE, appPassword);
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = appDatabaseUrl;
    process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3999";
    process.env.WEB_APP_URL = "http://localhost:5173";
    process.env.ADMIN_APP_URL = "http://localhost:5174";
    process.env.TRUSTED_ORIGINS = "http://localhost:5173,http://localhost:5174";
    process.env.SMTP_URL = "";
    process.env.EMAIL_DEV_LOG_LINKS = "false";
    process.env.THROTTLE_LIMIT = "5000";
    process.env.AUTH_RATE_LIMIT_LIMIT = "1000";

    app = await createApiApplication({ enableSwagger: false });
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;

    appPool = new Pool({ connectionString: appDatabaseUrl, max: 1 });

    // Seed idempotente (executa duas vezes) com role de aplicação sujeita a RLS.
    const seedService = app.get(SeedService);
    const firstSeed = await seedService.run();
    const secondSeed = await seedService.run();
    expect(secondSeed).toEqual(firstSeed);
    expect(firstSeed.permissions).toBe(PERMISSIONS.length);

    ownerEmail = `owner-${randomUUID()}@example.com`;
    const authService = app.get(AuthService);
    await authService.ensurePlatformOwner({
      email: ownerEmail,
      password: ownerPassword,
      name: "Platform Owner",
    });

    const loginResponse = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(loginResponse.status).toBe(200);
    storeCookies(ownerCookies, loginResponse);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (appPool) {
      await appPool.end();
    }
    if (adminPool) {
      await adminPool.end();
    }
  });

  it("expõe health público e protege rotas por padrão com envelope de erro", async () => {
    const health = await api("GET", "/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok", service: "api" });

    const unauthorized = await api("GET", "/api/v1/me");
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.body.error.code).toBe("UNAUTHORIZED");
    expect(unauthorized.body.error.requestId).toBeTruthy();
    expect(unauthorized.headers.get("x-request-id")).toBeTruthy();
  });

  it("identifica o platform owner e restringe o painel admin", async () => {
    const me = await api("GET", "/api/v1/me", { cookies: ownerCookies });
    expect(me.status).toBe(200);
    expect(me.body.isPlatformOwner).toBe(true);
    expect(me.body.audience).toBe("platform");

    const list = await api("GET", "/api/v1/admin/tenants", { cookies: ownerCookies });
    expect(list.status).toBe(200);
    expect(list.body.items).toEqual([]);
  });

  it("cria tenants com admin convidado e ativa via aceite do convite", async () => {
    tenantAOwnerEmail = `alice-${randomUUID()}@example.com`;
    const createA = await api("POST", "/api/v1/admin/tenants", {
      cookies: ownerCookies,
      body: {
        name: "Tenant A",
        slug: `tenant-a-${randomUUID().slice(0, 8)}`,
        ownerEmail: tenantAOwnerEmail,
        ownerName: "Alice",
      },
    });
    expect(createA.status, JSON.stringify(createA.body)).toBe(201);
    tenantAId = createA.body.tenant.id;
    expect(createA.body.tenant.usage.invitedMembers).toBe(1);
    expect(createA.body.tenant.usage.roles).toBe(SYSTEM_ROLES.length);
    expect(createA.body.ownerInvitation.inviteUrl).toContain("accept-invitation?token=");

    const tokenA = tokenFromInviteUrl(createA.body.ownerInvitation.inviteUrl);
    const previewA = await api("GET", `/api/v1/invitations/${tokenA}`);
    expect(previewA.status).toBe(200);
    expect(previewA.body.tenantId).toBeUndefined();
    expect(previewA.body.email).toBe(tenantAOwnerEmail);

    const acceptA = await api("POST", "/api/v1/invitations/accept", {
      body: { token: tokenA, password: tenantAOwnerPassword, name: "Alice" },
    });
    expect(acceptA.status, JSON.stringify(acceptA.body)).toBe(200);
    expect(acceptA.body.existingUser).toBe(false);

    const reuseA = await api("POST", "/api/v1/invitations/accept", {
      body: { token: tokenA, password: tenantAOwnerPassword },
    });
    expect(reuseA.status).toBe(400);
    expect(reuseA.body.error.code).toBe("INVALID_INVITATION");

    const aliceLogin = await login(tenantAOwnerEmail, tenantAOwnerPassword);
    for (const [k, v] of aliceLogin) {
      tenantACookies.set(k, v);
    }

    const aliceMe = await api("GET", "/api/v1/me", { cookies: tenantACookies });
    expect(aliceMe.status).toBe(200);
    expect(aliceMe.body.tenant.id).toBe(tenantAId);
    expect(aliceMe.body.permissions).toContain("users.manage");
    expect(aliceMe.body.isPlatformOwner).toBe(false);

    const aliceAdmin = await api("GET", "/api/v1/admin/tenants", { cookies: tenantACookies });
    expect(aliceAdmin.status).toBe(403);
    expect(aliceAdmin.body.error.code).toBe("FORBIDDEN");

    const membersA = await api("GET", "/api/v1/members", { cookies: tenantACookies });
    expect(membersA.status).toBe(200);
    tenantAAdminMembershipId = membersA.body.items[0].id;
    expect(membersA.body.items[0].roles[0].key).toBe("admin");

    const rolesA = await api("GET", "/api/v1/roles", { cookies: tenantACookies });
    expect(rolesA.status).toBe(200);
    expect(rolesA.body).toHaveLength(SYSTEM_ROLES.length);
    const adminRole = rolesA.body.find((role: any) => role.key === "admin");
    expect(adminRole.permissions).toHaveLength(PERMISSIONS.length);
    const permissionCatalog = await api("GET", "/api/v1/permissions", {
      cookies: tenantACookies,
    });
    expect(permissionCatalog.status).toBe(200);
    expect(permissionCatalog.body).toHaveLength(PERMISSIONS.length);

    // Último administrador não pode ser removido/desativado.
    const removeLastAdmin = await api("DELETE", `/api/v1/members/${tenantAAdminMembershipId}`, {
      cookies: tenantACookies,
    });
    expect(removeLastAdmin.status).toBe(409);
    const deactivateLastAdmin = await api(
      "POST",
      `/api/v1/members/${tenantAAdminMembershipId}/deactivate`,
      { cookies: tenantACookies },
    );
    expect(deactivateLastAdmin.status).toBe(409);
  });

  it("isola tenants diferentes, inclusive com IDs conhecidos e RLS direto", async () => {
    tenantBOwnerEmail = `bob-${randomUUID()}@example.com`;
    const createB = await api("POST", "/api/v1/admin/tenants", {
      cookies: ownerCookies,
      body: {
        name: "Tenant B",
        slug: `tenant-b-${randomUUID().slice(0, 8)}`,
        ownerEmail: tenantBOwnerEmail,
        ownerName: "Bob",
      },
    });
    expect(createB.status, JSON.stringify(createB.body)).toBe(201);
    tenantBId = createB.body.tenant.id;
    const tokenB = tokenFromInviteUrl(createB.body.ownerInvitation.inviteUrl);
    const acceptB = await api("POST", "/api/v1/invitations/accept", {
      body: { token: tokenB, password: tenantBOwnerPassword, name: "Bob" },
    });
    expect(acceptB.status, JSON.stringify(acceptB.body)).toBe(200);
    const bobCookies = await login(tenantBOwnerEmail, tenantBOwnerPassword);

    // Alice tentando operar no tenant B com ID conhecido.
    const crossHeaders = { "x-tenant-id": tenantBId };
    const crossMembers = await api("GET", "/api/v1/members", {
      cookies: tenantACookies,
      headers: crossHeaders,
    });
    expect(crossMembers.status).toBe(403);

    const crossSettings = await api("GET", "/api/v1/settings", {
      cookies: tenantACookies,
      headers: crossHeaders,
    });
    expect(crossSettings.status).toBe(403);

    const crossRoleUpdate = await api("PATCH", `/api/v1/roles/${randomUUID()}`, {
      cookies: tenantACookies,
      headers: crossHeaders,
      body: { name: "Hack" },
    });
    expect(crossRoleUpdate.status).toBe(403);

    // Bob não pode ler dados do tenant A.
    const bobCross = await api("GET", "/api/v1/members", {
      cookies: bobCookies,
      headers: { "x-tenant-id": tenantAId },
    });
    expect(bobCross.status).toBe(403);

    // RLS no banco com role de aplicação (sem superuser/BYPASSRLS).
    const client = await appPool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantAId]);
      await client.query("SELECT set_config('app.user_id', $1, true)", ["rls-test-user"]);
      const settings = await client.query(
        "SELECT tenant_id FROM tenant_settings ORDER BY tenant_id",
      );
      expect(settings.rows.map((row) => row.tenant_id)).toEqual([tenantAId]);
      const rolesSeen = await client.query("SELECT DISTINCT tenant_id FROM tenant_roles");
      expect(rolesSeen.rows.map((row) => row.tenant_id)).toEqual([tenantAId]);
      const membersSeen = await client.query("SELECT DISTINCT tenant_id FROM tenant_memberships");
      expect(membersSeen.rows.map((row) => row.tenant_id)).toEqual([tenantAId]);

      const updateOther = await client.query(
        "UPDATE tenant_settings SET timezone = 'UTC' WHERE tenant_id = $1",
        [tenantBId],
      );
      expect(updateOther.rowCount).toBe(0);
      await expect(
        client.query(
          "INSERT INTO tenant_roles (tenant_id, name, description) VALUES ($1, 'Intrusa', 'x')",
          [tenantBId],
        ),
      ).rejects.toThrow(/row-level security/i);
      await client.query("ROLLBACK");

      // Sem contexto, a role da aplicação não enxerga linhas tenant-scoped.
      const withoutContext = await client.query(
        "SELECT count(*)::int AS total FROM tenant_settings",
      );
      expect(withoutContext.rows[0].total).toBe(0);
      const tenantsWithoutContext = await client.query(
        "SELECT count(*)::int AS total FROM tenants",
      );
      expect(tenantsWithoutContext.rows[0].total).toBe(0);

      // Contexto transacional não vaza para a próxima transação na mesma conexão.
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantAId]);
      const inside = await client.query("SELECT count(*)::int AS total FROM tenant_settings");
      expect(inside.rows[0].total).toBe(1);
      await client.query("COMMIT");
      const after = await client.query("SELECT count(*)::int AS total FROM tenant_settings");
      expect(after.rows[0].total).toBe(0);
    } finally {
      client.release();
    }
  });

  it("aplica RBAC por permissão e invalida cache imediatamente", async () => {
    const roles = await api("GET", "/api/v1/roles", { cookies: tenantACookies });
    const memberRole = roles.body.find((role: any) => role.key === "member");
    expect(memberRole).toBeTruthy();

    const customRole = await api("POST", "/api/v1/roles", {
      cookies: tenantACookies,
      body: {
        name: "Leitor de usuários",
        description: "Somente leitura",
        permissions: ["users.read"],
      },
    });
    expect(customRole.status, JSON.stringify(customRole.body)).toBe(201);
    const customRoleId = customRole.body.id;
    expect(customRole.body.permissions).toEqual(["users.read"]);

    const unknownPermission = await api("POST", "/api/v1/roles", {
      cookies: tenantACookies,
      body: { name: "Inválida", permissions: ["nao.existe"] },
    });
    expect(unknownPermission.status).toBe(400);
    expect(unknownPermission.body.error.code).toBe("VALIDATION_ERROR");

    const users = roles.body;
    expect(users).toBeTruthy();

    const carolEmail = `carol-${randomUUID()}@example.com`;
    const carolPassword = `Carol-${randomBytes(10).toString("base64url")}!`;
    const inviteCarol = await api("POST", "/api/v1/members/invitations", {
      cookies: tenantACookies,
      body: { email: carolEmail, name: "Carol", roleIds: [customRoleId] },
    });
    expect(inviteCarol.status, JSON.stringify(inviteCarol.body)).toBe(201);
    const carolToken = tokenFromInviteUrl(inviteCarol.body.invitation.inviteUrl);
    const acceptCarol = await api("POST", "/api/v1/invitations/accept", {
      body: { token: carolToken, password: carolPassword, name: "Carol" },
    });
    expect(acceptCarol.status, JSON.stringify(acceptCarol.body)).toBe(200);
    const carolCookies = await login(carolEmail, carolPassword);

    const carolMe = await api("GET", "/api/v1/me", { cookies: carolCookies });
    expect(carolMe.status).toBe(200);
    expect(carolMe.body.tenant.id).toBe(tenantAId);
    expect(carolMe.body.permissions).toEqual(["users.read"]);

    const carolList = await api("GET", "/api/v1/members", { cookies: carolCookies });
    expect(carolList.status).toBe(200);
    const carolInviteDenied = await api("POST", "/api/v1/members/invitations", {
      cookies: carolCookies,
      body: { email: `x-${randomUUID()}@example.com` },
    });
    expect(carolInviteDenied.status).toBe(403);

    const updateRole = await api("PATCH", `/api/v1/roles/${customRoleId}`, {
      cookies: tenantACookies,
      body: { permissions: ["users.read", "users.manage"] },
    });
    expect(updateRole.status, JSON.stringify(updateRole.body)).toBe(200);

    const carolMeAfter = await api("GET", "/api/v1/me", { cookies: carolCookies });
    expect(carolMeAfter.body.permissions).toContain("users.manage");
    const carolInviteAllowed = await api("POST", "/api/v1/members/invitations", {
      cookies: carolCookies,
      body: { email: `dave-${randomUUID()}@example.com`, roleIds: [memberRole.id] },
    });
    expect(carolInviteAllowed.status, JSON.stringify(carolInviteAllowed.body)).toBe(201);

    const cancelInvite = await api(
      "DELETE",
      `/api/v1/members/${carolInviteAllowed.body.member.id}/invitations`,
      { cookies: tenantACookies },
    );
    expect(cancelInvite.status).toBe(204);
    const inviteAfterCancel = await api(
      "POST",
      `/api/v1/members/${carolInviteAllowed.body.member.id}/invitations/resend`,
      { cookies: tenantACookies },
    );
    expect(inviteAfterCancel.status).toBe(409);

    const roleInUse = await api("DELETE", `/api/v1/roles/${customRoleId}`, {
      cookies: tenantACookies,
    });
    expect(roleInUse.status).toBe(409);

    const systemRoleDelete = await api("DELETE", `/api/v1/roles/${memberRole.id}`, {
      cookies: tenantACookies,
    });
    expect(systemRoleDelete.status).toBe(409);
  });

  it("vincula usuário existente a outro tenant sem alterar senha e aceita múltiplos tenants", async () => {
    const bobRoles = await api("GET", "/api/v1/roles", { cookies: tenantBCookies });
    if (bobRoles.status === 401) {
      const bob = await login(tenantBOwnerEmail, tenantBOwnerPassword);
      for (const [k, v] of bob) {
        tenantBCookies.set(k, v);
      }
    }
    const bobRolesOk = await api("GET", "/api/v1/roles", { cookies: tenantBCookies });
    expect(bobRolesOk.status).toBe(200);
    const memberRole = bobRolesOk.body.find((role: any) => role.key === "member");

    const inviteExisting = await api("POST", "/api/v1/members/invitations", {
      cookies: tenantBCookies,
      body: { email: tenantAOwnerEmail, name: "Alice", roleIds: [memberRole.id] },
    });
    expect(inviteExisting.status, JSON.stringify(inviteExisting.body)).toBe(201);
    const token = tokenFromInviteUrl(inviteExisting.body.invitation.inviteUrl);

    const acceptExisting = await api("POST", "/api/v1/invitations/accept", {
      body: { token },
    });
    expect(acceptExisting.status, JSON.stringify(acceptExisting.body)).toBe(200);
    expect(acceptExisting.body.existingUser).toBe(true);

    // Senha original continua válida; mesmo usuário agora tem dois tenants.
    const aliceLogin = await login(tenantAOwnerEmail, tenantAOwnerPassword);
    for (const [k, v] of aliceLogin) {
      tenantACookies.set(k, v);
    }

    const meNoHint = await api("GET", "/api/v1/me", { cookies: tenantACookies });
    expect(meNoHint.status).toBe(200);
    expect(meNoHint.body.tenant).toBeNull();

    const tenants = await api("GET", "/api/v1/me/tenants", { cookies: tenantACookies });
    expect(tenants.status).toBe(200);
    expect(tenants.body.map((t: any) => t.id).sort()).toEqual([tenantAId, tenantBId].sort());

    const inA = await api("GET", "/api/v1/settings", {
      cookies: tenantACookies,
      headers: { "x-tenant-id": tenantAId },
    });
    expect(inA.status).toBe(200);
    const inBMe = await api("GET", "/api/v1/me", {
      cookies: tenantACookies,
      headers: { "x-tenant-id": tenantBId },
    });
    expect(inBMe.status).toBe(200);
    expect(inBMe.body.tenant.id).toBe(tenantBId);
    expect(inBMe.body.permissions).toEqual([
      "agenda.manage.self",
      "agenda.read.self",
      "teachers.read",
    ]);
    const updateSettingsInB = await api("PATCH", "/api/v1/settings", {
      cookies: tenantACookies,
      headers: { "x-tenant-id": tenantBId },
      body: { timezone: "UTC" },
    });
    expect(updateSettingsInB.status).toBe(403);
  });

  it("suspende, reativa e exclui tenant com bloqueio e revogação de sessão", async () => {
    const suspended = await api("POST", `/api/v1/admin/tenants/${tenantBId}/suspend`, {
      cookies: ownerCookies,
    });
    expect(suspended.status).toBe(200);
    expect(suspended.body.status).toBe("suspended");

    // Sessão do owner do tenant B foi revogada.
    const bobMe = await api("GET", "/api/v1/me", { cookies: tenantBCookies });
    expect(bobMe.status).toBe(401);
    // Login ainda possível, mas acesso ao tenant bloqueado.
    const bobRelogin = await login(tenantBOwnerEmail, tenantBOwnerPassword);
    const blocked = await api("GET", "/api/v1/members", {
      cookies: bobRelogin,
      headers: { "x-tenant-id": tenantBId },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("TENANT_UNAVAILABLE");

    const reactivated = await api("POST", `/api/v1/admin/tenants/${tenantBId}/reactivate`, {
      cookies: ownerCookies,
    });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.status).toBe("active");
    const bobAllowed = await api("GET", "/api/v1/members", {
      cookies: bobRelogin,
      headers: { "x-tenant-id": tenantBId },
    });
    expect(bobAllowed.status).toBe(200);

    const deleted = await api("DELETE", `/api/v1/admin/tenants/${tenantBId}`, {
      cookies: ownerCookies,
    });
    expect(deleted.status).toBe(204);
    const unknownAfterDelete = await api("GET", `/api/v1/admin/tenants/${tenantBId}`, {
      cookies: ownerCookies,
    });
    expect(unknownAfterDelete.status).toBe(200);
    expect(unknownAfterDelete.body.status).toBe("deleted");
  });

  it("registra auditoria por tenant e lista apenas o escopo permitido", async () => {
    // Alice também era membro do tenant B; a suspensão revoga sessões globais do usuário.
    const aliceRelogin = await login(tenantAOwnerEmail, tenantAOwnerPassword);
    for (const [k, v] of aliceRelogin) {
      tenantACookies.set(k, v);
    }

    const platformAudit = await api("GET", "/api/v1/admin/audit-logs?pageSize=100", {
      cookies: ownerCookies,
    });
    expect(platformAudit.status).toBe(200);
    const actions = platformAudit.body.items.map((item: any) => item.action);
    expect(actions).toContain("tenant.created");
    expect(actions).toContain("tenant.suspended");
    expect(actions).toContain("membership.invited");
    expect(platformAudit.body.items.some((item: any) => item.tenantId === tenantAId)).toBe(true);

    const tenantAudit = await api("GET", "/api/v1/audit-logs?pageSize=100", {
      cookies: tenantACookies,
      headers: { "x-tenant-id": tenantAId },
    });
    expect(tenantAudit.status).toBe(200);
    expect(tenantAudit.body.items.length).toBeGreaterThan(0);
    expect(tenantAudit.body.items.every((item: any) => item.tenantId === tenantAId)).toBe(true);
    expect(tenantAudit.body.items.some((item: any) => item.tenantId === tenantBId)).toBe(false);
  });

  it("expõe endpoints públicos de convite com erro consistente", async () => {
    const invalid = await api("POST", "/api/v1/invitations/accept", {
      body: { token: "a".repeat(43), password: "Password123!" },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("INVALID_INVITATION");
    expect(invalid.body.error.requestId).toBeTruthy();

    const resetStatus = await api("POST", "/api/auth/request-password-reset", {
      body: { email: tenantAOwnerEmail, redirectTo: "http://localhost:5173/reset-password" },
    });
    expect([200, 201]).toContain(resetStatus.status);
  });
});
