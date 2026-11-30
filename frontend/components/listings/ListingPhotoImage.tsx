import { useEffect, useState } from "react";
import {
  Image,
  type ImageContentFit,
  type ImageErrorEventData,
  type ImageLoadEventData,
  type ImageProps,
  type ImageStyle,
} from "expo-image";
import type { StyleProp } from "react-native";

export const LISTING_BED_PLACEHOLDER = require("@/assets/images/listing-bed-placeholder.png");

type Props = {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  cachePolicy?: ImageProps["cachePolicy"];
  transition?: number;
  accessible?: boolean;
  testID?: string;
  fallbackTestID?: string;
  accessibilityLabel?: string;
  onLoad?: (event: ImageLoadEventData) => void;
  onError?: (event: ImageErrorEventData) => void;
};

/**
 * Listing photo with automatic fallback to the bundled grey bed illustration
 * whenever a URL is missing or fails to load (for example, while offline).
 */
export function ListingPhotoImage({
  uri,
  style,
  contentFit = "cover",
  cachePolicy,
  transition,
  accessible,
  testID,
  fallbackTestID = "listing-photo-fallback",
  accessibilityLabel = "Listing photo",
  onLoad,
  onError,
}: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (!uri || failed) {
    return (
      <Image
        source={LISTING_BED_PLACEHOLDER}
        style={style}
        contentFit={contentFit}
        accessible={accessible}
        testID={fallbackTestID}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit={contentFit}
      cachePolicy={cachePolicy}
      transition={transition}
      accessible={accessible}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onLoad={onLoad}
      onError={(event) => {
        setFailed(true);
        onError?.(event);
      }}
    />
  );
}
