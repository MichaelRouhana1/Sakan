import { promotionLock, stopListingPromotions } from '../promotions/promotions.service.js';
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { userPushTokens, users } from "../../db/schema/index.js";
export class UsersRepository {
  async findById(id: string) {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ?? null;
  }

  async findByEmail(email: string) {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return row ?? null;
  }

  async findByPhone(phone: string) {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.phone, phone))
      .limit(1);
    return row ?? null;
  }

  async findByClerkId(clerkId: string) {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkId))
      .limit(1);
    return row ?? null;
  }

  async provisionFromClerk(input: {
    clerkId: string;
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  }) {
    let user = await this.findByClerkId(input.clerkId);
    if (user) {
      return user;
    }

    if (input.email) {
      user = await this.findByEmail(input.email);
      if (user) {
        const [updated] = await db
          .update(users)
          .set({ clerkId: input.clerkId, updatedAt: new Date() })
          .where(eq(users.id, user.id))
          .returning();
        return updated ?? user;
      }
    }

    const [row] = await db
      .insert(users)
      .values({
        clerkId: input.clerkId,
        email: input.email || null,
        firstName: input.firstName || null,
        lastName: input.lastName || null,
        role: "renter",
        postCredits: 0,
        emailVerifiedAt: input.email ? new Date() : null,
      })
      .returning();

    return row;
  }

  async updateRole(id: string, role: "renter" | "poster") {
    const existing = await this.findById(id);
    if (!existing) return null;

    const postCredits =
      role === "poster" && existing.postCredits < 1
        ? 1
        : existing.postCredits;
    const freeCreditClaimed =
      role === "poster" ? true : existing.freeCreditClaimed;

    const [row] = await db
      .update(users)
      .set({
        role,
        postCredits,
        freeCreditClaimed,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async setCampus(id: string, campusId: string) {
    const [row] = await db
      .update(users)
      .set({ campusId, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async setGender(id: string, gender: "male" | "female") {
    const [row] = await db
      .update(users)
      .set({ gender, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async syncIdentity(
    id: string,
    input: {
      firstName?: string | null;
      lastName?: string | null;
      email?: string | null;
      phone?: string | null;
    },
  ) {
    const [row] = await db
      .update(users)
      .set({
        firstName: input.firstName || null,
        lastName: input.lastName || null,
        email: input.email || null,
        phone: input.phone || null,
        emailVerifiedAt: input.email ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async debitPostCredit(id: string) {
    const [row] = await db
      .update(users)
      .set({
        postCredits: sql`GREATEST(${users.postCredits} - 1, 0)`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async bumpFreeSlotPublish(id: string, monthKey: string) {
    const existing = await this.findById(id);
    if (!existing) return null;
    const next =
      existing.freeSlotPublishesMonthKey === monthKey
        ? existing.freeSlotPublishesMonth + 1
        : 1;
    const [row] = await db
      .update(users)
      .set({
        freeSlotPublishesMonthKey: monthKey,
        freeSlotPublishesMonth: next,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }

  async setAccountStatus(
    id: string,
    accountStatus: "active" | "restricted" | "banned",
  ) {
    return db.transaction(async tx => {
      await promotionLock(tx);
      const [row] = await tx.update(users).set({ accountStatus, updatedAt: new Date() }).where(eq(users.id, id)).returning();
      if (accountStatus !== 'active') {
        const owned = await tx.execute(sql`SELECT id FROM listings WHERE poster_id=${id}::uuid`);
        for (const listing of owned) await stopListingPromotions(tx, String(listing.id), 'account_restricted');
        await tx
          .update(userPushTokens)
          .set({ active: false, updatedAt: new Date() })
          .where(eq(userPushTokens.userId, id));
      }
      return row ?? null;
    });
  }

  async updateNotificationPreferences(
    id: string,
    patch: {
      expiryPushEnabled?: boolean;
      expiryEmailEnabled?: boolean;
      savedPriceDropPushEnabled?: boolean;
      savedAvailabilityPushEnabled?: boolean;
      campusDigestPushEnabled?: boolean;
    },
  ) {
    const [row] = await db
      .update(users)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        expiryPushEnabled: users.expiryPushEnabled,
        expiryEmailEnabled: users.expiryEmailEnabled,
        savedPriceDropPushEnabled: users.savedPriceDropPushEnabled,
        savedAvailabilityPushEnabled: users.savedAvailabilityPushEnabled,
        campusDigestPushEnabled: users.campusDigestPushEnabled,
      });
    return row ?? null;
  }

  async upsertPushToken(
    userId: string,
    input: { token: string; platform: "ios" | "android" },
  ) {
    const now = new Date();
    const [row] = await db
      .insert(userPushTokens)
      .values({ userId, token: input.token, platform: input.platform })
      .onConflictDoUpdate({
        target: userPushTokens.token,
        set: {
          userId,
          platform: input.platform,
          active: true,
          lastSeenAt: now,
          updatedAt: now,
        },
      })
      .returning();
    return row;
  }

  async deactivatePushToken(userId: string, token: string) {
    const [row] = await db
      .update(userPushTokens)
      .set({ active: false, updatedAt: new Date() })
      .where(
        and(
          eq(userPushTokens.userId, userId),
          eq(userPushTokens.token, token),
        ),
      )
      .returning({ id: userPushTokens.id });
    return row ?? null;
  }

  async deactivateAllPushTokens(userId: string) {
    return db
      .update(userPushTokens)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(userPushTokens.userId, userId))
      .returning({ id: userPushTokens.id });
  }
}

export const usersRepository = new UsersRepository();
