import { Inject, Injectable } from "@nestjs/common";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { APP_CONFIG } from "../config/config.js";
import type { AppConfig } from "../config/config.js";
import type { AppLogger } from "../common/logger.js";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) {
    return "***";
  }
  return `${local?.[0] ?? "*"}***@${domain}`;
}

@Injectable()
export class EmailService {
  private readonly transporter: Transporter | null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly logger: AppLogger,
  ) {
    this.transporter = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    await this.deliver(to, "Redefinição de senha — AgendaPro", [
      "Recebemos uma solicitação para redefinir sua senha.",
      `Use o link abaixo (válido por 1 hora): ${resetUrl}`,
      "Se você não solicitou, ignore este e-mail.",
    ]);
  }

  async sendEmailVerification(to: string, verificationUrl: string): Promise<void> {
    await this.deliver(to, "Confirme seu e-mail — AgendaPro", [
      "Confirme seu endereço de e-mail para ativar o acesso.",
      `Link: ${verificationUrl}`,
    ]);
  }

  async sendInvitation(to: string, tenantName: string, invitationUrl: string): Promise<void> {
    await this.deliver(to, `Convite para ${tenantName} — AgendaPro`, [
      `Você foi convidado para acessar ${tenantName} no AgendaPro.`,
      `Aceite o convite (uso único): ${invitationUrl}`,
    ]);
  }

  private async deliver(to: string, subject: string, lines: Array<string>): Promise<void> {
    const text = `${lines.join("\n\n")}\n`;
    if (this.transporter) {
      await this.transporter.sendMail({
        from: this.config.emailFrom,
        to,
        subject,
        text,
      });
      this.logger.info("email_sent", { to: maskEmail(to), subject });
      return;
    }

    if (this.config.nodeEnv === "production") {
      this.logger.error("email_transport_missing", { subject });
      throw new Error("Email transport is not configured");
    }

    // Em dev/test sem SMTP, o conteúdo só é registrado se explicitamente
    // habilitado; links contêm tokens sensíveis.
    this.logger.info("email_dev_outbox", {
      to: maskEmail(to),
      subject,
      content: this.config.emailDevLogLinks
        ? text
        : "[redacted: configure SMTP_URL or EMAIL_DEV_LOG_LINKS=true]",
    });
  }
}
