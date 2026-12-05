import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FeaturedMapTag } from "@/components/listings/FeaturedMapTag";
import { ListingPhotoImage } from "@/components/listings/ListingPhotoImage";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { rememberPlacement } from "@/features/promotions/activity";
import { useIsSaved, useToggleSaved } from "@/features/saved/useSavedListings";
import { resolvedElectricityCardBadge } from "@/lib/listingCardBadges";
import { listingCardSubtitle, listingCardTitle } from "@/lib/listingCardMeta";
import { type MapPinGroup, mapPinPriceLabel } from "@/lib/mapPinGroups";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { mapboxAnchorForSide, toLngLat, type AmberPopupSide, type MapboxGL, type MapboxMap } from "@/lib/studentlyMapbox.web";
import { highlightedPinPopupOffset } from "@/lib/webMapPinImages.web";
import type { Listing } from "@/types/listing";

export function DesktopMapPinPopup({ map, gl, group, side, children }: {
  map: MapboxMap;
  gl: MapboxGL;
  group: MapPinGroup;
  side?: AmberPopupSide;
  children: ReactNode;
}) {
  const [mount] = useState(() => document.createElement("div"));
  const popupRef = useRef<InstanceType<MapboxGL["Popup"]> | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const popup = new gl.Popup({
      closeButton: false,
      closeOnClick: false,
      focusAfterOpen: false,
      className: "studently-listing-pin-popup",
      maxWidth: "none",
      anchor: side ? mapboxAnchorForSide(side) : undefined,
    }).setDOMContent(mount);
    popupRef.current = popup;
    const resize = new ResizeObserver(() => {
      if (popup.isOpen()) popup.setLngLat(popup.getLngLat());
    });
    resize.observe(mount);
    return () => {
      const focused = document.activeElement;
      previousFocus.current = focused instanceof HTMLElement && mount.contains(focused) ? focused : null;
      resize.disconnect();
      popup.remove();
      popupRef.current = null;
    };
  }, [gl, mount, side]);

  const { lat, lng } = group;
  const label = mapPinPriceLabel(group);
  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;
    const above = highlightedPinPopupOffset(label, "n");
    const below = highlightedPinPopupOffset(label, "s");
    popup.setOffset(side ? highlightedPinPopupOffset(label, side) : {
      bottom: above, "bottom-left": above, "bottom-right": above,
      top: below, "top-left": below, "top-right": below,
      left: highlightedPinPopupOffset(label, "e"),
      right: highlightedPinPopupOffset(label, "w"),
    }).setLngLat(toLngLat({ lat, lng }));
    if (!popup.isOpen()) {
      popup.addTo(map);
      if (mount.contains(previousFocus.current)) previousFocus.current?.focus({ preventScroll: true });
      previousFocus.current = null;
    }
  }, [gl, label, lat, lng, map, mount, side]);

  return createPortal(children, mount);
}

