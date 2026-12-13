import { SITE_LIMITS } from "@preloved/shared";
import { db } from "../../db/client";
import { mediaObjects } from "../../db/schema";
import { unprocessable } from "../../lib/errors";
import { welcomeImageKeyPrefix, welcomeImageUrl } from "../../lib/media/urls";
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
import type { SiteContactPatchBody, SiteInfo } from "./schemas";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

function present(values: repository.SiteValues): SiteInfo {
  const large = welcomeImageUrl(values.welcomeImageMediaId, "large");
  const medium = welcomeImageUrl(values.welcomeImageMediaId, "medium");
  return {
    support_whatsapp: values.supportWhatsapp,
    support_email: values.supportEmail,
    welcome_image: large && medium ? { large, medium } : null,
  };
}

export async function getSiteInfo(): Promise<SiteInfo> {
  return present(await repository.read());
}

export async function updateContact(actor: AdminActor, body: SiteContactPatchBody): Promise<SiteInfo> {
  const values = await db.transaction(async (tx) => {
    const current = await repository.lock(tx);
    const next: repository.SiteValues = {
      ...current,
      ...(body.support_whatsapp === undefined ? {} : { supportWhatsapp: body.support_whatsapp }),
      ...(body.support_email === undefined ? {} : { supportEmail: body.support_email }),
    };
    if (next.supportWhatsapp !== current.supportWhatsapp) {
      await repository.write(tx, repository.siteKeys.supportWhatsapp, next.supportWhatsapp, actor.adminId);
    }
    if (next.supportEmail !== current.supportEmail) {
      await repository.write(tx, repository.siteKeys.supportEmail, next.supportEmail, actor.adminId);
    }
    await writeAuditLog(
      {
        ...actor,
        action: "site.contact_update",
        targetType: "site",
        before: { support_whatsapp: current.supportWhatsapp, support_email: current.supportEmail },
        after: { support_whatsapp: next.supportWhatsapp, support_email: next.supportEmail },
      },
      tx,
    );
    return next;
  });
  return present(values);
}

export async function setWelcomeImage(actor: AdminActor, bytes: Uint8Array): Promise<SiteInfo> {
  enforceUploadRate(actor.adminId);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "hero",
    uploadedBy: actor.adminId,
    keyPrefix: welcomeImageKeyPrefix,
  });
  if (Math.min(media.width, media.height) < SITE_LIMITS.welcomeImageMinSide) {
    await discardStoredMedia(media);
    throw unprocessable("WELCOME_IMAGE_TOO_SMALL");
  }
  const { values, previous } = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const current = await repository.lock(tx);
      await tx.insert(mediaObjects).values(media);
      await repository.write(tx, repository.siteKeys.welcomeImage, media.id, actor.adminId);
      if (current.welcomeImageMediaId) await markMediaForDeletion(tx, [current.welcomeImageMediaId]);
      const next = { ...current, welcomeImageMediaId: media.id };
      await writeAuditLog(
        {
          ...actor,
          action: "site.welcome_image_update",
          targetType: "site",
          before: { welcome_image: present(current).welcome_image?.medium ?? null },
          after: { welcome_image: present(next).welcome_image?.medium ?? null },
        },
        tx,
      );
      return { values: next, previous: current.welcomeImageMediaId };
    }),
  );
  if (previous) await deleteMediaAfterCommit([previous]);
  return present(values);
}

export async function removeWelcomeImage(actor: AdminActor): Promise<SiteInfo> {
  const { values, previous } = await db.transaction(async (tx) => {
    const current = await repository.lock(tx);
    if (!current.welcomeImageMediaId) return { values: current, previous: null };
    await repository.write(tx, repository.siteKeys.welcomeImage, null, actor.adminId);
    await markMediaForDeletion(tx, [current.welcomeImageMediaId]);
    await writeAuditLog(
      {
        ...actor,
        action: "site.welcome_image_remove",
        targetType: "site",
        before: { welcome_image: present(current).welcome_image?.medium ?? null },
        after: { welcome_image: null },
      },
      tx,
    );
    return { values: { ...current, welcomeImageMediaId: null }, previous: current.welcomeImageMediaId };
  });
  if (previous) await deleteMediaAfterCommit([previous]);
  return present(values);
}
