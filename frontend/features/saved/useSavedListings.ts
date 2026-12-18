import {
  onlineManager,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import axios from "axios";
import * as Haptics from "expo-haptics";
import { useEffect } from "react";
import { track } from "@/features/analytics/analytics";
import { Platform } from "react-native";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { requestSoftAskPrompt } from "@/features/notifications/notificationPromptStore";
import { api } from "@/lib/api";
import { shouldRetryQuery } from "@/lib/queryClient";
import {
  getCurrentServiceStatus,
  isMaintenanceModeError,
  triggerMaintenanceActionNotice,
} from "@/lib/serviceStatusBridge";
import { SERVICE_STATUS_COPY } from "@/features/network/networkConfig";
import {
  getLocalSavedListingIds,
  hasMigratedLocalSaved,
  markLocalSavedMigrated,
} from "@/lib/savedListingsLocal";
import type { Listing } from "@/types/listing";
import { normalizeListing } from "@/features/listings/normalizeListing";
import { savedKeys } from "./keys";
import { requestSaveAuth } from "./saveAuthPrompt";
import { publishSavedToast } from "./savedToast";

type ListResponse = { data: unknown };
type ToggleResponse = { data: { saved: boolean; listingId: string } };
type ToggleVars = { listing: Listing; wantSaved: boolean; seq: number };

/**
 * Overlapping heart taps share one cache. Only the newest tap may roll it
 * back, and only to the list from before this burst — never to another
 * tap's optimistic snapshot.
 */
let toggleEpoch = 0;
let pendingToggles = 0;
let confirmedList: Listing[] | null = null;

function applySavedToggle(
  list: Listing[],
  listing: Listing,
  wantSaved: boolean,
): Listing[] {
  if (wantSaved) {
    if (list.some((item) => item.id === listing.id)) return list;
    return [listing, ...list];
  }
  return list.filter((item) => item.id !== listing.id);
}

async function fetchSavedListings(): Promise<Listing[]> {
  const { data } = await api.get<ListResponse>("/api/saved");
  if (!Array.isArray(data.data)) return [];
  return data.data.map((row) =>
    normalizeListing(row as Record<string, unknown>),
  );
}

function isAuthStatusError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === 401 || status === 403;
}

let localSavedMigrationStarted = false;

/** One-time merge of device AsyncStorage IDs into the account shortlist. */
export function useMigrateLocalSaved() {
  const queryClient = useQueryClient();
  const { isSignedIn, isLoading: authLoading } = useAuthSession();

  useEffect(() => {
    if (authLoading) return;
    if (!isSignedIn) {
      localSavedMigrationStarted = false;
      queryClient.removeQueries({ queryKey: savedKeys.all });
      return;
    }
    if (localSavedMigrationStarted) return;
    localSavedMigrationStarted = true;

    void (async () => {
      try {
        if (await hasMigratedLocalSaved()) return;

        const ids = await getLocalSavedListingIds();
        if (ids.length > 0) {
          await api.post("/api/saved/import", { listingIds: ids });
        }
        await markLocalSavedMigrated();
        void queryClient.invalidateQueries({ queryKey: savedKeys.all });
      } catch {
        localSavedMigrationStarted = false;
      }
    })();
  }, [isSignedIn, authLoading, queryClient]);
}

export function useSavedListings() {
  const { isSignedIn, isLoading: authLoading } = useAuthSession();
  useMigrateLocalSaved();

  return useQuery({
    queryKey: savedKeys.list(),
    queryFn: fetchSavedListings,
    enabled: isSignedIn && !authLoading,
    retry: (failureCount, error) => {
      if (isAuthStatusError(error)) return false;
      return shouldRetryQuery(failureCount, error);
    },
  });
}

/** Heart state from the shortlist query — one GET /api/saved, not one per card. */
export function useIsSaved(id: string) {
  const { isSignedIn } = useAuthSession();
  const { data: listings, isLoading, isFetching, isError } = useSavedListings();
  return {
    data: Boolean(
      isSignedIn && listings?.some((listing) => listing.id === id),
    ),
    isLoading,
    isFetching,
    isError,
  };
}

