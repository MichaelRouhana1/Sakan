export type UserRole = "renter" | "poster";

export type UserAccountStatus = "active" | "restricted" | "banned";

export type UserGender = "male" | "female";

export type UserCampus = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  displayName: string;
  institutionName: string | null;
  institutionShortName: string | null;
  institutionSlug: string | null;
  logoUrl: string | null;
};

export type User = {
  id: string;
  clerkId?: string | null;
  analyticsOptOut?: boolean;
  phone: string | null;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | null;
  emailVerifiedAt?: string | null;
  campusId?: string | null;
  campus?: UserCampus | null;
  role: UserRole;
  /** Server-computed staff flag from GET /api/users/me; read-only. */
  isAdmin?: boolean;
  postCredits: number;
  boostCredits: number;
  freeCreditClaimed: boolean;
  accountStatus: UserAccountStatus;
  expiryPushEnabled?: boolean;
  expiryEmailEnabled?: boolean;
  savedPriceDropPushEnabled?: boolean;
  savedAvailabilityPushEnabled?: boolean;
  campusDigestPushEnabled?: boolean;
  areaAlertsPushEnabled?: boolean;
  phoneVerifiedAt?: string | null; // legacy unused field; auth is Clerk
  gender: UserGender | null;
  createdAt: string;
  updatedAt: string;
};
