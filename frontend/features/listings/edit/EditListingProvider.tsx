import { useQuery, type FetchStatus } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { normalizeListing } from '@/features/listings/normalizeListing';
import { placeToDraft } from '@/features/listings/create/placeToDraft';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { DraftPhoto } from "@/components/listings/PhotoPickerGrid";
import { LAST_REQUIRED_SECTION_INDEX } from "@/constants/listingWizard";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { ListingFormContext } from "@/features/listings/forms/ListingFormContext";
import { createListingReducer } from "@/features/listings/create/createListingReducer";
import {
  INITIAL_DRAFT,
  type CreateListingDraft,
} from "@/features/listings/create/draft";
import { stepFieldErrors } from "@/features/listings/create/validators";
import { useListing } from "@/features/listings/useListing";
import { mapListingToDraft } from "./mapListingToDraft";
import { isWithinStructuralWindow } from "./structuralFields";
import { useFormDraft } from "@/features/forms/useFormDraft";
import type { StoredFormDraft } from "@/lib/formDraftStorage";

function editDraftComparable(d: CreateListingDraft): string {
  const { sharedValues: _sv, expectedPlaceUpdatedAt: _ep, ...rest } = d;
  return JSON.stringify(rest);
}

export type EditListingMeta = {
  loading: boolean;
  isError: boolean;
  error: unknown;
  fetchStatus: FetchStatus;
  hasData: boolean;
  refetch: () => Promise<unknown>;
  missing: boolean;
  forbidden: boolean;
  notLive: boolean;
  structuralLocked: boolean;
  baseline: CreateListingDraft | null;
  title: string;
  pendingLocalDraft: StoredFormDraft<CreateListingDraft> | null;
  continueLocalDraft: () => void;
  discardLocalDraft: () => void;
  clearLocalDraft: () => Promise<void>;
  markSavedBaseline: (saved: CreateListingDraft) => void;
};

const EditMetaContext = createContext<EditListingMeta | null>(null);

export function useEditListingMeta(): EditListingMeta {
  const value = useContext(EditMetaContext);
  if (!value) {
    throw new Error("useEditListingMeta must be inside EditListingProvider");
  }
  return value;
}

const HARD_KEYS = new Set<string>([
  "spaceType",
  "propertyType",
  "targetAudience",
  "genderRestriction",
  "bedrooms",
  "beds",
  "bathrooms",
  "maxOccupancy",
  "floorNumber",
  "areaSqm",
  "area",
  "pin",
  "landmark",
  "addressLine",
  "buildingName",
  "primaryCampusId",
]);