export function useToggleSaved() {
  const queryClient = useQueryClient();
  const { isSignedIn, isLoading: authLoading, user } = useAuthSession();

  const mutation = useMutation<boolean, unknown, ToggleVars, { seq: number }>({
    mutationFn: async ({ listing, wantSaved }) => {
      if (wantSaved) {
        const { data } = await api.post<ToggleResponse>(
          `/api/saved/${listing.id}`,
        );
        return data.data.saved;
      }
      const { data } = await api.delete<ToggleResponse>(
        `/api/saved/${listing.id}`,
      );
      return data.data.saved;
    },
    onMutate: async ({ listing, wantSaved, seq }) => {
      await queryClient.cancelQueries({ queryKey: savedKeys.list() });
      if (seq === toggleEpoch) {
        queryClient.setQueryData<Listing[]>(savedKeys.list(), (prev) =>
          applySavedToggle(prev ?? [], listing, wantSaved),
        );
      }
      void Haptics.impactAsync(
        wantSaved
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      ).catch(() => undefined);
      return { seq };
    },
    onSuccess: (saved, vars) => {
      const count = queryClient.getQueryData<Listing[]>(savedKeys.list())?.length ?? 0;
      if (saved && vars.wantSaved) track("listing_saved", { listing_id: vars.listing.id, listing_type: vars.listing.listingType, area: vars.listing.area || null, monthly_rent_usd: vars.listing.monthlyRentUsd, saved_count_after: count, is_first_save: count === 1 });
      else if (!saved && !vars.wantSaved) track("listing_unsaved", { listing_id: vars.listing.id, saved_count_after: count });
      if (Platform.OS !== "web" && saved && vars.wantSaved && user?.id) {
        const uid = user.id;
        const listingTitle = vars.listing.title;
        setTimeout(() => {
          requestSoftAskPrompt({
            trigger: "saved_listing",
            userId: uid,
            listingTitle,
          });
        }, 650);
      }
    },
    onError: (error, vars) => {
      if (vars.wantSaved) {
        publishSavedToast({
          kind: "clear",
          listingId: vars.listing.id,
          seq: vars.seq,
        });
      }
      if (vars.seq !== toggleEpoch) return;
      queryClient.setQueryData(savedKeys.list(), confirmedList ?? []);
      if (isMaintenanceModeError(error)) {
        triggerMaintenanceActionNotice(SERVICE_STATUS_COPY.maintenanceActionNote);
        return;
      }
      if (isAuthStatusError(error)) requestSaveAuth();
    },
    onSettled: (_data, _err, vars) => {
      pendingToggles = Math.max(0, pendingToggles - 1);
      if (pendingToggles === 0) confirmedList = null;
      if (vars.seq !== toggleEpoch) return;
      void queryClient.invalidateQueries({ queryKey: savedKeys.list() });
      void queryClient.invalidateQueries({
        queryKey: savedKeys.one(vars.listing.id),
      });
    },
  });

  const mutate = (listing: Listing) => {
    if (authLoading) return;
    if (getCurrentServiceStatus().status === "maintenance") {
      triggerMaintenanceActionNotice(SERVICE_STATUS_COPY.maintenanceActionNote);
      return;
    }
    if (!isSignedIn) {
      requestSaveAuth();
      return;
    }

    const list =
      queryClient.getQueryData<Listing[]>(savedKeys.list()) ?? [];
    if (pendingToggles === 0) confirmedList = list;
    pendingToggles += 1;
    const wantSaved = !list.some((item) => item.id === listing.id);
    const seq = ++toggleEpoch;
    const isCurrentlyOnline = onlineManager.isOnline();
    if (isCurrentlyOnline) {
      queryClient.setQueryData<Listing[]>(savedKeys.list(), (prev) =>
        applySavedToggle(prev ?? [], listing, wantSaved),
      );
      publishSavedToast(
        wantSaved
          ? { kind: "added", listing, seq }
          : { kind: "clear", listingId: listing.id },
      );
    }
    mutation.mutate({ listing, wantSaved, seq });
  };

  return { ...mutation, mutate };
}
