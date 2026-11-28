import { useEffect, useState } from "react";
import { H } from "../h";
import { NeuButton, NeuSurface } from "../NeuPrimitives";
import {
  useSearchLocationByArea,
  useSearchLocations,
} from "@/features/search/useSearchLocations";
import {
  ELECTRICITY_OPTIONS,
  LISTING_TYPE_OPTIONS,
  WATER_OPTIONS,
  electricityLabel,
  typeLabel,
  waterLabel,
  type AdminListing,
  type ElectricityStatus,
  type ListingEditPatch,
  type WaterStatus,
} from "./types";

type Props = {
  listing: AdminListing | null;
  draft: ListingEditPatch | null;
  onDraft: (draft: ListingEditPatch) => void;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
};

export function listingToEditPatch(listing: AdminListing): ListingEditPatch {
  return {
    title: listing.title,
    description: listing.description,
    area: listing.area,
    landmark: listing.landmark,
    monthlyRentUsd: listing.monthlyRentUsd,
    listingType: listing.listingType,
    contactName: listing.contactName,
    contactPhone: listing.contactPhone,
    whatsappNumber: listing.whatsappNumber,
    electricity: listing.electricity,
    water: listing.water,
    wifiIncluded: listing.wifiIncluded,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
  };
}

export function ListingEditDialog({
  listing,
  draft,
  onDraft,
  onCancel,
  onConfirm,
  busy,
}: Props) {
  const [areaOpen, setAreaOpen] = useState(false);
  const [areaQuery, setAreaQuery] = useState("");
  const locationsQuery = useSearchLocations(areaQuery, Boolean(listing && draft && areaOpen));
  const resolvedSelected = useSearchLocationByArea(draft?.area);

  useEffect(() => {
    setAreaOpen(false);
    setAreaQuery("");
  }, [listing?.id]);

  if (!listing || !draft) return null;

  const selectedLabel = resolvedSelected.data
    ? `${resolvedSelected.data.label.en} · ${resolvedSelected.data.secondaryLabel.en}`
    : draft.area;

  const canSubmit =
    !busy &&
    draft.title.trim().length >= 3 &&
    draft.area.trim().length >= 2 &&
    draft.description.trim().length >= 3 &&
    draft.contactName.trim().length >= 2 &&
    Number.isFinite(draft.monthlyRentUsd) &&
    draft.monthlyRentUsd > 0 &&
    draft.bedrooms >= 0 &&
    draft.bathrooms > 0;

  return (
    <H className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <H
        as="button"
        type="button"
        aria-label="Dismiss"
        className="admin-scrim absolute inset-0 cursor-pointer border-0"
        onClick={onCancel}
      />
      <NeuSurface
        className="relative flex max-h-[90dvh] w-full max-w-lg flex-col p-5 sm:p-6"
        as="section"
      >
        <H as="h2" className="shrink-0 font-display text-lg font-semibold text-clay-900">
          Edit listing details
        </H>
        <H as="p" className="mt-2 shrink-0 text-sm leading-relaxed text-clay-700">
          Mock edit via API-shaped source. Swap listingsSource to hit live admin later.
        </H>

        <H className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <Field
            label="Title"
            value={draft.title}
            onChange={(title) => onDraft({ ...draft, title })}
          />
          <H as="label" className="block">
            <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
              Description
            </H>
            <H
              as="textarea"
              rows={3}
              value={draft.description}
              onChange={(event: { target: { value: string } }) =>
                onDraft({ ...draft, description: event.target.value })
              }
              className="w-full resize-y rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-sm text-clay-900 shadow-neu-in-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
            />
          </H>
          <H className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <H className="relative block">
              <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
                Location
              </H>
              <H
                as="button"
                type="button"
                data-testid="admin-edit-area-trigger"
                onClick={() => setAreaOpen((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-left text-sm text-clay-900 shadow-neu-in-sm outline-none"
              >
                <H as="span" className="truncate">
                  {selectedLabel || "Select area…"}
                </H>
                <H as="span" className="ml-2 text-xs text-clay-500">
                  {areaOpen ? "▲" : "▼"}
                </H>
              </H>
              {areaOpen ? (
                <H
                  data-testid="admin-edit-area-menu"
                  className="mt-1.5 rounded-neu-md bg-white p-2 shadow-lg ring-1 ring-clay-200"
                >
                  <H
                    as="input"
                    type="text"
                    aria-label="Search area"
                    placeholder="Search area or town…"
                    value={areaQuery}
                    onChange={(event: { target: { value: string } }) =>
                      setAreaQuery(event.target.value)
                    }
                    className="mb-2 w-full rounded-md border border-clay-200 bg-clay-50 px-2.5 py-1.5 text-sm text-clay-900 outline-none focus:border-moss"
                  />
                  <H className="max-h-48 overflow-y-auto">
                    {locationsQuery.isLoading ? (
                      <H as="p" className="px-2 py-2 text-xs text-clay-500">
                        Loading areas…
                      </H>
                    ) : locationsQuery.items.length === 0 ? (
                      <H as="p" className="px-2 py-2 text-xs text-clay-500">
                        No matching areas.
                      </H>
                    ) : (
                      <>
                        {locationsQuery.items.map((item) => {
                          const selected =
                            draft.area.toLowerCase() === item.canonicalArea.toLowerCase();
                          return (
                            <H
                              as="button"
                              type="button"
                              key={item.id}
                              data-testid={`admin-edit-area-option-${item.slug}`}
                              onClick={() => {
                                onDraft({ ...draft, area: item.canonicalArea });
                                setAreaOpen(false);
                                setAreaQuery("");
                              }}
                              className={`flex w-full cursor-pointer items-baseline justify-between rounded-md border-0 px-2.5 py-2 text-left text-sm ${
                                selected
                                  ? "bg-moss/10 font-semibold text-clay-900"
                                  : "bg-transparent text-clay-800 hover:bg-clay-100"
                              }`}
                            >
                              <H as="span">{item.label.en}</H>
                              <H as="span" className="ml-2 text-xs text-clay-500">
                                {item.secondaryLabel.en}
                              </H>
                            </H>
                          );
                        })}
                        {locationsQuery.hasNextPage ? (
                          <H
                            as="button"
                            type="button"
                            onClick={() => void locationsQuery.fetchNextPage()}
                            className="mt-1 w-full cursor-pointer rounded-md border-0 bg-clay-50 py-1.5 text-xs font-medium text-moss hover:bg-clay-100"
                          >
                            {locationsQuery.isFetchingNextPage ? "Loading…" : "Load more areas"}
                          </H>
                        ) : null}
                      </>
                    )}
                  </H>
                </H>
              ) : null}
            </H>
            <Field
              label="Landmark"
              value={draft.landmark}
              onChange={(landmark) => onDraft({ ...draft, landmark })}
            />
          </H>
          <H className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="Monthly rent (USD)"
              value={String(draft.monthlyRentUsd)}
              onChange={(value) =>
                onDraft({ ...draft, monthlyRentUsd: Number(value) || 0 })
              }
            />
            <H as="label" className="block">
              <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
                Listing type
              </H>
              <H
                as="select"
                disabled
                value={draft.listingType}
                onChange={(event: { target: { value: string } }) =>
                  onDraft({ ...draft, listingType: event.target.value })
                }
                className="w-full rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-sm text-clay-900 shadow-neu-in-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
              >
                {LISTING_TYPE_OPTIONS.map((type) => (
                  <H as="option" key={type} value={type}>
                    {typeLabel(type)}
                  </H>
                ))}
              </H>
            </H>
          </H>
          <Field
            label="Contact name"
            value={draft.contactName}
            onChange={(contactName) => onDraft({ ...draft, contactName })}
          />
          <H className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="Phone"
              value={draft.contactPhone}
              onChange={(contactPhone) => onDraft({ ...draft, contactPhone })}
            />
            <Field
              label="WhatsApp"
              value={draft.whatsappNumber}
              onChange={(whatsappNumber) => onDraft({ ...draft, whatsappNumber })}
            />
          </H>
          <H className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <H as="label" className="block">
              <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
                Electricity
              </H>
              <H
                as="select"
                value={draft.electricity}
                onChange={(event: { target: { value: string } }) =>
                  onDraft({
                    ...draft,
                    electricity: event.target.value as ElectricityStatus,
                  })
                }
                className="w-full rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-sm text-clay-900 shadow-neu-in-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
              >
                {ELECTRICITY_OPTIONS.map((value) => (
                  <H as="option" key={value} value={value}>
                    {electricityLabel(value)}
                  </H>
                ))}
              </H>
            </H>
            <H as="label" className="block">
              <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
                Water
              </H>
              <H
                as="select"
                value={draft.water}
                onChange={(event: { target: { value: string } }) =>
                  onDraft({ ...draft, water: event.target.value as WaterStatus })
                }
                className="w-full rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-sm text-clay-900 shadow-neu-in-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
              >
                {WATER_OPTIONS.map((value) => (
                  <H as="option" key={value} value={value}>
                    {waterLabel(value)}
                  </H>
                ))}
              </H>
            </H>
          </H>
          <H className="grid grid-cols-3 gap-3">
            <Field
              label="Bedrooms"
              value={String(draft.bedrooms)}
              onChange={(value) =>
                onDraft({ ...draft, bedrooms: Number(value) || 0 })
              }
            />
            <Field
              label="Bathrooms"
              value={String(draft.bathrooms)}
              onChange={(value) =>
                onDraft({ ...draft, bathrooms: Number(value) || 0 })
              }
            />
            <H as="label" className="flex items-end gap-2 pb-2.5 text-sm text-clay-900">
              <H
                as="input"
                type="checkbox"
                checked={draft.wifiIncluded}
                onChange={(event: { target: { checked: boolean } }) =>
                  onDraft({ ...draft, wifiIncluded: event.target.checked })
                }
                className="h-4 w-4 accent-[var(--admin-moss)]"
              />
              Wi‑Fi included
            </H>
          </H>
        </H>

        <H className="mt-5 flex shrink-0 justify-end gap-2 border-t border-clay-200/70 pt-4">
          <NeuButton onClick={onCancel} disabled={busy}>
            Cancel
          </NeuButton>
          <NeuButton tone="moss" onClick={onConfirm} disabled={!canSubmit}>
            {busy ? "Saving…" : "Save changes"}
          </NeuButton>
        </H>
      </NeuSurface>
    </H>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <H as="label" className="block">
      <H as="span" className="mb-2 block text-sm font-medium text-clay-900">
        {label}
      </H>
      <H
        as="input"
        type="text"
        value={value}
        onChange={(event: { target: { value: string } }) =>
          onChange(event.target.value)
        }
        className="w-full rounded-neu-md border-0 bg-clay-100 px-3 py-2.5 text-sm text-clay-900 shadow-neu-in-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
      />
    </H>
  );
}
