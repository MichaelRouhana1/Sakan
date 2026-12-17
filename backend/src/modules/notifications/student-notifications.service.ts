import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { db, sqlClient } from "../../db/index.js";
import {
  institutions,
  savedListings,
  searchLocations,
  studentNotificationDeliveries,
  studentNotificationEvents,
  studentNotifiedListings,
  universities,
  userAreaAlerts,
  userPushTokens,
  users,
  type StudentNotificationDeliveryKind,
  type StudentNotificationEventKind,
  type StudentNotificationEventPayload,
  type StudentNotifiedListingSource,
} from "../../db/schema/index.js";
import { campusHousingRadiusMeters } from "../campus/campus.repository.js";
import {
  createDefaultExpoPushTransport,
  type ExpoPushTransport,
} from "./expo-push.service.js";
import {
  ANDROID_CHANNEL_AREA_ALERTS,
  ANDROID_CHANNEL_CAMPUS_DIGEST,
  ANDROID_CHANNEL_SAVED_LISTINGS,
  SAVED_SHORTLIST_PATH,
  STUDENT_DAILY_PUSH_CAP,
  STUDENT_EVENT_DEBOUNCE_MS,
  beirutDayStartUtc,
  buildAreaAlertPath,
  buildCampusDigestPath,
  buildListingDetailPath,
  getBeirutDateParts,
  isCampusDigestWindow,
  isInBeirutQuietHours,
  isListingOpenForRenters,
  isListingUnavailableForRenters,
  isSignificantPriceDrop,
  nextBeirutQuietHoursEnd,
} from "./student-notification-rules.js";

const ADVISORY_LOCK_KEY = "studently:job:student_notifications";

export type StudentNotificationsSummary = {
  locked: boolean;
  eventsProcessed: number;
  eventsSuppressed: number;
  eventsDeferredQuietHours: number;
  savedSent: number;
  savedSkippedCap: number;
  savedSkippedDedupe: number;
  areaSent: number;
  areaSkippedCap: number;
  areaDeferredQuietHours: number;
  digestSent: number;
  digestSkippedEmpty: number;
  digestSkippedCap: number;
  failed: number;
  receiptsChecked: number;
};

type LiveListingRow = {
  id: string;
  title: string;
  area: string;
  posterId: string;
  status: string;
  availability: string;
  hidden: boolean;
  hiddenReason: string | null;
  expiresAt: Date | null;
  monthlyRentUsd: number;
  unitType: string;
  bedsAvailable: number | null;
};

type PendingUserSavedAlert = {
  listingId: string;
  kind: StudentNotificationEventKind;
  logicalKey: string;
  title: string;
  body: string;
  path: string;
};

function listingDisplayName(title?: string | null, area?: string | null): string {
  const t = title?.trim();
  if (t) return t;
  const a = area?.trim();
  if (a) return `Your saved room in ${a}`;
  return "A saved room";
}

function unavailableBody(input: {
  name: string;
  availability?: string | null;
  status?: string | null;
  unitType?: string | null;
  bedsAvailable?: number | null;
  deleted?: boolean;
}): string {
  if (input.deleted || input.status === "removed" || input.status === "archived") {
    return `${input.name} is no longer available.`;
  }
  if (input.availability === "rented") {
    return `${input.name} was marked rented.`;
  }
  if (input.availability === "pending") {
    return `${input.name} is now under offer.`;
  }
  if (input.unitType === "shared_bed" && input.bedsAvailable === 0) {
    return `${input.name} has no beds left right now.`;
  }
  return `${input.name} is no longer available.`;
}

function reopenedBody(input: { name: string; unitType?: string | null }): string {
  if (input.unitType === "shared_bed") {
    return `A bed opened up at ${input.name}.`;
  }
  return `${input.name} is available again.`;
}

export class StudentNotificationsService {
  private retryAt(attempts: number, now: Date) {
    const minutes = Math.min(60, 2 ** Math.max(0, attempts) * 5);
    return new Date(now.getTime() + minutes * 60 * 1000);
  }

  private async withAdvisoryLock<T>(
    fn: () => Promise<T>,
  ): Promise<{ acquired: true; result: T } | { acquired: false }> {
    const reserved = await sqlClient.reserve();
    let locked = false;
    try {
      const [row] = await reserved<{ locked: boolean }[]>`
        SELECT pg_try_advisory_lock(hashtext(${ADVISORY_LOCK_KEY})) AS locked
      `;
      locked = Boolean(row?.locked);
      if (!locked) {
        return { acquired: false };
      }
      const result = await fn();
      return { acquired: true, result };
    } finally {
      if (locked) {
        try {
          await reserved`SELECT pg_advisory_unlock(hashtext(${ADVISORY_LOCK_KEY}))`;
        } catch {
          // Connection closing/releasing unlocks session advisory lock automatically.
        }
      }
      reserved.release();
    }
  }