export function MapPinListingCarousel({ group, listingId, mobile, onSelect, onClose, onInsetChange, onOpenListing }: {
  group: MapPinGroup;
  listingId: string;
  mobile: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
  onInsetChange: (height: number) => void;
  onOpenListing?: (listing: Listing) => void;
}) {
  const router = useRouter();
  const { size: designSize } = useDesktopDesign();
  const favoriteSize = designSize(32);
  const host = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { listings } = group;
  const count = listings.length;
  const index = Math.max(0, listings.findIndex((listing) => listing.id === listingId));
  const currentListing = listings[index]!;
  const { data: saved } = useIsSaved(currentListing.id);
  const toggleSaved = useToggleSaved();
  const multiple = count > 1;
  const choose = (next: number) => {
    const listing = listings[next];
    if (listing && listing.id !== listingId) onSelect(listing.id);
  };

  useEffect(() => {
    const node = host.current;
    if (!mobile || !node) return;
    const measure = () => {
      const bounds = node.getBoundingClientRect();
      onInsetChange((node.parentElement?.getBoundingClientRect().bottom ?? bounds.bottom) - bounds.top);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => {
      observer.disconnect();
      onInsetChange(0);
    };
  }, [mobile, onInsetChange]);

  useLayoutEffect(() => {
    const node = track.current;
    if (!mobile || !multiple || !node) return;
    const align = () => {
      const slide = node.children[index] as HTMLElement | undefined;
      const first = node.firstElementChild as HTMLElement | null;
      if (slide && first && Math.abs(node.scrollLeft - (slide.offsetLeft - first.offsetLeft)) > 1) {
        node.scrollLeft = slide.offsetLeft - first.offsetLeft;
      }
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (scrollTimer.current !== null) clearTimeout(scrollTimer.current);
    };
  }, [index, mobile, multiple]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], [role='dialog']")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (!mobile && multiple && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        event.stopPropagation();
        const next = listings[index + (event.key === "ArrowLeft" ? -1 : 1)];
        if (next) onSelect(next.id);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [index, listings, mobile, multiple, onClose, onSelect]);

  const syncScroll = () => {
    if (scrollTimer.current !== null) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      scrollTimer.current = null;
      const node = track.current;
      const first = node?.children[0] as HTMLElement | undefined;
      const second = node?.children[1] as HTMLElement | undefined;
      if (!node || !first || !second) return;
      const stride = second.offsetLeft - first.offsetLeft;
      if (stride > 0) choose(Math.round(node.scrollLeft / stride));
    }, 100);
  };

  const firstDot = Math.max(0, Math.min(index - 2, count - 5));
  const dots = listings.slice(firstDot, firstDot + 5);
  const card = (listing: Listing) => {
    const title = listingCardTitle(listing);
    const price = `$${listing.monthlyRentUsd.toLocaleString("en-US")}`;
    const power = resolvedElectricityCardBadge(listing);
    const cover = resolveMediaUrl(listing.coverUrl || listing.photos?.[0]?.url);
    return (
      <div className="studently-amber-popup-card" data-testid="map-pin-listing-card">
        <a
          className="studently-popup-body-link"
          href={`/listing/${encodeURIComponent(listing.id)}`}
          aria-label={`${listing.isFeatured ? "Featured listing, " : ""}${title}, ${price} per month`}
          draggable={false}
          onClick={(event) => {
            if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            if (onOpenListing) onOpenListing(listing);
            else {
              rememberPlacement(listing);
              router.push({ pathname: "/(renter)/listing/[id]", params: { id: listing.id } });
            }
          }}
        >
          <div className="studently-popup-media" data-testid="map-pin-cover">
            <ListingPhotoImage uri={cover} style={{ width: "100%", height: "100%" }} accessible={false} />
          </div>
          <div className="studently-popup-body">
            {listing.isFeatured ? <FeaturedMapTag /> : null}
            <div className="studently-popup-title">{title}</div>
            <div className="studently-popup-subtitle">{listingCardSubtitle(listing)}</div>
            <div className="studently-popup-price"><strong>{price}</strong> <span className="unit">/ month</span></div>
            {power ? <div className="studently-popup-electricity">{power.label}</div> : null}
          </div>
        </a>
        {listing.id === currentListing.id ? (
          <div className="studently-popup-favorite" key={listing.id}>
            <FavoriteButton
              saved={saved}
              onPress={() => toggleSaved.mutate(listing)}
              iconSize={16}
              style={{ width: favoriteSize, height: favoriteSize, borderRadius: favoriteSize / 2 }}
            />
          </div>
        ) : null}
        {!mobile && !multiple ? (
          <button type="button" className="studently-popup-close-btn" aria-label="Close listing preview" onClick={onClose}>
            <Ionicons name="close" size={14} aria-hidden />
          </button>
        ) : null}
      </div>
    );
  };

  const toolbar = mobile || multiple ? (
    <div className="studently-pin-toolbar">
      {multiple ? <span className="studently-pin-count" role="status">{index + 1} of {count}</span> : <span>Selected accommodation</span>}
      {multiple ? (
        <div className="studently-pin-pagination" role="group" aria-label="Choose a listing">
          <button type="button" aria-label="Previous listing" aria-disabled={index === 0} onClick={() => choose(index - 1)}>
            <Ionicons name="chevron-back" size={16} aria-hidden />
          </button>
          {!mobile && dots.map((listing, dot) => (
            <button
              type="button" key={listing.id} className="studently-pin-dot"
              aria-label={`Go to listing ${firstDot + dot + 1}`} aria-current={listing.id === listingId ? "true" : undefined}
              onClick={() => choose(firstDot + dot)}
            />
          ))}
          <button type="button" aria-label="Next listing" aria-disabled={index === count - 1} onClick={() => choose(index + 1)}>
            <Ionicons name="chevron-forward" size={16} aria-hidden />
          </button>
        </div>
      ) : null}
      <button type="button" className="studently-pin-close" aria-label="Close listing preview" onClick={onClose}>
        <Ionicons name="close" size={19} aria-hidden />
      </button>
    </div>
  ) : null;

  return (
    <section
      ref={host}
      className={`studently-pin-carousel${mobile ? " studently-pin-sheet" : multiple ? " studently-pin-popup-group" : ""}`}
      data-testid={mobile ? "mobile-map-selection" : "desktop-map-selection"}
      aria-label="Listings at this pin"
      aria-roledescription={multiple ? "carousel" : undefined}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <style>{carouselStyles}</style>
      {toolbar}
      {mobile && multiple ? (
        <div className="studently-pin-track" ref={track} onScroll={syncScroll} tabIndex={-1}>
          {listings.map((listing, i) => (
            <div className="studently-pin-slide" key={listing.id} inert={i !== index} aria-hidden={i !== index ? true : undefined}>
              {Math.abs(i - index) <= 1 ? card(listing) : null}
            </div>
          ))}
        </div>
      ) : card(currentListing)}
    </section>
  );
}