export function EditListingProvider({
  listingId,
  children,
}: {
  listingId: string;
  children: ReactNode;
}) {
  const { session, isLoading: sessionLoading } = useAuthSession();
  const ownerQuery=useQuery({queryKey:['listings','owner-edit',listingId],enabled:Boolean(session?.userId),queryFn:async()=>{
    const {data}=await api.get(`/api/listings/${listingId}/owner-edit`);return data;
  }});
  const listingQuery={...ownerQuery,data:ownerQuery.data?normalizeListing(ownerQuery.data.data):undefined};
  const [draft, dispatch] = useReducer(createListingReducer, INITIAL_DRAFT);
  const [showValidation, setShowValidation] = useState(false);
  const [baseline, setBaseline] = useState<CreateListingDraft | null>(null);
  const hydratedId = useRef<string | null>(null);
  const lockedRef = useRef(false);

  const listing = listingQuery.data;
  const structuralLocked = listing
    ? !isWithinStructuralWindow(listing.publishedAt)
    : false;
  lockedRef.current = structuralLocked;

  useEffect(() => {
    if (!listing || !session) return;
    if (listing.posterId !== session.userId) return;
    if (listing.status !== "active") return;
    if (hydratedId.current === listing.id) return;
    const next = {...mapListingToDraft(listing),sharedValues:placeToDraft(ownerQuery.data.place),
      differentFields:ownerQuery.data.differentFields as string[],expectedPlaceUpdatedAt:ownerQuery.data.place.updatedAt};
    setBaseline(next);
    dispatch({ type: "hydrate", draft: next });
    hydratedId.current = listing.id;
  }, [listing, session, ownerQuery.data]);

  const fieldErrors = useMemo(() => {
    if (!showValidation) return [];
    const errors: string[] = [];
    for (let step = 0; step <= LAST_REQUIRED_SECTION_INDEX; step += 1) {
      errors.push(...stepFieldErrors(draft, step));
    }
    return errors;
  }, [draft, showValidation]);

  const fieldInvalid = useCallback(
    (field: string) => showValidation && fieldErrors.includes(field),
    [showValidation, fieldErrors],
  );

  const patch = useCallback((next: Partial<CreateListingDraft>) => {
    const locationKeys = new Set(['area','pin','landmark','addressLine','buildingName','primaryCampusId']);
    next=Object.fromEntries(Object.entries(next).filter(([key])=>!locationKeys.has(key))) as Partial<CreateListingDraft>;
    if (!lockedRef.current) {
      dispatch({ type: "patch", patch: next });
      return;
    }
    const filtered: Partial<CreateListingDraft> = {};
    for (const [key, value] of Object.entries(next)) {
      if (HARD_KEYS.has(key)) continue;
      (filtered as Record<string, unknown>)[key] = value;
    }
    if (Object.keys(filtered).length === 0) return;
    dispatch({ type: "patch", patch: filtered });
  }, []);

  const setPhotos = useCallback((updater: SetStateAction<DraftPhoto[]>) => {
    dispatch({ type: "updatePhotos", updater });
  }, []);

  const lockedFields = useMemo(()=>new Set([
    ...(structuralLocked ? HARD_KEYS : EMPTY_LOCKED),
    'area','pin','landmark','addressLine','buildingName','primaryCampusId',
  ]),[structuralLocked]);

  const formValue = useMemo(
    () => ({
      draft,
      committedStep: LAST_REQUIRED_SECTION_INDEX,
      patch,
      setPhotos,
      setStep: () => undefined,
      goNext: () => false,
      goBack: () => undefined,
      saveAndExit: async () => undefined,
      reset: async () => undefined,
      showValidation,
      fieldErrors,
      fieldInvalid,
      setShowValidation,
      formChrome: "edit" as const,
      lockedFields,
      isLocked: (field: string) => lockedFields.has(field),
    }),
    [
      draft,
      patch,
      setPhotos,
      showValidation,
      fieldErrors,
      fieldInvalid,
      lockedFields,
    ],
  );

  const ownerId = session?.userId;
  const forbidden = Boolean(
    listing && ownerId && listing.posterId !== ownerId,
  );
  const notLive = Boolean(listing && !forbidden && listing.status !== "active");

  const draftDirty = Boolean(
    baseline && editDraftComparable(draft) !== editDraftComparable(baseline),
  );

  const localDraft = useFormDraft<CreateListingDraft>({
    userId: ownerId,
    formId: `edit-listing:${listingId}`,
    enabled: Boolean(baseline && !forbidden && !notLive),
    value: draft,
    isDirty: draftDirty,
    isRestorable: (saved) =>
      Boolean(
        baseline && editDraftComparable(saved) !== editDraftComparable(baseline),
      ),
    onRestore: (saved) => {
      if (!baseline) return;
      const merged: CreateListingDraft = {
        ...saved,
        sharedValues: baseline.sharedValues,
        expectedPlaceUpdatedAt: baseline.expectedPlaceUpdatedAt,
      };
      dispatch({ type: "hydrate", draft: merged });
    },
    onDiscard: () => {
      if (baseline) {
        dispatch({ type: "hydrate", draft: baseline });
      }
    },
  });

  const markSavedBaseline = useCallback((saved: CreateListingDraft) => {
    setBaseline(saved);
  }, []);

  const meta: EditListingMeta = {
    loading: listingQuery.isLoading || sessionLoading,
    isError: listingQuery.isError,
    error: listingQuery.error,
    fetchStatus: sessionLoading ? "fetching" : listingQuery.fetchStatus,
    hasData: Boolean(listing),
    refetch: () => ownerQuery.refetch(),
    missing: listingQuery.isError || (!listingQuery.isLoading && !listing),
    forbidden,
    notLive,
    structuralLocked,
    baseline,
    title: listing?.title?.trim() || listing?.area || "Listing",
    pendingLocalDraft: localDraft.pendingDraft,
    continueLocalDraft: localDraft.continueDraft,
    discardLocalDraft: localDraft.startOver,
    clearLocalDraft: localDraft.clearSavedDraft,
    markSavedBaseline,
  };

  return (
    <EditMetaContext.Provider value={meta}>
      <ListingFormContext.Provider value={formValue}>
        {children}
      </ListingFormContext.Provider>
    </EditMetaContext.Provider>
  );
}

const EMPTY_LOCKED: ReadonlySet<string> = new Set();
