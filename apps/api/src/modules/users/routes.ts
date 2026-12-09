import { createRoute, z } from "@hono/zod-openapi";
import { clearSessionCookie, setSessionCookie } from "../../lib/cookies";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  multipartRequestBody,
  OkSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireUser, requireVerified } from "../../middleware/auth";
import { TokenBodySchema } from "../auth/schemas";
import { sessionTtlMs } from "../auth/session-store";
import { readUploadFiles } from "../media/service";
import { buildMe, MeSchema } from "./presenter";
import {
  ChangePasswordBodySchema,
  ConsentBodySchema,
  EmailChangeBodySchema,
  NotificationPreferencesBodySchema,
  ProfileSchema,
  SessionIdParamSchema,
  SessionItemSchema,
  UpdateProfileBodySchema,
  VacationBodySchema,
} from "./schemas";
import * as usersService from "./service";

const tags = ["Users"];
const ProfileEnvelope = dataEnvelope(ProfileSchema);

function jsonBody<T extends z.ZodType>(schema: T) {
  return { body: { content: { "application/json": { schema } }, required: true } };
}

export const userRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: { 200: jsonContent(ProfileEnvelope, "Profil sendiri"), ...errorResponses },
    }),
    async (c) => c.json({ data: await usersService.getProfile(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonBody(UpdateProfileBodySchema),
      responses: { 200: jsonContent(ProfileEnvelope, "Profil diperbarui"), ...errorResponses },
    }),
    async (c) => c.json({ data: await usersService.updateProfile(c.var.user.id, c.req.valid("json")) }, 200),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me/password",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonBody(ChangePasswordBodySchema),
      responses: { 200: jsonContent(OkSchema, "Password diganti"), ...errorResponses },
    }),
    async (c) => {
      const result = await usersService.changePassword(
        c.var.user.id,
        { ip: c.var.clientIp, userAgent: c.req.header("user-agent"), deviceId: c.var.session.deviceId },
        c.req.valid("json"),
      );
      setSessionCookie(c, result.sessionToken, Math.floor(sessionTtlMs() / 1000));
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/email-change",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonBody(EmailChangeBodySchema),
      responses: { 200: jsonContent(OkSchema, "Tautan konfirmasi dikirim ke email baru"), ...errorResponses },
    }),
    async (c) => {
      await usersService.requestEmailChange(c.var.user.id, c.req.valid("json"));
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/email-change/confirm",
      tags,
      request: jsonBody(TokenBodySchema),
      responses: { 200: jsonContent(OkSchema, "Email diganti"), ...errorResponses },
    }),
    async (c) => {
      await usersService.confirmEmailChange(c.req.valid("json").token);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/email-change/cancel",
      tags,
      request: jsonBody(TokenBodySchema),
      responses: { 200: jsonContent(OkSchema, "Perubahan email dibatalkan"), ...errorResponses },
    }),
    async (c) => {
      await usersService.cancelEmailChange(c.req.valid("json").token);
      clearSessionCookie(c);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/sessions",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(z.object({ data: z.array(SessionItemSchema) }), "Sesi aktif"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await usersService.listSessions(c.var.user.id, c.var.session.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/sessions/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: SessionIdParamSchema },
      responses: { 200: jsonContent(OkSchema, "Sesi dicabut"), ...errorResponses },
    }),
    async (c) => {
      await usersService.revokeSessionById(c.var.user.id, c.var.session.id, c.req.valid("param").id);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/sessions",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(z.object({ data: z.object({ revoked: z.number().int() }) }), "Sesi lain dicabut"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const revoked = await usersService.revokeOtherSessions(c.var.user.id, c.var.session.id);
      return c.json({ data: { revoked } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me/notification-preferences",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonBody(NotificationPreferencesBodySchema),
      responses: { 200: jsonContent(ProfileEnvelope, "Preferensi disimpan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        { data: await usersService.updateNotificationPreferences(c.var.user.id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/consents",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonBody(ConsentBodySchema),
      responses: { 200: jsonContent(dataEnvelope(MeSchema), "Persetujuan disimpan"), ...errorResponses },
    }),
    async (c) => {
      const user = await usersService.acceptConsents(c.var.user, c.req.valid("json"), c.var.clientIp);
      return c.json({ data: await buildMe(user) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/users/me/avatar",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: multipartRequestBody,
      responses: {
        200: jsonContent(ProfileEnvelope, "Avatar diperbarui"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const [file] = await readUploadFiles(c, 1);
      if (!file) throw new Error("upload missing");
      return c.json({ data: await usersService.setAvatar(c.var.user.id, file) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/avatar",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: { 200: jsonContent(ProfileEnvelope, "Avatar dihapus"), ...errorResponses },
    }),
    async (c) => c.json({ data: await usersService.removeAvatar(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me/vacation",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonBody(VacationBodySchema),
      responses: { 200: jsonContent(ProfileEnvelope, "Mode libur disimpan"), ...errorResponses },
    }),
    async (c) => {
      const body = c.req.valid("json");
      const input =
        body.starts_at && body.ends_at ? { starts_at: body.starts_at, ends_at: body.ends_at } : null;
      return c.json({ data: await usersService.setVacation(c.var.user.id, input) }, 200);
    },
  );
