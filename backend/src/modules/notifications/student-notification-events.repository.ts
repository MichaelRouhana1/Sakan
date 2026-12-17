import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  savedListings,
  studentNotificationEvents,
  type StudentNotificationEventKind,
  type StudentNotificationEventPayload,
} from "../../db/schema/index.js";
import {
  STUDENT_EVENT_DEBOUNCE_MS,
  classifyAvailabilityTransition,
  isListingOpenForRenters,
  isSignificantPriceDrop,
  type ListingAvailabilitySnapshot,
} from "./student-notification-rules.js";

type DbExecutor = Pick<typeof db, "insert" | "select">;

export async function enqueueStudentNotificationEvent(
  input: {
    listingId: string | null;
    listingIdSnapshot: string;
    kind: StudentNotificationEventKind;
    payload: StudentNotificationEventPayload;
    now?: Date;
    debounceMs?: number;
  },
  executor: DbExecutor = db,
) {
  const now = input.now ?? new Date();
  const debounceMs = input.debounceMs ?? STUDENT_EVENT_DEBOUNCE_MS;
  const eligibleAfter = new Date(now.getTime() + debounceMs);

  const [row] = await executor
    .insert(studentNotificationEvents)
    .values({
      listingId: input.listingId,
      listingIdSnapshot: input.listingIdSnapshot,
      kind: input.kind,
      payload: input.payload,
      eligibleAfter,
    })
    .returning({ id: studentNotificationEvents.id });
  return row ?? null;
}

export async function enqueueSavedPriceDropEvent(
  input: {
    listingId: string;
    oldRentUsd: number;
    newRentUsd: number;
    listingTitle?: string | null;
    listingArea?: string | null;
    posterId?: string | null;
    now?: Date;
  },
  executor: DbExecutor = db,
) {
  if (!isSignificantPriceDrop(input.oldRentUsd, input.newRentUsd)) {
    return null;
  }
  return enqueueStudentNotificationEvent(
    {
      listingId: input.listingId,
      listingIdSnapshot: input.listingId,
      kind: "saved_price_drop",
      payload: {
        oldRentUsd: input.oldRentUsd,
        newRentUsd: input.newRentUsd,
        listingTitle: input.listingTitle ?? null,
        listingArea: input.listingArea ?? null,
        posterId: input.posterId ?? null,
      },
      now: input.now,
    },
    executor,
  );
}

export async function enqueueSavedAvailabilityEvent(
  input: {
    listingId: string;
    before: ListingAvailabilitySnapshot;
    after: ListingAvailabilitySnapshot;
    listingTitle?: string | null;
    listingArea?: string | null;
    posterId?: string | null;
    now?: Date;
  },
  executor: DbExecutor = db,
) {
  const kind = classifyAvailabilityTransition(input.before, input.after);
  if (!kind) return null;
  return enqueueStudentNotificationEvent(
    {
      listingId: input.listingId,
      listingIdSnapshot: input.listingId,
      kind,
      payload: {
        oldStatus: input.before.status,
        newStatus: input.after.status,
        oldAvailability: input.before.availability,
        newAvailability: input.after.availability,
        oldBedsAvailable: input.before.bedsAvailable ?? null,
        newBedsAvailable: input.after.bedsAvailable ?? null,
        unitType: input.after.unitType ?? input.before.unitType ?? null,
        listingTitle: input.listingTitle ?? null,
        listingArea: input.listingArea ?? null,
        posterId: input.posterId ?? null,
      },
      now: input.now,
    },
    executor,
  );
}

/**
 * Must be called BEFORE `DELETE FROM listings` because `saved_listings` cascades on delete.
 */
export async function enqueueSavedDeletedEvent(
  input: {
    listingId: string;
    before: ListingAvailabilitySnapshot;
    listingTitle?: string | null;
    listingArea?: string | null;
    posterId?: string | null;
    now?: Date;
  },
  executor: DbExecutor = db,
) {
  if (!isListingOpenForRenters(input.before)) return null;
  const savers = await executor
    .select({ userId: savedListings.userId })
    .from(savedListings)
    .where(eq(savedListings.listingId, input.listingId));
  const recipientUserIds = savers
    .map((row) => row.userId)
    .filter((id) => id !== input.posterId);
  if (recipientUserIds.length === 0) return null;

  return enqueueStudentNotificationEvent(
    {
      listingId: null,
      listingIdSnapshot: input.listingId,
      kind: "saved_unavailable",
      payload: {
        deleted: true,
        oldStatus: input.before.status,
        newStatus: "removed",
        oldAvailability: input.before.availability,
        newAvailability: "rented",
        unitType: input.before.unitType ?? null,
        listingTitle: input.listingTitle ?? null,
        listingArea: input.listingArea ?? null,
        posterId: input.posterId ?? null,
        recipientUserIds,
      },
      now: input.now,
    },
    executor,
  );
}