const carouselStyles = `
  .studently-mapbox-map .studently-listing-pin-popup { z-index: 1100; }
  .studently-listing-pin-popup .mapboxgl-popup-content {
    padding: 0; background: var(--sk-surface); border-radius: 16px; overflow: hidden;
    border: 1px solid var(--sk-bg-wash);
    box-shadow: 0 10px 24px rgba(18,24,38,.14);
  }
  .studently-pin-carousel {
    display: flex; flex-direction: column; width: calc(240px * var(--sk-desktop-scale, 1));
    max-width: 100%; box-sizing: border-box;
    color: var(--sk-ink); font: 600 13px/1.3 DMSans_600SemiBold, "DM Sans", system-ui, sans-serif;
  }
  .studently-pin-carousel .studently-amber-popup-card { width: 100%; border-radius: 0; }
  .studently-popup-favorite {
    position: absolute; inset-block-start: 8px; inset-inline-end: 8px; z-index: 1;
    border-radius: 50%; box-shadow: 0 2px 6px rgba(18,24,38,.12);
  }
  .studently-pin-carousel .studently-popup-close-btn { inset-inline: 10px auto; }
  .studently-pin-toolbar {
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 6px;
    min-height: 40px; padding-inline: 12px 4px; border-bottom: 1px solid var(--sk-bg-wash);
  }
  .studently-pin-toolbar > span:not(.studently-pin-count) { grid-column: span 2; }
  .studently-pin-popup-group { width: calc(240px * var(--sk-desktop-scale, 1) + 12px); padding: 0 6px 6px; }
  .studently-pin-popup-group .studently-pin-toolbar { min-height: 42px; padding-inline: 6px 0; border-bottom: 0; }
  .studently-pin-popup-group .studently-amber-popup-card {
    box-sizing: border-box; border: 1px solid var(--sk-bg-wash); border-radius: 12px;
  }
  .studently-pin-count { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .studently-pin-pagination { display: flex; align-items: center; margin: 0 auto; }
  .studently-pin-toolbar button {
    display: grid; place-items: center; border: 0; border-radius: 8px;
    width: 30px; height: 32px; padding: 0; cursor: pointer;
    background: transparent; color: var(--sk-ink); touch-action: manipulation;
  }
  .studently-pin-toolbar button:hover { background: var(--sk-bg-wash); }
  .studently-pin-carousel :is(a, button):focus-visible { outline: 2px solid var(--sk-primary); outline-offset: -2px; }
  .studently-pin-toolbar button[aria-disabled="true"] { opacity: .35; background: transparent; cursor: default; }
  .studently-pin-toolbar .studently-pin-dot { width: 16px; }
  .studently-pin-dot::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--sk-muted); }
  .studently-pin-dot[aria-current="true"]::before { width: 8px; height: 8px; background: var(--sk-primary); }
  .studently-pin-toolbar .studently-pin-close { grid-column: 3; justify-self: end; }
  .studently-pin-sheet {
    position: absolute; z-index: 1100; inset-inline: 12px; bottom: max(36px, calc(env(safe-area-inset-bottom) + 12px));
    width: auto; max-width: 520px; margin-inline: auto; max-height: 45%; overflow: auto; overscroll-behavior: contain;
    background: var(--sk-surface); border: 1px solid var(--sk-border); border-radius: 16px;
    box-shadow: 0 8px 24px rgba(18,24,38,.16);
  }
  .studently-pin-sheet .studently-pin-toolbar { position: sticky; top: 0; z-index: 1; min-height: 48px; padding-inline: 14px 4px; background: var(--sk-surface); }
  .studently-pin-sheet .studently-pin-toolbar button { width: 44px; height: 44px; }
  .studently-pin-sheet .studently-popup-body-link { display: flex; min-height: 116px; }
  .studently-pin-sheet .studently-popup-media { width: 104px; height: auto; flex-shrink: 0; }
  .studently-pin-sheet .studently-popup-favorite { inset-inline-end: calc(100% - 104px + 8px); }
  .studently-pin-sheet .studently-popup-body { flex: 1; min-width: 0; }
  .studently-pin-sheet .studently-popup-title,
  .studently-pin-sheet .studently-popup-subtitle { white-space: normal; overflow-wrap: anywhere; }
  .studently-pin-track {
    --slide-peek: 24px; --slide-gap: 2px;
    display: flex; position: relative; gap: var(--slide-gap); background: var(--sk-bg-wash);
    overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; scroll-snap-type: x mandatory;
  }
  .studently-pin-slide { flex: 0 0 calc(100% - var(--slide-peek) - var(--slide-gap)); min-width: 0; display: flex; scroll-snap-align: start; scroll-snap-stop: always; }
  .studently-pin-slide:last-child { scroll-snap-align: end; }
`;
