import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { APP_CONFIG } from "../config/config.js";
import type { AppConfig } from "../config/config.js";
import type { AppLogger } from "../common/logger.js";
import type { DatabaseService } from "../database/db.js";
import type { Database } from '../database/db.js';
import type { TenantContextService } from "../database/tenant-context.js";
import { account, platformOwners, session, user, verification } from "../database/schema.js";
import type { EmailService } from "./email.service.js";

export interface SessionIdentity {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export function createBetterAuth(deps: { db: Database; config: AppConfig; email: EmailService }) {
  const { db, config, email } = deps;
  return betterAuth({
    appName: "AgendaPro",
    baseURL: config.betterAuthUrl,
    basePath: "/api/auth",
    secret: config.betterAuthSecret,
    trustedOrigins: [config.webAppUrl, config.adminAppUrl, ...config.trustedOrigins],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      // Cadastro público desabilitado: usuários entram por convite do tenant e
      // o platform owner apenas por bootstrap protegido.
      disableSignUp: true,
      autoSignIn: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user: targetUser, url }) => {
        await email.sendPasswordReset(targetUser.email, url);
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user: targetUser, url }) => {
        await email.sendEmailVerification(targetUser.email, url);
      },
      sendOnSignUp: false,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // Sem cookie cache: revogação de sessão tem efeito imediato na próxima request.
      cookieCache: { enabled: false },
    },
    advanced: {
      cookiePrefix: "agenda-pro",
      useSecureCookies: config.nodeEnv === "production",
    },
    // Rate limit de /api/auth é aplicado no middleware Express
    // (`http-middleware.ts`) para compartilhar o envelope de erro padronizado.
    rateLimit: {
      enabled: false,
    },
    logger: {
      disabled: config.nodeEnv === "test",
    },
  });
}

export type BetterAuthInstance = ReturnType<typeof createBetterAuth>;

@Injectable()
export class AuthService {
  readonly auth: BetterAuthInstance;
  private readonly db: Database;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    database: DatabaseService,
    email: EmailService,
    private readonly logger: AppLogger,
    private readonly tenancy: TenantContextService,
  ) {
    this.db = database.getDb();
    this.auth = createBetterAuth({ db: this.db, config, email });
  }

  async getSession(headers: Headers): Promise<SessionIdentity | null> {
    const result = await this.auth.api.getSession({ headers });
    if (!result) {
      return null;
    }
    return {
      sessionId: result.session.id,
      userId: result.user.id,
      email: result.user.email,
      name: result.user.name,
      emailVerified: result.user.emailVerified,
    };
  }

  async findUserByEmail(email: string) {
    const ctx = await this.auth.$context;
    return ctx.internalAdapter.findUserByEmail(email.toLowerCase(), { includeAccounts: true });
  }

  /**
   * Cria usuário + credencial diretamente (não passa por rota pública de signup).
   * Usado em convites aceitos e no bootstrap protegido do platform owner.
   */
  async createCredentialUser(input: {
    email: string;
    name: string;
    password: string;
    emailVerified: boolean;
  }): Promise<{ id: string; email: string; name: string }> {
    const email = input.email.trim().toLowerCase();
    const ctx = await this.auth.$context;
    const existing = await ctx.internalAdapter.findUserByEmail(email);
    if (existing) {
      return { id: existing.user.id, email: existing.user.email, name: existing.user.name };
    }
    const userId = randomUUID();
    const created = await ctx.internalAdapter.createUser(
      {
        id: userId,
        email,
        name: input.name,
        emailVerified: input.emailVerified,
      },
      { method: "admin" },
    );
    const hashed = await hashPassword(input.password);
    await ctx.internalAdapter.createAccount({
      id: randomUUID(),
      userId,
      providerId: "credential",
      accountId: userId,
      password: hashed,
    });
    return { id: created.id, email: created.email, name: created.name };
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const hashed = await hashPassword(password);
    const ctx = await this.auth.$context;
    const accounts = await ctx.internalAdapter.findAccounts(userId);
    const credential = accounts.find((candidate) => candidate.providerId === "credential");
    if (credential) {
      await ctx.internalAdapter.updatePassword(userId, hashed);
    } else {
      await ctx.internalAdapter.createAccount({
        id: randomUUID(),
        userId,
        providerId: "credential",
        accountId: userId,
        password: hashed,
      });
    }
  }

  async revokeUserSessions(userId: string): Promise<void> {
    const ctx = await this.auth.$context;
    await ctx.internalAdapter.deleteUserSessions(userId);
  }

  async isPlatformOwner(userId: string): Promise<boolean> {
    const rows = await this.tenancy.runWithUser(userId, (tx) =>
      tx
        .select({ userId: platformOwners.userId })
        .from(platformOwners)
        .where(eq(platformOwners.userId, userId))
        .limit(1),
    );
    return rows.length > 0;
  }

  async ensurePlatformOwner(input: {
    email: string;
    password: string;
    name: string;
    force?: boolean;
  }): Promise<{ created: boolean; updated: boolean; userId: string }> {
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("BOOTSTRAP_OWNER_EMAIL must be a valid email");
    }
    const name = input.name.trim() || "Platform Owner";
    const ctx = await this.auth.$context;
    const existingByEmail = await ctx.internalAdapter.findUserByEmail(email);
    let userId: string;

    if (existingByEmail) {
      userId = existingByEmail.user.id;
      const alreadyOwner = await this.isPlatformOwner(userId);
      if (alreadyOwner && !input.force) {
        return { created: false, updated: false, userId };
      }
    } else {
      userId = "";
    }

    if (input.password.length < 12 || input.password.toLowerCase() === email) {
      throw new Error(
        "BOOTSTRAP_OWNER_PASSWORD must have at least 12 characters and differ from the email",
      );
    }

    if (!existingByEmail) {
      const created = await this.createCredentialUser({
        email,
        name,
        password: input.password,
        emailVerified: true,
      });
      userId = created.id;
    } else if (input.force) {
      await this.setPassword(userId, input.password);
      await this.revokeUserSessions(userId);
    } else {
      const hasCredential = existingByEmail.accounts.some(
        (item) => item.providerId === "credential",
      );
      if (!hasCredential) {
        await this.setPassword(userId, input.password);
      }
    }

    const existingOwner = await this.isPlatformOwner(userId);
    if (!existingOwner) {
      await this.tenancy.runAsPlatform((tx) =>
        tx.insert(platformOwners).values({ userId, createdBy: "bootstrap" }).onConflictDoNothing(),
      );
    }
    this.logger.warn("platform_owner_bootstrapped", {
      userId,
      created: !existingOwner,
      updated: Boolean(existingByEmail && input.force),
    });
    return { created: !existingOwner, updated: Boolean(existingByEmail && input.force), userId };
  }
}
