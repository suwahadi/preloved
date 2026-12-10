import { HERO_SLIDE_LIMITS, toWibIso } from "@preloved/shared";
import { db, type Transaction } from "../../db/client";
import { mediaObjects } from "../../db/schema";
import { conflict, fieldError, notFound, unprocessable } from "../../lib/errors";
import { heroImageKeyPrefix, heroImageUrl } from "../../lib/media/urls";
import { writeAuditLog } from "../admin/audit";
import {
  deleteMediaAfterCommit,
  discardStoredMedia,
  enforceUploadRate,
  markMediaForDeletion,
  storeImage,
  withStoredMedia,
} from "../media/service";
import * as repository from "./repository";
import type { AdminHeroSlide, HeroSlide, HeroSlideCreateBody, HeroSlidePatchBody } from "./schemas";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

function presentAdmin(row: repository.HeroSlideRow): AdminHeroSlide {
  return {
    id: row.id,
    heading: row.heading,
    body: row.body,
    button_label: row.buttonLabel,
    button_href: row.buttonHref,
    is_active: row.isActive,
    sort_order: row.sortOrder,
    image_url: heroImageUrl(row.id, row.imageMediaId, "medium"),
    created_at: toWibIso(row.createdAt),
    updated_at: toWibIso(row.updatedAt),
  };
}

function presentPublic(row: repository.HeroSlideRow): HeroSlide | null {
  const large = heroImageUrl(row.id, row.imageMediaId, "large");
  const medium = heroImageUrl(row.id, row.imageMediaId, "medium");
  if (!large || !medium) return null;
  return {
    id: row.id,
    heading: row.heading,
    body: row.body,
    button_label: row.buttonLabel,
    button_href: row.buttonHref,
    image: { large, medium },
  };
}

function assertButtonPair(label: string | null, href: string | null): void {
  if ((label === null) === (href === null)) return;
  throw fieldError(
    label === null ? "button_label" : "button_href",
    "Isi label dan link tombol bersama, atau kosongkan keduanya.",
  );
}

async function assertActiveRoom(tx: Transaction): Promise<void> {
  const active = await repository.lockActiveSet(tx);
  if (active >= HERO_SLIDE_LIMITS.maxActive) throw conflict("HERO_SLIDE_LIMIT");
}

async function audit(
  tx: Transaction,
  actor: AdminActor,
  verb: "create" | "update" | "delete",
  id: string,
  values: { before?: unknown; after?: unknown },
): Promise<void> {
  await writeAuditLog(
    { ...actor, action: `hero_slide.${verb}`, targetType: "hero_slide", targetId: id, ...values },
    tx,
  );
}

export async function listSlides(): Promise<AdminHeroSlide[]> {
  return (await repository.listAll()).map(presentAdmin);
}

export async function listPublicSlides(): Promise<HeroSlide[]> {
  return (await repository.listPublic()).flatMap((row) => {
    const slide = presentPublic(row);
    return slide ? [slide] : [];
  });
}

export async function createSlide(actor: AdminActor, body: HeroSlideCreateBody): Promise<AdminHeroSlide> {
  const label = body.button_label ?? null;
  const href = body.button_href ?? null;
  assertButtonPair(label, href);
  const row = await db.transaction(async (tx) => {
    if (body.is_active) await assertActiveRoom(tx);
    const inserted = await repository.insert(tx, {
      heading: body.heading,
      body: body.body ?? null,
      buttonLabel: label,
      buttonHref: href,
      isActive: body.is_active,
      sortOrder: body.sort_order,
    });
    await audit(tx, actor, "create", inserted.id, { after: presentAdmin(inserted) });
    return inserted;
  });
  return presentAdmin(row);
}

export async function updateSlide(
  actor: AdminActor,
  id: string,
  body: HeroSlidePatchBody,
): Promise<AdminHeroSlide> {
  const row = await db.transaction(async (tx) => {
    const current = await repository.lock(tx, id);
    if (!current) throw notFound();
    const label = body.button_label === undefined ? current.buttonLabel : body.button_label;
    const href = body.button_href === undefined ? current.buttonHref : body.button_href;
    assertButtonPair(label, href);
    if (body.is_active === true && !current.isActive) await assertActiveRoom(tx);
    const updated = await repository.update(tx, id, {
      ...(body.heading === undefined ? {} : { heading: body.heading }),
      ...(body.body === undefined ? {} : { body: body.body }),
      buttonLabel: label,
      buttonHref: href,
      ...(body.is_active === undefined ? {} : { isActive: body.is_active }),
      ...(body.sort_order === undefined ? {} : { sortOrder: body.sort_order }),
    });
    if (!updated) throw notFound();
    await audit(tx, actor, "update", id, { before: presentAdmin(current), after: presentAdmin(updated) });
    return updated;
  });
  return presentAdmin(row);
}

export async function deleteSlide(actor: AdminActor, id: string): Promise<void> {
  const previous = await db.transaction(async (tx) => {
    const current = await repository.lock(tx, id);
    if (!current) throw notFound();
    await repository.remove(tx, id);
    if (current.imageMediaId) await markMediaForDeletion(tx, [current.imageMediaId]);
    await audit(tx, actor, "delete", id, { before: presentAdmin(current) });
    return current.imageMediaId;
  });
  if (previous) await deleteMediaAfterCommit([previous]);
}

export async function setSlideImage(
  actor: AdminActor,
  id: string,
  bytes: Uint8Array,
): Promise<AdminHeroSlide> {
  if (!(await repository.find(id))) throw notFound();
  enforceUploadRate(actor.adminId);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "hero",
    uploadedBy: actor.adminId,
    keyPrefix: (mediaId) => heroImageKeyPrefix(id, mediaId),
  });
  if (media.width < HERO_SLIDE_LIMITS.imageMinWidth || media.width <= media.height) {
    await discardStoredMedia(media);
    throw unprocessable("HERO_IMAGE_TOO_SMALL");
  }
  const { row, previous } = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const current = await repository.lock(tx, id);
      if (!current) throw notFound();
      await tx.insert(mediaObjects).values(media);
      const updated = await repository.update(tx, id, { imageMediaId: media.id });
      if (!updated) throw notFound();
      if (current.imageMediaId) await markMediaForDeletion(tx, [current.imageMediaId]);
      await audit(tx, actor, "update", id, {
        before: { image_url: presentAdmin(current).image_url },
        after: { image_url: presentAdmin(updated).image_url },
      });
      return { row: updated, previous: current.imageMediaId };
    }),
  );
  if (previous) await deleteMediaAfterCommit([previous]);
  return presentAdmin(row);
}