  private async deactivateToken(token: string) {
    await db
      .update(userPushTokens)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(userPushTokens.token, token));
  }

  private async countSentLogicalToday(userId: string, dayStart: Date): Promise<number> {
    const rows = await db.execute(sql`
      SELECT COUNT(DISTINCT logical_key)::int AS n
      FROM student_notification_deliveries
      WHERE user_id = ${userId}::uuid
        AND status = 'sent'
        AND sent_at >= ${dayStart.toISOString()}::timestamptz
    `);
    return Number((rows[0] as { n?: number } | undefined)?.n ?? 0);
  }

  private async hasSentLogicalKey(logicalKey: string): Promise<boolean> {
    const rows = await db
      .select({ id: studentNotificationDeliveries.id })
      .from(studentNotificationDeliveries)
      .where(
        and(
          eq(studentNotificationDeliveries.logicalKey, logicalKey),
          sql`(${studentNotificationDeliveries.status} = 'sent' OR ${studentNotificationDeliveries.dedupeKey} LIKE '%:covered')`,
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async claimDelivery(input: {
    userId: string;
    kind: StudentNotificationDeliveryKind;
    entityId: string | null;
    logicalKey: string;
    dedupeKey: string;
    token: string;
    now: Date;
  }): Promise<{ id: string; attempts: number } | null> {
    const inserted = await db
      .insert(studentNotificationDeliveries)
      .values({
        userId: input.userId,
        kind: input.kind,
        entityId: input.entityId,
        logicalKey: input.logicalKey,
        dedupeKey: input.dedupeKey,
        recipientToken: input.token,
        status: "pending",
        attempts: 1,
        updatedAt: input.now,
      })
      .onConflictDoNothing({ target: studentNotificationDeliveries.dedupeKey })
      .returning({
        id: studentNotificationDeliveries.id,
        attempts: studentNotificationDeliveries.attempts,
      });
    if (inserted[0]) return inserted[0];

    const retried = await db
      .update(studentNotificationDeliveries)
      .set({
        status: "pending",
        attempts: sql`${studentNotificationDeliveries.attempts} + 1`,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(studentNotificationDeliveries.dedupeKey, input.dedupeKey),
          eq(studentNotificationDeliveries.status, "failed"),
          lte(studentNotificationDeliveries.nextAttemptAt, input.now),
          sql`${studentNotificationDeliveries.attempts} < 5`,
        ),
      )
      .returning({
        id: studentNotificationDeliveries.id,
        attempts: studentNotificationDeliveries.attempts,
      });
    return retried[0] ?? null;
  }

  private async finishDelivery(
    deliveryId: string,
    input: {
      status: "sent" | "skipped" | "failed";
      providerMessageId?: string | null;
      error?: string | null;
      retryAt?: Date | null;
      now: Date;
    },
  ) {
    await db
      .update(studentNotificationDeliveries)
      .set({
        status: input.status,
        providerMessageId: input.providerMessageId ?? null,
        lastError: input.error ?? null,
        sentAt: input.status === "sent" ? input.now : null,
        nextAttemptAt: input.status === "failed" ? (input.retryAt ?? null) : null,
        updatedAt: input.now,
      })
      .where(eq(studentNotificationDeliveries.id, deliveryId));
  }

  private async sendToUserTokens(input: {
    expo: ExpoPushTransport;
    userId: string;
    tokens: string[];
    kind: StudentNotificationDeliveryKind;
    entityId: string | null;
    logicalKey: string;
    title: string;
    body: string;
    channelId: string;
    data: Record<string, unknown>;
    now: Date;
  }): Promise<{ sentAny: boolean; failed: number }> {
    let sentAny = false;
    let failed = 0;

    for (const token of input.tokens) {
      const dedupeKey = `${input.logicalKey}:tok:${token}`;
      const claimed = await this.claimDelivery({
        userId: input.userId,
        kind: input.kind,
        entityId: input.entityId,
        logicalKey: input.logicalKey,
        dedupeKey,
        token,
        now: input.now,
      });
      if (!claimed) continue;

      if (!input.expo.isExpoPushToken(token)) {
        await this.finishDelivery(claimed.id, {
          status: "skipped",
          error: "Invalid Expo push token",
          now: input.now,
        });
        await this.deactivateToken(token);
        continue;
      }

      try {
        const [ticket] = await input.expo.sendPushNotificationsAsync([
          {
            to: token,
            sound: "default",
            title: input.title,
            body: input.body,
            channelId: input.channelId,
            data: input.data,
          },
        ]);
        if (!ticket || ticket.status === "error") {
          const errMsg = ticket?.message ?? "Expo did not return a push ticket";
          const terminal = ticket?.details?.error === "DeviceNotRegistered";
          await this.finishDelivery(claimed.id, {
            status: terminal ? "skipped" : "failed",
            error: errMsg,
            retryAt: terminal ? null : this.retryAt(claimed.attempts, input.now),
            now: input.now,
          });
          if (terminal) {
            await this.deactivateToken(token);
          } else {
            failed += 1;
          }
        } else {
          await this.finishDelivery(claimed.id, {
            status: "sent",
            providerMessageId: ticket.id,
            now: input.now,
          });
          sentAny = true;
        }
      } catch (err) {
        await this.finishDelivery(claimed.id, {
          status: "failed",
          error: err instanceof Error ? err.message : "Expo push send failed",
          retryAt: this.retryAt(claimed.attempts, input.now),
          now: input.now,
        });
        failed += 1;
      }
    }

    return { sentAny, failed };
  }

  private async fetchLiveListing(listingId: string): Promise<LiveListingRow | null> {
    const rows = await db.execute(sql`
      SELECT
        id,
        title,
        area,
        poster_id AS "posterId",
        status,
        availability,
        hidden,
        hidden_reason AS "hiddenReason",
        expires_at AS "expiresAt",
        monthly_rent_usd AS "monthlyRentUsd",
        unit_type AS "unitType",
        beds_available AS "bedsAvailable"
      FROM listing_resolved
      WHERE id = ${listingId}::uuid
      LIMIT 1
    `);
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      title: String(row.title ?? ""),
      area: String(row.area ?? ""),
      posterId: String(row.posterId),
      status: String(row.status),
      availability: String(row.availability),
      hidden: Boolean(row.hidden),
      hiddenReason: row.hiddenReason == null ? null : String(row.hiddenReason),
      expiresAt: row.expiresAt ? new Date(String(row.expiresAt)) : null,
      monthlyRentUsd: Number(row.monthlyRentUsd ?? 0),
      unitType: String(row.unitType ?? ""),
      bedsAvailable: row.bedsAvailable == null ? null : Number(row.bedsAvailable),
    };
  }

  private async activeTokensByUsers(userIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (userIds.length === 0) return map;
    const rows = await db
      .select({
        userId: userPushTokens.userId,
        token: userPushTokens.token,
      })
      .from(userPushTokens)
      .where(
        and(
          inArray(userPushTokens.userId, userIds),
          eq(userPushTokens.active, true),
        ),
      );
    for (const row of rows) {
      const list = map.get(row.userId) ?? [];
      list.push(row.token);
      map.set(row.userId, list);
    }
    return map;
  }

  private async drainSavedEvents(
    now: Date,
    expo: ExpoPushTransport,
    summary: StudentNotificationsSummary,
  ) {
    const pendingEvents = await db
      .select()
      .from(studentNotificationEvents)
      .where(isNull(studentNotificationEvents.processedAt))
      .orderBy(asc(studentNotificationEvents.createdAt));

    if (pendingEvents.length === 0) return;

    const beirut = getBeirutDateParts(now);
    const dayStart = beirutDayStartUtc(now);
    const quiet = isInBeirutQuietHours(now);

    // Group ALL unprocessed events by listing snapshot id so a rapid burst
    // (e.g. rented -> available within 5 min) settles before net comparison.
    const byListing = new Map<string, typeof pendingEvents>();
    for (const ev of pendingEvents) {
      const list = byListing.get(ev.listingIdSnapshot) ?? [];
      list.push(ev);
      byListing.set(ev.listingIdSnapshot, list);
    }

    const alertsByUser = new Map<string, PendingUserSavedAlert[]>();
    const processedEventIds: string[] = [];
    const deferredPriceEventIds: string[] = [];

    for (const [listingId, events] of byListing.entries()) {
      // Wait if any event in this listing's burst is still inside its 15-min debounce window.
      const hasUnmatured = events.some(
        (ev) => ev.eligibleAfter.getTime() > now.getTime(),
      );
      if (hasUnmatured) continue;

      const live = await this.fetchLiveListing(listingId);
      const isLiveNotExpired = Boolean(
        live && (!live.expiresAt || live.expiresAt.getTime() > now.getTime()),
      );
      const liveIsOpen = Boolean(live && isLiveNotExpired && isListingOpenForRenters(live));
      const liveIsUnavailable = Boolean(
        !live || !isLiveNotExpired || isListingUnavailableForRenters(live),
      );

      const priceEvents = events.filter((e) => e.kind === "saved_price_drop");
      const unavailEvents = events.filter((e) => e.kind === "saved_unavailable");
      const reopenEvents = events.filter((e) => e.kind === "saved_reopened");

      const confirmedCandidates: {
        kind: StudentNotificationEventKind;
        title: string;
        body: string;
        path: string;
        posterId: string | null;
        deletedRecipientIds?: string[];
      }[] = [];

      // 1. Price drop verification against live listing
      if (priceEvents.length > 0) {
        if (quiet) {
          for (const e of priceEvents) deferredPriceEventIds.push(e.id);
        } else {
          for (const e of priceEvents) processedEventIds.push(e.id);
          const earliestOldRent = Number(priceEvents[0]!.payload.oldRentUsd ?? 0);
          if (
            live &&
            liveIsOpen &&
            isSignificantPriceDrop(earliestOldRent, live.monthlyRentUsd)
          ) {
            const name = listingDisplayName(live.title, live.area);
            confirmedCandidates.push({
              kind: "saved_price_drop",
              title: "Price drop on a saved room",
              body: `${name} dropped from $${earliestOldRent} to $${live.monthlyRentUsd}/mo.`,
              path: buildListingDetailPath(listingId),
              posterId: live.posterId,
            });
          } else {
            summary.eventsSuppressed += priceEvents.length;
          }
        }
      }

      // 2. Availability transitions: compare earliest pre-burst state vs final live state
      const availBurst = [...unavailEvents, ...reopenEvents].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      );
      for (const e of availBurst) {
        processedEventIds.push(e.id);
      }

      if (availBurst.length > 0) {
        const first = availBurst[0]!;
        const last = availBurst[availBurst.length - 1]!;
        const firstPayload = first.payload as StudentNotificationEventPayload;
        const lastPayload = last.payload as StudentNotificationEventPayload;
        const startedOpen =
          firstPayload.oldStatus != null && firstPayload.oldAvailability != null
            ? isListingOpenForRenters({
                status: firstPayload.oldStatus,
                availability: firstPayload.oldAvailability,
                unitType: firstPayload.unitType,
                bedsAvailable: firstPayload.oldBedsAvailable,
              })
            : first.kind === "saved_unavailable";

        if (startedOpen && liveIsUnavailable) {
          const name = listingDisplayName(
            live?.title ?? lastPayload.listingTitle,
            live?.area ?? lastPayload.listingArea,
          );
          confirmedCandidates.push({
            kind: "saved_unavailable",
            title: "Saved room update",
            body: unavailableBody({
              name,
              availability: live?.availability ?? lastPayload.newAvailability,
              status: live?.status ?? lastPayload.newStatus,
              unitType: live?.unitType ?? lastPayload.unitType,
              bedsAvailable: live?.bedsAvailable ?? lastPayload.newBedsAvailable,
              deleted: !live || Boolean(lastPayload.deleted),
            }),
            path: SAVED_SHORTLIST_PATH,
            posterId: live?.posterId ?? lastPayload.posterId ?? null,
            deletedRecipientIds: !live ? lastPayload.recipientUserIds : undefined,
          });
        } else if (!startedOpen && liveIsOpen && live) {
          const name = listingDisplayName(live.title, live.area);
          confirmedCandidates.push({
            kind: "saved_reopened",
            title: "Saved room available again",
            body: reopenedBody({ name, unitType: live.unitType }),
            path: buildListingDetailPath(listingId),
            posterId: live.posterId,
          });
        } else {
          summary.eventsSuppressed += availBurst.length;
        }
      }

      // Resolve eligible recipients for each confirmed candidate
      for (const candidate of confirmedCandidates) {
        const prefCol =
          candidate.kind === "saved_price_drop"
            ? users.savedPriceDropPushEnabled
            : users.savedAvailabilityPushEnabled;

        let recipientIds: string[] = [];
        if (candidate.deletedRecipientIds && candidate.deletedRecipientIds.length > 0) {
          const rows = await db
            .select({ id: users.id })
            .from(users)
            .where(
              and(
                inArray(users.id, candidate.deletedRecipientIds),
                eq(users.accountStatus, "active"),
                eq(prefCol, true),
              ),
            );
          recipientIds = rows
            .map((r) => r.id)
            .filter((uid) => uid !== candidate.posterId);
        } else {
          const rows = await db
            .select({ id: users.id })
            .from(savedListings)
            .innerJoin(users, eq(users.id, savedListings.userId))
            .where(
              and(
                eq(savedListings.listingId, listingId),
                eq(users.accountStatus, "active"),
                eq(prefCol, true),
              ),
            );
          recipientIds = rows
            .map((r) => r.id)
            .filter((uid) => uid !== candidate.posterId);
        }

        for (const userId of recipientIds) {
          const logicalKey = `${userId}:${listingId}:${candidate.kind}:${beirut.dateKey}`;
          const list = alertsByUser.get(userId) ?? [];
          if (!list.some((a) => a.logicalKey === logicalKey)) {
            list.push({
              listingId,
              kind: candidate.kind,
              logicalKey,
              title: candidate.title,
              body: candidate.body,
              path: candidate.path,
            });
          }
          alertsByUser.set(userId, list);
        }
      }
    }

    // Dispatch per user (enforcing active token, dedupe, daily cap, and grouping)
    const userIds = [...alertsByUser.keys()];
    const tokensByUser = await this.activeTokensByUsers(userIds);

    for (const [userId, rawAlerts] of alertsByUser.entries()) {
      const tokens = tokensByUser.get(userId) ?? [];
      if (tokens.length === 0) continue;

      // Remove already-sent logical keys (same user + listing + kind + Beirut day)
      const freshAlerts: PendingUserSavedAlert[] = [];
      for (const alert of rawAlerts) {
        if (await this.hasSentLogicalKey(alert.logicalKey)) {
          summary.savedSkippedDedupe += 1;
        } else {
          freshAlerts.push(alert);
        }
      }
      if (freshAlerts.length === 0) continue;

      const sentToday = await this.countSentLogicalToday(userId, dayStart);
      if (sentToday >= STUDENT_DAILY_PUSH_CAP) {
        summary.savedSkippedCap += freshAlerts.length;
        continue;
      }

      if (freshAlerts.length === 1) {
        const only = freshAlerts[0]!;
        const result = await this.sendToUserTokens({
          expo,
          userId,
          tokens,
          kind: only.kind,
          entityId: only.listingId,
          logicalKey: only.logicalKey,
          title: only.title,
          body: only.body,
          channelId: ANDROID_CHANNEL_SAVED_LISTINGS,
          data: {
            path: only.path,
            listingId: only.listingId,
            kind: only.kind,
          },
          now,
        });
        if (result.sentAny) summary.savedSent += 1;
        summary.failed += result.failed;
      } else {
        const uniqueListingIds = [...new Set(freshAlerts.map((a) => a.listingId))];
        const count = uniqueListingIds.length;
        const groupedKey = `${userId}:grouped:${uniqueListingIds.sort().join(",")}:${beirut.dateKey}`;
        const result = await this.sendToUserTokens({
          expo,
          userId,
          tokens,
          kind: "saved_grouped",
          entityId: null,
          logicalKey: groupedKey,
          title: "Updates on your saved rooms",
          body:
            count === 1
              ? freshAlerts[0]!.body
              : `${count} saved rooms changed price or availability.`,
          channelId: ANDROID_CHANNEL_SAVED_LISTINGS,
          data: {
            path: SAVED_SHORTLIST_PATH,
            kind: "saved_grouped",
          },
          now,
        });
        if (result.sentAny) {
          summary.savedSent += 1;
          // Also record individual logical keys as skipped/covered so they don't re-fire today
          for (const item of freshAlerts) {
            await db
              .insert(studentNotificationDeliveries)
              .values({
                userId,
                kind: item.kind,
                entityId: item.listingId,
                logicalKey: item.logicalKey,
                dedupeKey: `${item.logicalKey}:covered`,
                recipientToken: "grouped",
                status: "skipped",
                lastError: "Covered by grouped saved-room update",
                sentAt: now,
                updatedAt: now,
              })
              .onConflictDoNothing({
                target: studentNotificationDeliveries.dedupeKey,
              });
          }
        }
        summary.failed += result.failed;
      }
    }

    // Persist outbox transitions
    if (processedEventIds.length > 0) {
      await db
        .update(studentNotificationEvents)
        .set({ processedAt: now })
        .where(inArray(studentNotificationEvents.id, processedEventIds));
      summary.eventsProcessed += processedEventIds.length;
    }
    if (deferredPriceEventIds.length > 0) {
      const nextMorning = nextBeirutQuietHoursEnd(now);
      await db
        .update(studentNotificationEvents)
        .set({ eligibleAfter: nextMorning })
        .where(inArray(studentNotificationEvents.id, deferredPriceEventIds));
      summary.eventsDeferredQuietHours += deferredPriceEventIds.length;
    }
  }

  private async recordNotifiedListings(
    userId: string,
    listingIds: string[],
    source: StudentNotifiedListingSource,
    now: Date,
  ) {
    if (listingIds.length === 0) return;
    await db
      .insert(studentNotifiedListings)
      .values(
        listingIds.map((listingId) => ({
          userId,
          listingId,
          source,
          notifiedAt: now,
        })),
      )
      .onConflictDoNothing({
        target: [
          studentNotifiedListings.userId,
          studentNotifiedListings.listingId,
        ],
      });
  }

  private async findNewListingsForAreaAlert(input: {
    userId: string;
    canonicalArea: string;
    since: Date;
    debounceCutoff: Date;
    now: Date;
  }): Promise<{
    count: number;
    minRentUsd: number | null;
    maxPublishedAt: Date | null;
    listingIds: string[];
  }> {
    const rows = await db.execute(sql`
      SELECT
        l.id,
        l.monthly_rent_usd::int AS "monthlyRentUsd",
        COALESCE(l.published_at, l.created_at) AS "publishedAt"
      FROM listing_resolved l
      WHERE l.status = 'active'
        AND l.availability <> 'rented'
        AND l.hidden = false
        AND l.hidden_reason IS NULL
        AND l.expires_at > ${input.now.toISOString()}::timestamptz
        AND l.poster_id <> ${input.userId}::uuid
        AND l.area = ${input.canonicalArea}
        AND COALESCE(l.published_at, l.created_at) > ${input.since.toISOString()}::timestamptz
        AND COALESCE(l.published_at, l.created_at) <= ${input.debounceCutoff.toISOString()}::timestamptz
        AND NOT EXISTS (
          SELECT 1
          FROM student_notified_listings snl
          WHERE snl.user_id = ${input.userId}::uuid
            AND snl.listing_id = l.id
        )
      ORDER BY COALESCE(l.published_at, l.created_at) ASC, l.id ASC
    `);

    const items = rows as unknown as Array<{
      id: string;
      monthlyRentUsd: number | null;
      publishedAt: string | Date;
    }>;
    if (items.length === 0) {
      return { count: 0, minRentUsd: null, maxPublishedAt: null, listingIds: [] };
    }

    let minRentUsd: number | null = null;
    let maxPublishedAt: Date | null = null;
    const listingIds: string[] = [];
    for (const item of items) {
      listingIds.push(String(item.id));
      const rent = item.monthlyRentUsd != null ? Number(item.monthlyRentUsd) : null;
      if (rent != null && Number.isFinite(rent)) {
        minRentUsd = minRentUsd == null ? rent : Math.min(minRentUsd, rent);
      }
      const pub = new Date(String(item.publishedAt));
      if (!maxPublishedAt || pub.getTime() > maxPublishedAt.getTime()) {
        maxPublishedAt = pub;
      }
    }

    return {
      count: listingIds.length,
      minRentUsd,
      maxPublishedAt,
      listingIds,
    };
  }

  private async runAreaAlerts(
    now: Date,
    expo: ExpoPushTransport,
    summary: StudentNotificationsSummary,
  ) {
    const candidates = await db
      .select({
        id: userAreaAlerts.id,
        userId: userAreaAlerts.userId,
        locationId: userAreaAlerts.locationId,
        lastNotifiedAt: userAreaAlerts.lastNotifiedAt,
        canonicalArea: searchLocations.canonicalArea,
        nameEn: searchLocations.nameEn,
      })
      .from(userAreaAlerts)
      .innerJoin(users, eq(users.id, userAreaAlerts.userId))
      .innerJoin(
        searchLocations,
        eq(searchLocations.id, userAreaAlerts.locationId),
      )
      .where(
        and(
          eq(users.accountStatus, "active"),
          eq(users.areaAlertsPushEnabled, true),
          eq(searchLocations.active, true),
          eq(searchLocations.selectable, true),
          sql`${searchLocations.canonicalArea} IS NOT NULL`,
          sql`${searchLocations.kind} IN ('area', 'locality', 'neighborhood')`,
        ),
      )
      .orderBy(asc(userAreaAlerts.createdAt), asc(userAreaAlerts.id));

    if (candidates.length === 0) return;

    const tokensByUser = await this.activeTokensByUsers([
      ...new Set(candidates.map((c) => c.userId)),
    ]);
    const debounceCutoff = new Date(now.getTime() - STUDENT_EVENT_DEBOUNCE_MS);
    const quiet = isInBeirutQuietHours(now);
    const beirut = getBeirutDateParts(now);
    const dayStart = beirutDayStartUtc(now);

    for (const candidate of candidates) {
      if (!candidate.canonicalArea) continue;
      const tokens = tokensByUser.get(candidate.userId) ?? [];
      if (tokens.length === 0) continue;

      const matched = await this.findNewListingsForAreaAlert({
        userId: candidate.userId,
        canonicalArea: candidate.canonicalArea,
        since: candidate.lastNotifiedAt,
        debounceCutoff,
        now,
      });
      if (matched.count <= 0 || !matched.maxPublishedAt) continue;

      // 22:00-08:30 Asia/Beirut quiet hours: defer without advancing watermark so
      // overnight listings are delivered in one grouped push after 08:30.
      if (quiet) {
        summary.areaDeferredQuietHours += 1;
        continue;
      }

      const logicalKey = `${candidate.userId}:${candidate.locationId}:area_new_listing:${beirut.dateKey}:${matched.maxPublishedAt.toISOString()}`;
      if (await this.hasSentLogicalKey(logicalKey)) continue;

      const sentToday = await this.countSentLogicalToday(
        candidate.userId,
        dayStart,
      );
      if (sentToday >= STUDENT_DAILY_PUSH_CAP) {
        summary.areaSkippedCap += 1;
        continue;
      }

      const areaLabel = candidate.nameEn.trim() || candidate.canonicalArea;
      const title =
        matched.count === 1
          ? `1 new listing in ${areaLabel}`
          : `${matched.count} new listings in ${areaLabel}`;
      const body =
        matched.minRentUsd != null
          ? `Starting from $${matched.minRentUsd}/mo. Tap to browse.`
          : "Tap to browse new listings in this area.";
      const path = buildAreaAlertPath(candidate.canonicalArea);

      const result = await this.sendToUserTokens({
        expo,
        userId: candidate.userId,
        tokens,
        kind: "area_new_listing",
        entityId: candidate.id,
        logicalKey,
        title,
        body,
        channelId: ANDROID_CHANNEL_AREA_ALERTS,
        data: {
          path,
          locationId: candidate.locationId,
          canonicalArea: candidate.canonicalArea,
          count: matched.count,
          kind: "area_new_listing",
        },
        now,
      });

      if (result.sentAny) {
        summary.areaSent += 1;
        await this.recordNotifiedListings(
          candidate.userId,
          matched.listingIds,
          "area_alert",
          now,
        );
        await db
          .update(userAreaAlerts)
          .set({ lastNotifiedAt: matched.maxPublishedAt })
          .where(eq(userAreaAlerts.id, candidate.id));
      }
      summary.failed += result.failed;
    }
  }

  /**
   * Counts new listings matching the EXACT same active/visibility/proximity criteria
   * as `listingsRepository.listActiveNearUniversities` with `campusHousingRadiusMeters` (2500m),
   * restricted to listings published after `since` and not already notified to `userId`.
   */
  async countNewListingsNearCampus(input: {
    campusId: string;
    since: Date;
    now: Date;
    userId?: string;
  }): Promise<{ count: number; minRentUsd: number | null; listingIds: string[] }> {
    const dedupeClause = input.userId
      ? sql`AND NOT EXISTS (
          SELECT 1
          FROM student_notified_listings snl
          WHERE snl.user_id = ${input.userId}::uuid
            AND snl.listing_id = l.id
        )`
      : sql``;
    const rows = await db.execute(sql`
      SELECT
        l.id,
        l.monthly_rent_usd::int AS "monthlyRentUsd"
      FROM listing_resolved l
      JOIN universities c ON c.id = ${input.campusId}::uuid AND c.active = true
      WHERE l.status = 'active'
        AND l.availability <> 'rented'
        AND l.hidden = false
        AND l.hidden_reason IS NULL
        AND l.expires_at > ${input.now.toISOString()}::timestamptz
        AND l.location IS NOT NULL
        AND c.location IS NOT NULL
        AND ST_DWithin(l.location, c.location, ${campusHousingRadiusMeters})
        AND COALESCE(l.published_at, l.created_at) > ${input.since.toISOString()}::timestamptz
        ${dedupeClause}
    `);
    const items = rows as unknown as Array<{
      id: string;
      monthlyRentUsd: number | null;
    }>;
    let minRentUsd: number | null = null;
    const listingIds: string[] = [];
    for (const item of items) {
      listingIds.push(String(item.id));
      const rent = item.monthlyRentUsd != null ? Number(item.monthlyRentUsd) : null;
      if (rent != null && Number.isFinite(rent)) {
        minRentUsd = minRentUsd == null ? rent : Math.min(minRentUsd, rent);
      }
    }
    return {
      count: listingIds.length,
      minRentUsd,
      listingIds,
    };
  }

  private async runCampusDigest(
    now: Date,
    expo: ExpoPushTransport,
    summary: StudentNotificationsSummary,
  ) {
    if (!isCampusDigestWindow(now)) return;

    const beirut = getBeirutDateParts(now);
    const dayStart = beirutDayStartUtc(now);

    const eligibleUsers = await db
      .select({
        userId: users.id,
        campusId: users.campusId,
        lastSentAt: users.campusDigestLastSentAt,
        campusName: universities.name,
        institutionShortName: institutions.shortName,
      })
      .from(users)
      .innerJoin(universities, eq(universities.id, users.campusId))
      .leftJoin(institutions, eq(institutions.id, universities.institutionId))
      .where(
        and(
          eq(users.accountStatus, "active"),
          eq(users.campusDigestPushEnabled, true),
          eq(universities.active, true),
          sql`${universities.location} IS NOT NULL`,
          sql`(${users.campusDigestLastSentAt} IS NULL OR ${users.campusDigestLastSentAt} < ${dayStart.toISOString()}::timestamptz)`,
        ),
      );

    if (eligibleUsers.length === 0) return;

    const tokensByUser = await this.activeTokensByUsers(
      eligibleUsers.map((u) => u.userId),
    );
    const radiusKm = campusHousingRadiusMeters / 1000;

    for (const candidate of eligibleUsers) {
      if (!candidate.campusId) continue;
      const tokens = tokensByUser.get(candidate.userId) ?? [];
      if (tokens.length === 0) continue;

      const logicalKey = `${candidate.userId}:${candidate.campusId}:campus_digest:${beirut.dateKey}`;
      if (await this.hasSentLogicalKey(logicalKey)) continue;

      const sentToday = await this.countSentLogicalToday(candidate.userId, dayStart);
      if (sentToday >= STUDENT_DAILY_PUSH_CAP) {
        summary.digestSkippedCap += 1;
        continue;
      }

      const since =
        candidate.lastSentAt ?? new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const stats = await this.countNewListingsNearCampus({
        campusId: candidate.campusId,
        since,
        now,
        userId: candidate.userId,
      });

      if (stats.count <= 0) {
        summary.digestSkippedEmpty += 1;
        continue;
      }

      const campusLabel =
        candidate.institutionShortName?.trim() || candidate.campusName.trim();
      const title =
        stats.count === 1
          ? `1 new listing near ${campusLabel}`
          : `${stats.count} new listings near ${campusLabel}`;
      const body =
        stats.minRentUsd != null
          ? `Starting from $${stats.minRentUsd}/mo. Tap to browse.`
          : "Tap to see what opened near your campus.";
      const path = buildCampusDigestPath(candidate.campusId, radiusKm);

      const result = await this.sendToUserTokens({
        expo,
        userId: candidate.userId,
        tokens,
        kind: "campus_digest",
        entityId: candidate.campusId,
        logicalKey,
        title,
        body,
        channelId: ANDROID_CHANNEL_CAMPUS_DIGEST,
        data: {
          path,
          campusId: candidate.campusId,
          count: stats.count,
          kind: "campus_digest",
        },
        now,
      });

      if (result.sentAny) {
        summary.digestSent += 1;
        await this.recordNotifiedListings(
          candidate.userId,
          stats.listingIds,
          "campus_digest",
          now,
        );
        await db
          .update(users)
          .set({ campusDigestLastSentAt: now, updatedAt: now })
          .where(eq(users.id, candidate.userId));
      }
      summary.failed += result.failed;
    }
  }

  private async checkPushReceipts(
    now: Date,
    expo: ExpoPushTransport,
    summary: StudentNotificationsSummary,
  ) {
    const cutoff = new Date(now.getTime() - 15 * 60 * 1000);
    const pending = await db
      .select({
        id: studentNotificationDeliveries.id,
        receiptId: studentNotificationDeliveries.providerMessageId,
        token: studentNotificationDeliveries.recipientToken,
      })
      .from(studentNotificationDeliveries)
      .where(
        and(
          eq(studentNotificationDeliveries.status, "sent"),
          isNull(studentNotificationDeliveries.receiptCheckedAt),
          lte(studentNotificationDeliveries.sentAt, cutoff),
          sql`${studentNotificationDeliveries.providerMessageId} IS NOT NULL`,
        ),
      )
      .limit(100);

    const ids = pending
      .map((p) => p.receiptId)
      .filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;

    const receipts = await expo.getPushNotificationReceiptsAsync(ids);
    for (const item of pending) {
      if (!item.receiptId) continue;
      const receipt = receipts[item.receiptId];
      if (!receipt) continue;
      summary.receiptsChecked += 1;
      if (receipt.status === "error") {
        summary.failed += 1;
        await db
          .update(studentNotificationDeliveries)
          .set({
            status: "failed",
            lastError: receipt.message,
            receiptCheckedAt: now,
            updatedAt: now,
          })
          .where(eq(studentNotificationDeliveries.id, item.id));
        if (receipt.details?.error === "DeviceNotRegistered") {
          await this.deactivateToken(item.token);
        }
      } else {
        await db
          .update(studentNotificationDeliveries)
          .set({ receiptCheckedAt: now, updatedAt: now })
          .where(eq(studentNotificationDeliveries.id, item.id));
      }
    }
  }

  async run(options?: {
    now?: Date;
    expo?: ExpoPushTransport;
    skipReceipts?: boolean;
  }): Promise<StudentNotificationsSummary> {
    const now = options?.now ?? new Date();
    const expo = options?.expo ?? createDefaultExpoPushTransport();
    const summary: StudentNotificationsSummary = {
      locked: false,
      eventsProcessed: 0,
      eventsSuppressed: 0,
      eventsDeferredQuietHours: 0,
      savedSent: 0,
      savedSkippedCap: 0,
      savedSkippedDedupe: 0,
      areaSent: 0,
      areaSkippedCap: 0,
      areaDeferredQuietHours: 0,
      digestSent: 0,
      digestSkippedEmpty: 0,
      digestSkippedCap: 0,
      failed: 0,
      receiptsChecked: 0,
    };

    const lockedRun = await this.withAdvisoryLock(async () => {
      summary.locked = true;
      await this.drainSavedEvents(now, expo, summary);
      await this.runAreaAlerts(now, expo, summary);
      await this.runCampusDigest(now, expo, summary);
      if (!options?.skipReceipts) {
        try {
          await this.checkPushReceipts(now, expo, summary);
        } catch (err) {
          summary.failed += 1;
          console.error("Could not check student Expo push receipts", err);
        }
      }
      return summary;
    });

    if (!lockedRun.acquired) {
      return summary;
    }
    return lockedRun.result;
  }
}

export const studentNotificationsService = new StudentNotificationsService();
