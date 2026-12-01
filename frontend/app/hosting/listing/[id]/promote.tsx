import { useLocalSearchParams } from "expo-router";
import { HostPromotionPage } from "@/components/web/host/HostPromotionPage";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function PromotionRoute() {
  const { id, published, product } = useLocalSearchParams<{
    id: string;
    published?: string;
    product?: string;
  }>();
  useSafeHardwareBack("/(poster)/(tabs)" as never);
  return (
    <HostPromotionPage
      listingId={id ?? ""}
      published={published === "1"}
      initialProduct={product}
    />
  );
}
