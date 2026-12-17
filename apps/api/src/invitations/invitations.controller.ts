import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { Public } from "../auth/decorators.js";
import { ApiZodBody } from "../common/openapi.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { acceptInvitationSchema } from "../members/members.schemas.js";
import type { InvitationsService } from "./invitations.service.js";

const invitationTokenSchema = z.string().trim().min(20).max(200);

@ApiTags("invitations")
@Controller("api/v1/invitations")
@Public()
export class InvitationsController {
  constructor(private readonly service: InvitationsService) {}

  @Post("accept")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiZodBody(acceptInvitationSchema)
  @ApiOperation({ summary: "Aceita convite (token de uso único) e ativa o membro" })
  accept(
    @Body(new ZodValidationPipe(acceptInvitationSchema))
    body: Parameters<InvitationsService["accept"]>[0],
  ) {
    return this.service.accept(body);
  }

  @Get(":token")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Pré-visualiza convite pendente sem consumir o token" })
  preview(@Param("token", new ZodValidationPipe(invitationTokenSchema)) token: string) {
    return this.service.preview(token);
  }
}
