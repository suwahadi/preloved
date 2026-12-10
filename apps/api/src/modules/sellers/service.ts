import type { SearchSort } from "@preloved/shared";
import { addDays, formatCityName, toWibIso, toWibIsoOrNull } from "@preloved/shared";
import { AppError, notFound } from "../../lib/errors";
import { avatarUrl } from "../../lib/media/urls";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { sellerOnVacation } from "../products/cards";
import { search } from "../search/service";
import * as repository from "./repository";
import type { SellerProfile, SellerReview } from "./schemas";

async function loadSeller(username: string): Promise<repository.SellerRow> {
  const seller = await repository.findActiveSeller(username, addDays(now(), -90));
  if (!seller) throw notFound("Penjual tidak ditemukan.");
  return seller;
}

export async function getSellerProfile(username: string, viewer: SessionUser | null): Promise<SellerProfile> {
  const seller = await loadSeller(username);
  const onVacation = sellerOnVacation(seller.vacation_starts_at, seller.vacation_ends_at);
  return {
    id: seller.id,
    username: seller.username,
    name: seller.name,
    bio: seller.bio,
    avatar_url: avatarUrl(seller.id, seller.avatar_media_id),
    on_vacation: onVacation,
    vacation_ends_at: onVacation ? toWibIsoOrNull(seller.vacation_ends_at) : null,
    follower_count: seller.follower_count,
    active_listing_count: seller.active_listing_count,
    sold_count: seller.sold_count,
    rating_average: seller.rating_average ? Math.round(Number(seller.rating_average) * 10) / 10 : null,
    rating_count: seller.rating_count,
    cancellations_90d: seller.cancellations_90d,
    city:
      seller.city_name && seller.city_type
        ? formatCityName({ name: seller.city_name, type: seller.city_type })
        : null,
    joined_at: toWibIso(seller.created_at),
    is_following: viewer ? await repository.isFollowing(viewer.id, seller.id) : false,
    is_self: viewer?.id === seller.id,
  };
}

export async function sellerProducts(
  username: string,
  query: { sort?: SearchSort | undefined; page: number; limit: number },
  viewer: SessionUser | null,
) {
  const seller = await loadSeller(username);
  return search(
    {
      seller: seller.username,
      brand: [],
      gender: [],
      style: [],
      size: [],
      color: [],
      condition: [],
      sort: query.sort ?? "newest",
      page: query.page,
      limit: query.limit,
    },
    viewer?.id ?? null,
  );
}

export async function sellerReviews(
  username: string,
  page: number,
  limit: number,
): Promise<{ data: SellerReview[]; meta: ReturnType<typeof offsetMeta> }> {
  const seller = await loadSeller(username);
  const { rows, total } = await repository.listVisibleReviews(seller.id, limit, (page - 1) * limit);
  return {
    data: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      comment: row.comment,
      reviewer_name: row.reviewer_name,
      product_title: row.product_title,
      created_at: toWibIso(row.created_at),
    })),
    meta: offsetMeta(page, limit, total),
  };
}

export async function followSeller(
  username: string,
  user: SessionUser,
): Promise<{ following: boolean; follower_count: number }> {
  const seller = await loadSeller(username);
  if (seller.id === user.id) throw new AppError("CANNOT_FOLLOW_SELF", 422);
  await repository.follow(user.id, seller.id);
  return { following: true, follower_count: await repository.followerCount(seller.id) };
}

export async function unfollowSeller(
  username: string,
  user: SessionUser,
): Promise<{ following: boolean; follower_count: number }> {
  const seller = await loadSeller(username);
  await repository.unfollow(user.id, seller.id);
  return { following: false, follower_count: await repository.followerCount(seller.id) };
}
