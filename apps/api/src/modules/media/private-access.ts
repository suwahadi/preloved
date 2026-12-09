import type { MediaVariant } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { notFound } from "../../lib/errors";
import { getStorage } from "../../lib/storage";
import type { SessionUser } from "../../types";
import { writeAuditLog } from "../admin/audit";

type PrivateMediaRow = {
  id: string;
  purpose: string;
  key_prefix: string;
  uploaded_by: string | null;
  conversation_id: string | null;
  buyer_id: string | null;
  seller_id: string | null;
  dispute_buyer_id: string | null;
  dispute_seller_id: string | null;
  withdrawal_user_id: string | null;
};

async function findPrivateMedia(mediaId: string): Promise<PrivateMediaRow | undefined> {
  const rows = (await db.execute(sql`
    select mo.id, mo.purpose, mo.key_prefix, mo.uploaded_by,
      c.id as conversation_id, c.buyer_id, c.seller_id,
      dord.buyer_id as dispute_buyer_id, dord.seller_id as dispute_seller_id,
      w.user_id as withdrawal_user_id
    from media_objects mo
    left join message_attachments ma on ma.media_id = mo.id
    left join messages m on m.id = ma.message_id
    left join conversations c on c.id = m.conversation_id
    left join dispute_attachments da on da.media_id = mo.id
    left join dispute_messages dm on dm.id = da.dispute_message_id
    left join disputes d on d.id = dm.dispute_id
    left join orders dord on dord.id = d.order_id
    left join withdrawals w on w.proof_media_id = mo.id
    where mo.id = ${mediaId} and mo.bucket = 'private' and mo.status = 'active'
  `)) as unknown as PrivateMediaRow[];
  return rows[0];
}

async function conversationIsReviewable(conversationId: string): Promise<boolean> {
  const rows = await db.execute(sql`
    select 1 from reports r
    join messages m on m.id = r.target_id
    where r.target_type = 'message' and m.conversation_id = ${conversationId}
    union all
    select 1 from conversations c
    join orders o on o.product_id = c.product_id and o.buyer_id = c.buyer_id
    join disputes d on d.order_id = o.id
    where c.id = ${conversationId}
    limit 1
  `);
  return rows.length > 0;
}

export type AccessAudit = { ipAddress: string; userAgent: string | null };

export async function authorizePrivateMedia(
  user: SessionUser,
  mediaId: string,
  audit: AccessAudit,
): Promise<PrivateMediaRow> {
  const media = await findPrivateMedia(mediaId);
  if (!media) throw notFound();
  if (media.purpose === "chat") {
    if (media.buyer_id === user.id || media.seller_id === user.id) return media;
    if (
      user.role === "admin" &&
      media.conversation_id &&
      (await conversationIsReviewable(media.conversation_id))
    ) {
      await writeAuditLog({
        adminId: user.id,
        action: "media.private_view",
        targetType: "media",
        targetId: media.id,
        after: { purpose: media.purpose, conversation_id: media.conversation_id },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
      });
      return media;
    }
    throw notFound();
  }
  if (media.uploaded_by === user.id) return media;
  if (
    media.purpose === "dispute" &&
    (media.dispute_buyer_id === user.id || media.dispute_seller_id === user.id)
  ) {
    return media;
  }
  if (media.purpose === "withdrawal_proof" && media.withdrawal_user_id === user.id) return media;
  if (user.role === "admin") {
    await writeAuditLog({
      adminId: user.id,
      action: "media.private_view",
      targetType: "media",
      targetId: media.id,
      after: { purpose: media.purpose },
      ipAddress: audit.ipAddress,
      userAgent: audit.userAgent,
    });
    return media;
  }
  throw notFound();
}

export async function openPrivateVariant(
  media: PrivateMediaRow,
  variant: MediaVariant,
): Promise<ReadableStream<Uint8Array>> {
  const prefix = media.key_prefix.replace(/^\/+|\/+$/g, "");
  const stream = await getStorage().getObjectStream("private", `${prefix}/${variant}.webp`);
  if (!stream) throw notFound();
  return stream;
}
