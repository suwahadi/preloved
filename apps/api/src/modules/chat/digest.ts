import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { appLink } from "../../lib/app-url";
import { queueEmail } from "../../lib/email/service";
import { logger } from "../../lib/logger";
import { now } from "../../lib/time/clock";
import { notify } from "../notifications/service";
import { getSettings } from "../settings/service";

type DigestCandidate = {
  conversation_id: string;
  recipient_id: string;
  recipient_email: string;
  sender_name: string;
  product_title: string;
  unread: string | number;
};

export async function sendChatDigests(): Promise<number> {
  const settings = await getSettings();
  const at = now().toISOString();
  const candidates = (await db.execute(sql`
    with sides as (
      select c.id, c.product_id, c.last_digest_sent_at, c.buyer_id as recipient_id, c.seller_id as sender_id,
        c.buyer_last_read_at as last_read_at
      from conversations c
      where c.last_message_at > ${at}::timestamptz - interval '7 days'
      union all
      select c.id, c.product_id, c.last_digest_sent_at, c.seller_id, c.buyer_id, c.seller_last_read_at
      from conversations c
      where c.last_message_at > ${at}::timestamptz - interval '7 days'
    ),
    unread as (
      select s.*, count(m.id) as unread, min(m.created_at) as first_unread, max(m.created_at) as last_unread
      from sides s
      join messages m on m.conversation_id = s.id
        and m.sender_id = s.sender_id
        and m.created_at > coalesce(s.last_read_at, '-infinity'::timestamptz)
      group by s.id, s.product_id, s.last_digest_sent_at, s.recipient_id, s.sender_id, s.last_read_at
    )
    select u.id as conversation_id, u.recipient_id, r.email as recipient_email, snd.name as sender_name,
      p.title as product_title, u.unread
    from unread u
    join users r on r.id = u.recipient_id and r.status = 'active'
    join users snd on snd.id = u.sender_id
    join products p on p.id = u.product_id
    where u.first_unread <= ${at}::timestamptz - make_interval(mins => ${settings.chat_digest_delay_minutes}::int)
      and u.last_unread > coalesce(u.last_digest_sent_at, '-infinity'::timestamptz)
      and (u.last_digest_sent_at is null
        or u.last_digest_sent_at < ${at}::timestamptz - interval '1 hour')
    limit 500
  `)) as unknown as DigestCandidate[];

  let sent = 0;
  for (const candidate of candidates) {
    const claimed = await db.execute(sql`
      update conversations set last_digest_sent_at = ${at}::timestamptz
      where id = ${candidate.conversation_id}
        and (last_digest_sent_at is null
          or last_digest_sent_at < ${at}::timestamptz - interval '1 hour')
      returning id
    `);
    if (claimed.length === 0) continue;
    const count = Number(candidate.unread);
    try {
      await queueEmail({
        to: candidate.recipient_email,
        template: "chat_digest",
        userId: candidate.recipient_id,
        data: {
          product_title: candidate.product_title,
          count,
          sender_name: candidate.sender_name,
          url: appLink(`/inbox/${candidate.conversation_id}`),
        },
      });
      await notify([
        {
          userId: candidate.recipient_id,
          type: "chat",
          title: "Pesan belum dibaca",
          body: `${count} pesan dari ${candidate.sender_name} tentang ${candidate.product_title}.`,
          data: { url: `/inbox/${candidate.conversation_id}`, conversation_id: candidate.conversation_id },
        },
      ]);
      sent += 1;
    } catch (error) {
      logger.error("chat_digest_failed", {
        conversation_id: candidate.conversation_id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (sent > 0) logger.info("chat_digest_sent", { sent });
  return sent;
}
