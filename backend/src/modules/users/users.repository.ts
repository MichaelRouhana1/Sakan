import { promotionLock, stopListingPromotions } from '../promotions/promotions.service.js';
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { userAreaAlerts, userPushTokens, users } from "../../db/schema/index.js";

export type UserAreaAlertRow = {
  id: string;
  locationId: string;
  canonicalArea: string;
  nameEn: string;
  nameAr: string;
  contextEn: string;
  contextAr: string;
  createdAt: string;
};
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
      return { user, created: false };
    }

    if (input.email) {
      user = await this.findByEmail(input.email);
      if (user) {
        const [updated] = await db
          .update(users)
          .set({ clerkId: input.clerkId, updatedAt: new Date() })
          .where(eq(users.id, user.id))
          .returning();
        return { user: updated ?? user, created: false };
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
        analyticsSignupPending: true,
        postCredits: 0,
        emailVerifiedAt: input.email ? new Date() : null,
      })
      .onConflictDoNothing({ target: users.clerkId })
      .returning();

    if (row) return { user: row, created: true };
    const existing = await this.findByClerkId(input.clerkId);
    if (!existing) throw new Error("Could not provision user");
    return { user: existing, created: false };
  }

  async setAnalyticsOptOut(id: string, analyticsOptOut: boolean) {
    const [row] = await db.update(users)
      .set({ analyticsOptOut, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({ analyticsOptOut: users.analyticsOptOut });
    return row ?? null;
  }

  /** Claim the insertion once, even when another authenticated request created it. */
  async claimAnalyticsSignup(id: string): Promise<boolean> {
    const [row] = await db.update(users)
      .set({ analyticsSignupPending: false })
      .where(and(eq(users.id, id), eq(users.analyticsSignupPending, true)))
      .returning({ id: users.id });
    return Boolean(row);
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
      areaAlertsPushEnabled?: boolean;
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
        areaAlertsPushEnabled: users.areaAlertsPushEnabled,
      });
    return row ?? null;
  }

  async listAreaAlerts(userId: string): Promise<UserAreaAlertRow[]> {
    const rows = await db.execute(sql`
      SELECT
        uaa.id,
        uaa.location_id AS "locationId",
        l.canonical_area::text AS "canonicalArea",
        l.name_en AS "nameEn",
        l.name_ar AS "nameAr",
        CASE
          WHEN parent.name_en IS NOT NULL AND parent.name_en <> l.district_en
            THEN parent.name_en || ', ' || l.district_en
          ELSE l.district_en
        END AS "contextEn",
        CASE
          WHEN parent.name_ar IS NOT NULL AND parent.name_ar <> l.district_ar
            THEN parent.name_ar || '، ' || l.district_ar
          ELSE l.district_ar
        END AS "contextAr",
        uaa.created_at AS "createdAt"
      FROM user_area_alerts uaa
      JOIN search_locations l ON l.id = uaa.location_id
      LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
      WHERE uaa.user_id = ${userId}::uuid
        AND l.active = true
        AND l.selectable = true
        AND l.canonical_area IS NOT NULL
        AND l.kind IN ('area', 'locality', 'neighborhood')
      ORDER BY uaa.created_at ASC, uaa.id ASC
    `);
    return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      locationId: String(row.locationId),
      canonicalArea: String(row.canonicalArea),
      nameEn: String(row.nameEn),
      nameAr: String(row.nameAr),
      contextEn: String(row.contextEn ?? ""),
      contextAr: String(row.contextAr ?? ""),
      createdAt: new Date(String(row.createdAt)).toISOString(),
    }));
  }

  async findSelectableAreaLocation(locationId: string) {
    const rows = await db.execute(sql`
      SELECT
        l.id,
        l.canonical_area::text AS "canonicalArea",
        l.name_en AS "nameEn",
        l.name_ar AS "nameAr",
        CASE
          WHEN parent.name_en IS NOT NULL AND parent.name_en <> l.district_en
            THEN parent.name_en || ', ' || l.district_en
          ELSE l.district_en
        END AS "contextEn",
        CASE
          WHEN parent.name_ar IS NOT NULL AND parent.name_ar <> l.district_ar
            THEN parent.name_ar || '، ' || l.district_ar
          ELSE l.district_ar
        END AS "contextAr"
      FROM search_locations l
      LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
      WHERE l.id = ${locationId}
        AND l.active = true
        AND l.selectable = true
        AND l.canonical_area IS NOT NULL
        AND l.kind IN ('area', 'locality', 'neighborhood')
      LIMIT 1
    `);
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      canonicalArea: String(row.canonicalArea),
      nameEn: String(row.nameEn),
      nameAr: String(row.nameAr),
      contextEn: String(row.contextEn ?? ""),
      contextAr: String(row.contextAr ?? ""),
    };
  }

  async addAreaAlert(input: {
    userId: string;
    locationId: string;
    maxAreas: number;
    now?: Date;
  }): Promise<
    | { status: "created" | "existing"; id: string; createdAt: Date }
    | { status: "limit_exceeded" }
  > {
    const now = input.now ?? new Date();
    return db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`user_area_alerts:${input.userId}`}))`,
      );
      const [existing] = await tx
        .select({
          id: userAreaAlerts.id,
          createdAt: userAreaAlerts.createdAt,
        })
        .from(userAreaAlerts)
        .where(
          and(
            eq(userAreaAlerts.userId, input.userId),
            eq(userAreaAlerts.locationId, input.locationId),
          ),
        )
        .limit(1);
      if (existing) {
        return {
          status: "existing" as const,
          id: existing.id,
          createdAt: existing.createdAt,
        };
      }

      const [countRow] = await tx
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(userAreaAlerts)
        .where(eq(userAreaAlerts.userId, input.userId));
      if (Number(countRow?.count ?? 0) >= input.maxAreas) {
        return { status: "limit_exceeded" as const };
      }

      const [inserted] = await tx
        .insert(userAreaAlerts)
        .values({
          userId: input.userId,
          locationId: input.locationId,
          lastNotifiedAt: now,
          createdAt: now,
        })
        .returning({
          id: userAreaAlerts.id,
          createdAt: userAreaAlerts.createdAt,
        });
      return {
        status: "created" as const,
        id: inserted!.id,
        createdAt: inserted!.createdAt,
      };
    });
  }

  async deleteAreaAlert(userId: string, alertId: string): Promise<boolean> {
    const deleted = await db
      .delete(userAreaAlerts)
      .where(
        and(
          eq(userAreaAlerts.id, alertId),
          eq(userAreaAlerts.userId, userId),
        ),
      )
      .returning({ id: userAreaAlerts.id });
    return deleted.length > 0;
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
