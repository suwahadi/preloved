import { addHours, formatDateTimeWib, formatRupiah } from "@preloved/shared";
import { and, count, eq, gt, inArray, lte } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { priceOffers, users } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { queueEmail } from "../../lib/email/service";
import { AppError, fieldError, notFound } from "../../lib/errors";
import { publishEvent } from "../../lib/events/hub";
import { jobs } from "../../lib/jobs/queue";
import { logger } from "../../lib/logger";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import * as blocks from "../blocks/repository";
import { checkOfferAmount } from "../chat/offer-rules";
import { presentOffer } from "../chat/presenter";
import * as chatRepository from "../chat/repository";
import { findChatProduct, publishMessages } from "../chat/service";
import { notify } from "../notifications/service";
import { sellerOnVacation } from "../products/cards";
import { getSettings, type PlatformSettings } from "../settings/service";
import type { OfferResult, RespondOfferBody } from "./schemas";

const DAY_MS = 24 * 60 * 60_000;
const NEW_OFFERS_PER_DAY = 3;
const REMINDER_BEFORE_HOURS = 3;

type OfferRow = chatRepository.OfferRow;
type Participants = { id: string; buyer_id: string; seller_id: string };

type OfferEffects = {
  conversation: Participants;
  offerIds: string[];
  messages: chatRepository.MessageRow[];
  notice?: { userId: string; title: string; body: string };
};

function participants(offer: OfferRow): Participants {
  return { id: offer.conversationId, buyer_id: offer.buyerId, seller_id: offer.sellerId };
}

function assertAmount(
  amount: number,
  price: number,
  settings: PlatformSettings,
  minOfferPrice: number | null,
) {
  const result = checkOfferAmount(amount, price, settings.min_offer_percent, minOfferPrice);
  if (result === "too_high") throw new AppError("OFFER_TOO_HIGH", 422);
  if (result === "too_low") throw new AppError("OFFER_TOO_LOW", 422);
}

