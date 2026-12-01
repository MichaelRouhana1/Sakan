import { useLocalSearchParams } from "expo-router";
import { ListingDetailMobile } from "@/components/listings/detail/ListingDetailMobile";
import type { Listing } from "@/types/listing";

export default function RenterListingDetailScreen({
  listingId,
  onClose,
  onSelectListing,
}: {
  listingId?: string;
  onClose?: () => void;
  onSelectListing?: (listing: Listing) => void;
} = {}) {
  const { id: paramId } = useLocalSearchParams<{ id: string }>();
  const id = listingId ?? paramId;
  return (
    <ListingDetailMobile
      listingId={id}
      onClose={onClose}
      onSelectListing={onSelectListing}
    />
  );
}