async function scheduleOfferJobs(offer: OfferRow): Promise<void> {
  try {
    if (offer.status === "pending") {
      await jobs().send(
        "offer.expire",
        { offer_id: offer.id },
        { startAfter: offer.expiresAt, singletonKey: `offer-expire-${offer.id}` },
      );
    }
    if (offer.status === "accepted") {
      await jobs().send(
        "offer.accepted-expire",
        { offer_id: offer.id },
        { startAfter: offer.expiresAt, singletonKey: `offer-accepted-expire-${offer.id}` },
      );
      const remindAt = addHours(offer.expiresAt, -REMINDER_BEFORE_HOURS);
      if (remindAt.getTime() > now().getTime()) {
        await jobs().send(
          "offer.accepted-expiring-reminder",
          { offer_id: offer.id },
          { startAfter: remindAt, singletonKey: `offer-reminder-${offer.id}` },
        );
      }
    }
  } catch (error) {
    logger.error("offer_job_schedule_failed", {
      offer_id: offer.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function emailUser(userId: string, subject: string, body: string, conversationId: string) {
  const [user] = await db
    .select({ email: users.email, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (user?.status !== "active") return;
  await queueEmail({
    to: user.email,
    template: "offer_event",
    userId,
    data: { subject, body, url: appLink(`/inbox/${conversationId}`) },
  });
}

async function applyEffects(effects: OfferEffects): Promise<void> {
  const settings = await getSettings();
  const offers = await chatRepository.offersByIds(effects.offerIds);
  for (const userId of [effects.conversation.buyer_id, effects.conversation.seller_id]) {
    for (const offer of offers) {
      publishEvent([userId], "offer.updated", {
        conversation_id: effects.conversation.id,
        offer: presentOffer(offer, userId, settings.max_counter_rounds),
      });
    }
  }
  if (effects.messages.length > 0) await publishMessages(effects.conversation, effects.messages);
  if (effects.notice) {
    await notify([
      {
        userId: effects.notice.userId,
        type: "offer",
        title: effects.notice.title,
        body: effects.notice.body,
        data: { url: `/inbox/${effects.conversation.id}`, conversation_id: effects.conversation.id },
      },
    ]);
    try {
      await emailUser(
        effects.notice.userId,
        effects.notice.title,
        effects.notice.body,
        effects.conversation.id,
      );
    } catch (error) {
      logger.error("offer_email_failed", { error: error instanceof Error ? error.message : String(error) });
    }
  }
  for (const offer of offers) await scheduleOfferJobs(offer);
}

async function lockOffer(tx: Transaction, offerId: string): Promise<OfferRow | undefined> {
  const [offer] = await tx
    .select()
    .from(priceOffers)
    .where(eq(priceOffers.id, offerId))
    .for("update")
    .limit(1);
  return offer;
}

export async function createOffer(
  user: SessionUser,
  productId: string,
  amount: number,
): Promise<OfferResult> {
  const product = await findChatProduct(productId);
  if (!product) throw notFound();
  if (product.seller_id === user.id) throw new AppError("OFFER_NOT_ALLOWED", 422);
  if (product.status !== "active" || !product.is_negotiable) throw new AppError("OFFER_NOT_ALLOWED", 422);
  if (product.seller_status !== "active") throw new AppError("SELLER_SUSPENDED", 409);
  if (sellerOnVacation(product.vacation_starts_at, product.vacation_ends_at)) {
    throw new AppError("SELLER_ON_VACATION", 409);
  }
  if (await blocks.isBlockedBetween(user.id, product.seller_id)) throw new AppError("USER_BLOCKED", 403);
  const settings = await getSettings();
  const price = Number(product.price);
  const minOfferPrice = product.min_offer_price === null ? null : Number(product.min_offer_price);
  assertAmount(amount, price, settings, minOfferPrice);
  enforceRateLimit("offer-create", user.id, 10, HOUR);

  const at = now();
  let result: { offer: OfferRow; message: chatRepository.MessageRow; conversationId: string };
  try {
    result = await db.transaction(async (tx) => {
      const conversation = await chatRepository.findOrCreateConversation(
        tx,
        product.id,
        user.id,
        product.seller_id,
      );
      await chatRepository.lockConversation(tx, conversation.id);
      const [recent] = await tx
        .select({ value: count() })
        .from(priceOffers)
        .where(
          and(
            eq(priceOffers.buyerId, user.id),
            eq(priceOffers.productId, product.id),
            eq(priceOffers.offeredBy, user.id),
            eq(priceOffers.counterRound, 0),
            gt(priceOffers.createdAt, new Date(at.getTime() - DAY_MS)),
          ),
        );
      if ((recent?.value ?? 0) >= NEW_OFFERS_PER_DAY) throw new AppError("OFFER_LIMIT_REACHED", 429);
      const [pending] = await tx
        .select({ id: priceOffers.id, expiresAt: priceOffers.expiresAt })
        .from(priceOffers)
        .where(and(eq(priceOffers.conversationId, conversation.id), eq(priceOffers.status, "pending")))
        .limit(1);
      if (pending) {
        if (pending.expiresAt.getTime() > at.getTime()) throw new AppError("OFFER_PENDING_EXISTS", 409);
        await tx.update(priceOffers).set({ status: "expired" }).where(eq(priceOffers.id, pending.id));
      }
      const [offer] = await tx
        .insert(priceOffers)
        .values({
          conversationId: conversation.id,
          productId: product.id,
          buyerId: user.id,
          sellerId: product.seller_id,
          offeredBy: user.id,
          counterRound: 0,
          amount,
          status: "pending",
          expiresAt: addHours(at, settings.offer_expiry_hours),
          createdAt: at,
        })
        .returning();
      if (!offer) throw new Error("offer insert failed");
      const message = await chatRepository.insertMessage(tx, {
        conversationId: conversation.id,
        senderId: user.id,
        type: "offer",
        offerId: offer.id,
        preview: `Menawar ${formatRupiah(amount)}`,
        at,
      });
      return { offer, message, conversationId: conversation.id };
    });
  } catch (error) {
    if (isUniqueViolation(error, "price_offers_one_pending_per_conversation")) {
      throw new AppError("OFFER_PENDING_EXISTS", 409);
    }
    throw error;
  }

  await applyEffects({
    conversation: participants(result.offer),
    offerIds: [result.offer.id],
    messages: [result.message],
    notice: {
      userId: product.seller_id,
      title: "Tawaran baru",
      body: `${user.name} menawar ${product.title} seharga ${formatRupiah(amount)}.`,
    },
  });
  return {
    conversation_id: result.conversationId,
    offer: presentOffer(result.offer, user.id, settings.max_counter_rounds),
  };
}

export async function respondOffer(
  user: SessionUser,
  offerId: string,
  body: RespondOfferBody,
): Promise<OfferResult> {
  const settings = await getSettings();
  const [current] = await db.select().from(priceOffers).where(eq(priceOffers.id, offerId)).limit(1);
  if (!current || (current.buyerId !== user.id && current.sellerId !== user.id)) throw notFound();
  if (current.offeredBy === user.id) throw new AppError("FORBIDDEN", 403);
  if (current.status === "pending" && current.expiresAt.getTime() <= now().getTime()) {
    await expirePendingOffer(current.id);
    throw new AppError("OFFER_EXPIRED", 409);
  }
  if (current.status !== "pending") throw new AppError("INVALID_STATE_TRANSITION", 409);
  if (await blocks.isBlockedBetween(current.buyerId, current.sellerId))
    throw new AppError("USER_BLOCKED", 403);
  const product = await findChatProduct(current.productId);
  if (!product) throw notFound();
  if (body.action !== "reject" && product.status !== "active") {
    throw new AppError("PRODUCT_NOT_AVAILABLE", 409);
  }
  const isSeller = user.id === current.sellerId;
  const counterpartId = isSeller ? current.buyerId : current.sellerId;
  const price = Number(product.price);
  const minOfferPrice = product.min_offer_price === null ? null : Number(product.min_offer_price);
  if (body.action === "counter") {
    const amount = body.amount ?? 0;
    if (current.counterRound >= settings.max_counter_rounds) throw new AppError("OFFER_COUNTER_LIMIT", 422);
    assertAmount(amount, price, settings, minOfferPrice);
    if (amount === current.amount) {
      throw fieldError("amount", "Nominal sama dengan tawaran saat ini. Pilih terima jika setuju.");
    }
  }

  const at = now();
  const outcome = await db.transaction(async (tx) => {
    const offer = await lockOffer(tx, current.id);
    if (offer?.status !== "pending" || offer.expiresAt.getTime() <= at.getTime()) {
      throw new AppError("INVALID_STATE_TRANSITION", 409);
    }
    await chatRepository.lockConversation(tx, offer.conversationId);
    if (body.action === "reject") {
      await tx
        .update(priceOffers)
        .set({ status: "rejected", respondedAt: at })
        .where(eq(priceOffers.id, offer.id));
      const message = await chatRepository.insertMessage(tx, {
        conversationId: offer.conversationId,
        senderId: null,
        type: "system",
        body: `Tawaran ${formatRupiah(offer.amount)} ditolak.`,
        offerId: offer.id,
        preview: `Tawaran ${formatRupiah(offer.amount)} ditolak`,
        at,
      });
      return { offerIds: [offer.id], messages: [message], resultId: offer.id };
    }
    if (body.action === "accept") {
      const expiresAt = addHours(at, settings.accepted_offer_valid_hours);
      await tx
        .update(priceOffers)
        .set({ status: "accepted", respondedAt: at, expiresAt })
        .where(eq(priceOffers.id, offer.id));
      const message = await chatRepository.insertMessage(tx, {
        conversationId: offer.conversationId,
        senderId: null,
        type: "system",
        body: `Tawaran ${formatRupiah(offer.amount)} diterima. Pembeli bisa checkout dengan harga ini sampai ${formatDateTimeWib(expiresAt)}.`,
        offerId: offer.id,
        preview: `Tawaran ${formatRupiah(offer.amount)} diterima`,
        at,
      });
      return { offerIds: [offer.id], messages: [message], resultId: offer.id };
    }
    const amount = body.amount ?? 0;
    await tx
      .update(priceOffers)
      .set({ status: "countered", respondedAt: at })
      .where(eq(priceOffers.id, offer.id));
    const [counter] = await tx
      .insert(priceOffers)
      .values({
        conversationId: offer.conversationId,
        productId: offer.productId,
        buyerId: offer.buyerId,
        sellerId: offer.sellerId,
        offeredBy: user.id,
        parentOfferId: offer.id,
        counterRound: offer.counterRound + 1,
        amount,
        status: "pending",
        expiresAt: addHours(at, settings.offer_expiry_hours),
        createdAt: at,
      })
      .returning();
    if (!counter) throw new Error("counter insert failed");
    const message = await chatRepository.insertMessage(tx, {
      conversationId: offer.conversationId,
      senderId: user.id,
      type: "offer",
      offerId: counter.id,
      preview: `Tawaran balik ${formatRupiah(amount)}`,
      at,
    });
    return { offerIds: [offer.id, counter.id], messages: [message], resultId: counter.id };
  });

  const notices = {
    accept: {
      title: "Tawaran diterima",
      body: `Tawaran ${formatRupiah(current.amount)} untuk ${product.title} diterima.`,
    },
    reject: {
      title: "Tawaran ditolak",
      body: `Tawaran ${formatRupiah(current.amount)} untuk ${product.title} ditolak.`,
    },
    counter: {
      title: "Tawaran balik",
      body: `Ada tawaran balik ${formatRupiah(body.amount ?? 0)} untuk ${product.title}.`,
    },
  };
  await applyEffects({
    conversation: participants(current),
    offerIds: outcome.offerIds,
    messages: outcome.messages,
    notice: { userId: counterpartId, ...notices[body.action] },
  });
  const [result] = await chatRepository.offersByIds([outcome.resultId]);
  if (!result) throw notFound();
  return {
    conversation_id: current.conversationId,
    offer: presentOffer(result, user.id, settings.max_counter_rounds),
  };
}

async function expireOffer(offerId: string, status: "pending" | "accepted"): Promise<void> {
  const at = now();
  const outcome = await db.transaction(async (tx) => {
    const offer = await lockOffer(tx, offerId);
    if (!offer || offer.status !== status || offer.expiresAt.getTime() > at.getTime()) return null;
    await tx.update(priceOffers).set({ status: "expired" }).where(eq(priceOffers.id, offer.id));
    const message = await chatRepository.insertMessage(tx, {
      conversationId: offer.conversationId,
      senderId: null,
      type: "system",
      body:
        status === "pending"
          ? `Tawaran ${formatRupiah(offer.amount)} kedaluwarsa karena tidak dijawab.`
          : `Batas checkout dengan harga ${formatRupiah(offer.amount)} sudah lewat.`,
      offerId: offer.id,
      preview: "Tawaran kedaluwarsa",
      at,
    });
    return { offer, message };
  });
  if (!outcome) return;
  await applyEffects({
    conversation: participants(outcome.offer),
    offerIds: [outcome.offer.id],
    messages: [outcome.message],
    notice:
      status === "pending"
        ? {
            userId: outcome.offer.offeredBy,
            title: "Tawaran kedaluwarsa",
            body: `Tawaran ${formatRupiah(outcome.offer.amount)} kedaluwarsa karena tidak dijawab.`,
          }
        : undefined,
  });
}

export async function expirePendingOffer(offerId: string): Promise<void> {
  await expireOffer(offerId, "pending");
}

export async function expireAcceptedOffer(offerId: string): Promise<void> {
  await expireOffer(offerId, "accepted");
}

export async function remindAcceptedOffer(offerId: string): Promise<void> {
  const [offer] = await db.select().from(priceOffers).where(eq(priceOffers.id, offerId)).limit(1);
  if (offer?.status !== "accepted" || offer.expiresAt.getTime() <= now().getTime()) return;
  const title = "Tawaran diterima segera berakhir";
  const body = `Harga ${formatRupiah(offer.amount)} berlaku sampai ${formatDateTimeWib(offer.expiresAt)}. Segera checkout.`;
  await notify([
    {
      userId: offer.buyerId,
      type: "offer",
      title,
      body,
      data: { url: `/inbox/${offer.conversationId}`, conversation_id: offer.conversationId },
    },
  ]);
  await emailUser(offer.buyerId, title, body, offer.conversationId);
}

export async function sweepExpiredOffers(): Promise<number> {
  const due = await db
    .select({ id: priceOffers.id, status: priceOffers.status })
    .from(priceOffers)
    .where(and(inArray(priceOffers.status, ["pending", "accepted"]), lte(priceOffers.expiresAt, now())))
    .limit(500);
  for (const offer of due) {
    if (offer.status === "pending") await expirePendingOffer(offer.id);
    else await expireAcceptedOffer(offer.id);
  }
  return due.length;
}

function offerIdFrom(data: Record<string, unknown>): string | null {
  return typeof data.offer_id === "string" ? data.offer_id : null;
}

export async function handleOfferExpireJob(data: Record<string, unknown>): Promise<void> {
  const id = offerIdFrom(data);
  if (id) await expirePendingOffer(id);
}

export async function handleAcceptedExpireJob(data: Record<string, unknown>): Promise<void> {
  const id = offerIdFrom(data);
  if (id) await expireAcceptedOffer(id);
}

export async function handleAcceptedReminderJob(data: Record<string, unknown>): Promise<void> {
  const id = offerIdFrom(data);
  if (id) await remindAcceptedOffer(id);
}
