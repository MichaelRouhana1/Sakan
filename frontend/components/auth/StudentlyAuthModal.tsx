import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, useClerk, useOAuth } from "@clerk/expo";
import { track } from "@/features/analytics/analytics";
import type { AnalyticsEvents } from "@/features/analytics/events";
import * as WebBrowser from "expo-web-browser";

import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { PasswordStrengthMeter } from "@/components/auth/PasswordStrengthMeter";
import { DesktopDesignProvider } from "@/components/ui/DesktopDesign";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { CompactConnectionToast } from "@/components/network/ConnectionToast";
import { AuthModalSkeleton, ContentFadeReveal } from "@/components/network/SkeletonPulse";
import { Studently } from "@/constants/theme";
import { NETWORK_COPY, OFFLINE_MANUAL_RETRY_FEEDBACK_MS } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useSuppressMobileFooter } from "@/features/navigation/mobileFooterStore";
import { classifyRequestError } from "@/lib/networkError";
import { studentlyShadow } from "@/lib/studentlyShadow";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { UserApiError } from "@/features/auth/userApi";
import {
  activateClerkSession,
  completeOAuthSession,
  isAlreadySignedInError,
  startWebOAuthRedirect,
} from "@/lib/clerkAuth";
import {
  CLERK_SETUP_MESSAGE,
  useClerkEnabled,
} from "@/lib/clerkEnabled";
import {
  passwordMeetsPolicy,
  passwordMismatch,
} from "@/lib/passwordStrength";
import {
  getLastAuthProvider,
  setLastAuthProvider,
  setPendingAuthProvider,
  type AuthProvider,
} from "@/lib/session";

if (Platform.OS !== "web") {
  WebBrowser.maybeCompleteAuthSession();
}

type Props = {
  visible: boolean;
  onClose: () => void;
  onSuccess?: (userId: string) => void;
  title?: string;
  trigger?: AnalyticsEvents["auth_screen_viewed"]["trigger"];
};

type AuthMode = "signIn" | "signUp";
type SignUpStep = "email" | "verify";
type SignInStep = "credentials" | "verify";
type ResetStep = "email" | "code" | "password";
type SignInCodeFactor = "first" | "second";

type ClerkEmailFactor = { strategy?: string; emailAddressId?: string };

function emailCodeFactor(factors: ClerkEmailFactor[] | null | undefined) {
  return factors?.find((factor) => factor.strategy === "email_code");
}

/** Password can finish, or Clerk can ask for an email code (client trust or another factor). */
async function prepareSignInEmailCode(signIn: {
  status: string | null;
  supportedFirstFactors: ClerkEmailFactor[] | null;
  supportedSecondFactors: ClerkEmailFactor[] | null;
  prepareFirstFactor: (params: {
    strategy: "email_code";
    emailAddressId: string;
  }) => Promise<unknown>;
  prepareSecondFactor: (params: {
    strategy: "email_code";
    emailAddressId?: string;
  }) => Promise<unknown>;
}): Promise<SignInCodeFactor | null> {
  const status = signIn.status ?? "";
  if (status === "needs_first_factor") {
    const factor = emailCodeFactor(signIn.supportedFirstFactors);
    if (!factor?.emailAddressId) return null;
    await signIn.prepareFirstFactor({
      strategy: "email_code",
      emailAddressId: factor.emailAddressId,
    });
    return "first";
  }
  if (status === "needs_second_factor" || status === "needs_client_trust") {
    const factor = emailCodeFactor(signIn.supportedSecondFactors);
    if (factor?.emailAddressId) {
      await signIn.prepareSecondFactor({
        strategy: "email_code",
        emailAddressId: factor.emailAddressId,
      });
    } else {
      await signIn.prepareSecondFactor({ strategy: "email_code" });
    }
    return "second";
  }
  return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CODE_WRONG =
  "That code doesn't match the latest email. Use the newest message, or tap Resend code.";
const CODE_LOCKED =
  "Too many tries. This code is no longer valid — tap Resend code and use only that email.";
const CODE_EXPIRED = "That code expired. Tap Resend code and use the new email.";
const CODE_RATE =
  "Too many attempts right now. Wait a minute, then tap Resend code.";

type ClerkAPIErrorLike = {
  code?: string;
  message?: string;
  longMessage?: string;
  long_message?: string;
};

function clerkErrors(err: unknown): ClerkAPIErrorLike[] {
  const anyErr = err as { errors?: ClerkAPIErrorLike[]; message?: string; code?: string };
  if (Array.isArray(anyErr?.errors) && anyErr.errors.length > 0) return anyErr.errors;
  if (anyErr?.code || anyErr?.message) return [anyErr];
  return [];
}

function clerkErrorCode(err: unknown): string {
  return clerkErrors(err)[0]?.code ?? "";
}

function clerkErrorMessage(err: unknown, fallback: string): string {
  const first = clerkErrors(err)[0];
  const long = first?.longMessage || first?.long_message;
  if (long?.trim()) return long.trim();
  const short = first?.message?.trim();
  // Clerk's short message is a fragment ("is incorrect", "failed") meant to follow a field label.
  if (short && !/^(is incorrect|incorrect|failed)$/i.test(short)) return short;
  return fallback;
}

function verificationAttemptError(err: unknown): { message: string; lock: boolean } {
  const first = clerkErrors(err)[0];
  const code = first?.code ?? "";
  const short = first?.message?.trim() ?? "";
  const long = clerkErrorMessage(err, "");
  if (
    code === "verification_failed" ||
    /^failed$/i.test(short) ||
    /too many failed attempts/i.test(long)
  ) {
    return { message: CODE_LOCKED, lock: true };
  }
  if (code === "verification_expired" || /expired/i.test(long) || /expired/i.test(short)) {
    return { message: CODE_EXPIRED, lock: true };
  }
  if (code === "too_many_requests" || code === "rate_limit_exceeded") {
    return { message: CODE_RATE, lock: true };
  }
  if (
    code === "form_code_incorrect" ||
    /^is incorrect$/i.test(short) ||
    /incorrect/i.test(long)
  ) {
    return { message: CODE_WRONG, lock: false };
  }
  return {
    message: long || "That code was not accepted. Tap Resend code and try the newest email.",
    lock: false,
  };
}

function isBreachedPassword(err: unknown): boolean {
  return clerkErrors(err).some(({ code }) =>
    code === "form_password_pwned" || code === "form_password_compromised"
  );
}

function isExistingIdentifier(err: unknown): boolean {
  return clerkErrors(err).some(({ code }) =>
    code === "form_identifier_exists" || code === "form_identifier_exists_with_another_account" ||
    code === "form_already_exists"
  );
}

function passwordFieldError(err: unknown): string | null {
  if (isBreachedPassword(err)) return "This password appeared in a data breach. Choose a different password.";
  const code = clerkErrorCode(err);
  const meta = (err as { errors?: { meta?: { paramName?: string; param_name?: string } }[] })?.errors?.[0]?.meta;
  if (code.startsWith("form_password_") ||
      code.startsWith("form_param_") && (meta?.paramName ?? meta?.param_name) === "password") {
    return clerkErrorMessage(err, "Choose a stronger password.");
  }
  return null;
}

function ClerkOAuthSection({
  loading,
  lastUsedProvider,
  setLoading,
  setError,
  onOfflineError,
  onOAuthComplete,
  signUp,
}: {
  loading: boolean;
  lastUsedProvider: AuthProvider | null;
  setLoading: (value: boolean) => void;
  setError: (value: string | null) => void;
  onOfflineError: () => void;
  onOAuthComplete: (provider: AuthProvider) => Promise<void>;
  signUp: boolean;
}) {
  const clerk = useClerk();
  const { logout } = useAuthSession();
  const { isOnline } = useNetwork();
  const { startOAuthFlow: startGoogleOAuth } = useOAuth({
    strategy: "oauth_google",
  });
  const { startOAuthFlow: startFacebookOAuth } = useOAuth({
    strategy: "oauth_facebook",
  });
  const { startOAuthFlow: startAppleOAuth } = useOAuth({
    strategy: "oauth_apple",
  });

  const renderLastUsedBadge = (provider: AuthProvider) => {
    if (lastUsedProvider !== provider) return null;
    return (
      <View style={styles.lastUsedBadge}>
        <Text style={styles.lastUsedText}>Last used</Text>
      </View>
    );
  };

  const handleOAuth = async (provider: "google" | "facebook" | "apple") => {
    if (signUp) track("auth_signup_started", { method: provider });
    setLoading(true);
    setError(null);

    try {
      await setPendingAuthProvider(provider);

      if (Platform.OS === "web" && typeof window !== "undefined") {
        await startWebOAuthRedirect(
          clerk,
          `oauth_${provider}`,
          `${window.location.origin}/oauth-native-callback`,
        );
        return;
      }

      let startFlow = startGoogleOAuth;
      if (provider === "facebook") startFlow = startFacebookOAuth;
      if (provider === "apple") startFlow = startAppleOAuth;

      const res = await startFlow();
      if (
        res.authSessionResult?.type === "cancel" ||
        res.authSessionResult?.type === "dismiss"
      ) {
        return;
      }
      const activated = await completeOAuthSession(clerk, res);

      if (activated || clerk?.session) {
        await onOAuthComplete(provider);
        return;
      }

      throw new Error(
        `${provider} authentication did not finish. Try again.`,
      );
    } catch (err: unknown) {
      const errKind = classifyRequestError(err, isOnline);
      if (errKind === "offline") {
        onOfflineError();
        return;
      }
      if (errKind === "server_error") {
        setError(`${NETWORK_COPY.serverTitle}. ${NETWORK_COPY.serverBody}`);
        return;
      }
      if (isAlreadySignedInError(err)) {
        try {
          await activateClerkSession(clerk);
          await onOAuthComplete(provider);
          return;
        } catch {
          await logout();
          setError("Signed out of the stuck session. Sign in again.");
          return;
        }
      }
      setError(
        clerkErrorMessage(
          err,
          `${provider} authentication failed. Please try again.`,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <View style={styles.socialCol}>
        <View style={styles.socialBtnWrapper}>
          <Pressable
            disabled={loading}
            style={({ pressed }) => [
              styles.socialBtn,
              pressed && styles.pressed,
              loading && styles.btnDisabled,
            ]}
            onPress={() => handleOAuth("google")}
          >
            <Ionicons name="logo-google" size={18} color="#EA4335" />
            <Text style={styles.socialBtnText}>Continue with Google</Text>
          </Pressable>
          {renderLastUsedBadge("google")}
        </View>

        <View style={styles.socialBtnWrapper}>
          <Pressable
            disabled={loading}
            style={({ pressed }) => [
              styles.socialBtn,
              pressed && styles.pressed,
              loading && styles.btnDisabled,
            ]}
            onPress={() => handleOAuth("apple")}
          >
            <Ionicons name="logo-apple" size={18} color="#000000" />
            <Text style={styles.socialBtnText}>Continue with Apple</Text>
          </Pressable>
          {renderLastUsedBadge("apple")}
        </View>

        <View style={styles.socialBtnWrapper}>
          <Pressable
            disabled={loading}
            style={({ pressed }) => [
              styles.socialBtn,
              pressed && styles.pressed,
              loading && styles.btnDisabled,
            ]}
            onPress={() => handleOAuth("facebook")}
          >
            <Ionicons name="logo-facebook" size={18} color="#1877F2" />
            <Text style={styles.socialBtnText}>Continue with Facebook</Text>
          </Pressable>
          {renderLastUsedBadge("facebook")}
        </View>
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>or</Text>
        <View style={styles.dividerLine} />
      </View>
    </>
  );
}

export function StudentlyAuthModal({
  visible,
  onClose,
  onSuccess,
  title = "Sign in to Studently",
  trigger = "direct",
}: Props) {
  const clerkEnabled = useClerkEnabled();
  const { isOffline, refreshConnectivity } = useNetwork();
  const [retryingOffline, setRetryingOffline] = useState(false);
  useSuppressMobileFooter(visible);

  if (!visible) return null;

  if (!clerkEnabled) {
    const handleFallbackRetry = async () => {
      setRetryingOffline(true);
      const onlineNow = await refreshConnectivity();
      if (onlineNow) {
        setRetryingOffline(false);
        return;
      }
      setTimeout(() => setRetryingOffline(false), OFFLINE_MANUAL_RETRY_FEEDBACK_MS);
    };

    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            testID="auth-modal-card"
            style={[styles.modalCard, isOffline && styles.modalCardOffline]}
          >
            <View style={styles.modalScaleToggle}>
              <DesktopDesignProvider enabled={false}><DesktopScaleToggle showOnMobile /></DesktopDesignProvider>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color="#64748B" />
            </Pressable>
            <View style={styles.contentPadding}>
              <View style={styles.modalHeader}>
                <StudentlyLogo size={64} style={{ alignSelf: "center", marginBottom: 12 }} />
                <Text style={styles.title}>{title}</Text>
              </View>
              {isOffline ? (
                <AuthModalSkeleton />
              ) : (
                <Text style={styles.errorText}>{CLERK_SETUP_MESSAGE}</Text>
              )}
            </View>
            {visible && isOffline ? (
              <View style={styles.modalToastWrap}>
                <CompactConnectionToast
                  visible={visible}
                  message={NETWORK_COPY.toastOffline}
                  onRetry={() => void handleFallbackRetry()}
                  retrying={retryingOffline}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <StudentlyAuthModalClerk
      visible={visible}
      onClose={onClose}
      onSuccess={onSuccess}
      title={title}
      trigger={trigger}
    />
  );
}

function StudentlyAuthModalClerk({
  visible,
  onClose,
  onSuccess,
  title = "Sign in to Studently",
  trigger = "direct",
}: Props) {
  const clerk = useClerk();
  const { isLoaded: clerkReady } = useAuth();
  const { syncWithBackend } = useAuthSession();
  const { isOnline, isOffline, refreshConnectivity, subscribeReconnect } =
    useNetwork();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signIn");
  const [signUpStep, setSignUpStep] = useState<SignUpStep>("email");
  const [signInStep, setSignInStep] = useState<SignInStep>("credentials");
  const [signInFactor, setSignInFactor] = useState<SignInCodeFactor>("second");
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [rejectedCode, setRejectedCode] = useState<string | null>(null);
  const [codeLocked, setCodeLocked] = useState(false);
  const [resetStep, setResetStep] = useState<ResetStep | null>(null);
  const [authNotice, setAuthNotice] = useState<"breached" | "existing" | null>(null);
  const resetPending = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalErrorKind, setModalErrorKind] = useState<
    "offline" | "server_error" | null
  >(null);
  const [retryingOffline, setRetryingOffline] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [lastUsedProvider, setLastUsedProvider] = useState<AuthProvider | null>(
    null,
  );
  const completed = useRef(false);
  useEffect(() => {
    if (!visible) return;
    completed.current = false;
    track("auth_screen_viewed", { mode: authMode === "signIn" ? "sign_in" : "sign_up", trigger });
  }, [visible, authMode, trigger]);
  useEffect(() => {
    if (visible && authMode === "signUp" && signUpStep === "verify") track("auth_signup_otp_viewed", { method: "email_otp" });
  }, [visible, authMode, signUpStep]);

  // Auto-recover when the connection returns while the modal is open.
  useEffect(() => {
    if (!visible) return;
    return subscribeReconnect(() => {
      setModalErrorKind(null);
      setRetryingOffline(false);
      setError((prev) =>
        prev && prev.startsWith(NETWORK_COPY.serverTitle) ? null : prev,
      );
    });
  }, [visible, subscribeReconnect]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    getLastAuthProvider().then((provider) => {
      if (!cancelled) setLastUsedProvider(provider);
    });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const handleClose = () => {
    if (!completed.current) track("auth_abandoned", { mode: authMode === "signIn" ? "sign_in" : "sign_up", last_step: resetStep === "code" || resetStep === "password" ? "verify" : authMode === "signUp" ? signUpStep : signInStep, had_error: Boolean(error || Object.keys(fieldErrors).length) });
    setError(null);
    setModalErrorKind(null);
    setRetryingOffline(false);
    setFieldErrors({});
    setLoading(false);
    setPassword("");
    setPasswordConfirm("");
    setVerificationCode("");
    setRejectedCode(null);
    setCodeLocked(false);
    setResetStep(null);
    setAuthNotice(null);
    resetPending.current = false;
    setShowPassword(false);
    setAuthMode("signIn");
    setSignUpStep("email");
    setSignInStep("credentials");
    setSignInFactor("second");
    setCodeNotice(null);
    setEmail("");
    onClose();
  };

  const handleModalOfflineRetry = async () => {
    setRetryingOffline(true);
    const onlineNow = await refreshConnectivity();
    if (onlineNow) {
      setModalErrorKind(null);
      setError(null);
      setRetryingOffline(false);
      return;
    }
    setTimeout(() => {
      setRetryingOffline(false);
    }, OFFLINE_MANUAL_RETRY_FEEDBACK_MS);
  };

  const handleTransportFailure = (err: unknown): boolean => {
    const kind = classifyRequestError(err, isOnline);
    if (kind === "offline") {
      setModalErrorKind("offline");
      setError(null);
      return true;
    }
    if (kind === "server_error") {
      setModalErrorKind("server_error");
      setError(`${NETWORK_COPY.serverTitle}. ${NETWORK_COPY.serverBody}`);
      return true;
    }
    return false;
  };

  const openSignInCodeStep = async (signIn: NonNullable<NonNullable<typeof clerk.client>["signIn"]>) => {
    const factor = await prepareSignInEmailCode(signIn);
    if (!factor) {
      setError("Sign-in could not be completed. Try again.");
      return false;
    }
    setAuthMode("signIn");
    setSignInFactor(factor);
    setVerificationCode("");
    setRejectedCode(null);
    setCodeLocked(false);
    setSignInStep("verify");
    setCodeNotice(null);
    setFieldErrors({});
    setError(null);
    return true;
  };

  const completeSignInAttempt = async (
    result: NonNullable<NonNullable<typeof clerk.client>["signIn"]>,
  ) => {
    if (result.status === "needs_new_password") {
      setPassword("");
      setAuthNotice("breached");
      return;
    }
    if (result.status === "complete" && result.createdSessionId) {
      const completedReset = resetPending.current;
      await setPendingAuthProvider("email");
      await activateClerkSession(clerk, result.createdSessionId);
      await finishAuth("email");
      if (completedReset) track("auth_password_reset_completed", {});
      return;
    }
    const opened = await openSignInCodeStep(result);
    if (!opened) return;
  };

  const finishAuth = async (provider: AuthProvider) => {
    await setLastAuthProvider(provider);
    setLastUsedProvider(provider);

    let me = await syncWithBackend();
    if (!me) {
      for (let attempt = 0; attempt < 4; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
        me = await syncWithBackend();
        if (me) break;
      }
    }

    if (!me) {
      throw new Error("Could not load your Studently account.");
    }
    onSuccess?.(me.id);
    completed.current = true;
    handleClose();
  };

  const handleOAuthComplete = async (provider: AuthProvider) => {
    try {
      await finishAuth(provider);
    } catch (err) {
      if (handleTransportFailure(err)) return;
      if (err instanceof UserApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not complete sign-in.");
      }
    }
  };

  const validateSignUpDetails = () => {
    const next: Record<string, string> = {};
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) next.email = "Email is required.";
    else if (!EMAIL_RE.test(trimmedEmail)) {
      next.email = "Enter a valid email address.";
    }
    if (!passwordMeetsPolicy(password)) {
      next.password =
        "Use 8+ characters with upper, lower, number, and a special character.";
    }
    if (!passwordConfirm) next.passwordConfirm = "Confirm your password.";
    else if (password !== passwordConfirm) {
      next.passwordConfirm = "Passwords do not match.";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const createSignUpAttempt = async () => {
    const emailAddress = email.trim().toLowerCase();
    // Clerk validates the password here, before we send an email code.
    await clerk.client!.signUp.create({ emailAddress, password });
  };

  const validateEmailPassword = () => {
    const next: Record<string, string> = {};
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) next.email = "Email is required.";
    else if (!EMAIL_RE.test(trimmedEmail)) {
      next.email = "Enter a valid email address.";
    }
    if (!password) next.password = "Password is required.";
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const finishExistingSession = async (provider: AuthProvider) => {
    await activateClerkSession(clerk);
    await finishAuth(provider);
  };

  const handleEmailSignIn = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signIn) return;
    if (!validateEmailPassword()) return;

    setLoading(true);
    setError(null);
    setAuthNotice(null);
    try {
      const result = await clerk.client.signIn.create({
        identifier: email.trim().toLowerCase(),
        password,
      });
      await completeSignInAttempt(result);
    } catch (err) {
      if (handleTransportFailure(err)) return;
      if (isBreachedPassword(err)) {
        setPassword("");
        setAuthNotice("breached");
        return;
      }
      if (isAlreadySignedInError(err)) {
        try {
          await finishExistingSession("email");
          return;
        } catch (inner) {
          if (handleTransportFailure(inner)) return;
          if (inner instanceof UserApiError) {
            setError(inner.message);
            return;
          }
        }
      }
      if (err instanceof UserApiError) {
        setError(err.message);
      } else {
        setError(clerkErrorMessage(err, "Could not sign in."));
      }
    } finally {
      setLoading(false);
    }
  };

  const openPasswordReset = () => {
    setAuthMode("signIn");
    setSignInStep("credentials");
    setResetStep("email");
    setAuthNotice(null);
    setPassword("");
    setPasswordConfirm("");
    setVerificationCode("");
    setShowPassword(false);
    setCodeLocked(false);
    setRejectedCode(null);
    setCodeNotice(null);
    setFieldErrors({});
    setError(null);
    resetPending.current = false;
  };

  const backToSignIn = () => {
    setResetStep(null);
    setAuthNotice(null);
    setAuthMode("signIn");
    setSignInStep("credentials");
    setPassword("");
    setPasswordConfirm("");
    setVerificationCode("");
    setFieldErrors({});
    setError(null);
    setCodeNotice(null);
    setCodeLocked(false);
    setRejectedCode(null);
    resetPending.current = false;
  };

  const sendResetCode = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signIn) return;
    const identifier = email.trim().toLowerCase();
    if (!EMAIL_RE.test(identifier)) {
      setFieldErrors({ email: "Enter a valid email address." });
      return;
    }
    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      await clerk.client.signIn.create({ strategy: "reset_password_email_code", identifier });
      if (!resetPending.current) track("auth_password_reset_started", {});
      resetPending.current = true;
      setResetStep("code");
      setVerificationCode("");
      setRejectedCode(null);
      setCodeLocked(false);
      setCodeNotice(null);
    } catch (err) {
      if (!handleTransportFailure(err)) setError(clerkErrorMessage(err, "Could not send the reset code."));
    } finally {
      setLoading(false);
    }
  };

  const advanceResetCode = () => {
    const code = verificationCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setFieldErrors({ code: "Enter the 6-digit verification code." });
      return;
    }
    if (codeLocked || rejectedCode === code) {
      setFieldErrors({ code: codeLocked ? CODE_LOCKED : CODE_WRONG });
      return;
    }
    setFieldErrors({});
    setError(null);
    setCodeNotice(null);
    setResetStep("password");
  };

  const submitResetPassword = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signIn) return;
    const errors: Record<string, string> = {};
    if (!passwordMeetsPolicy(password)) errors.password = "Use 8+ characters with upper, lower, number, and a special character.";
    if (!passwordConfirm || passwordConfirm !== password) errors.passwordConfirm = "Passwords must match.";
    if (Object.keys(errors).length) { setFieldErrors(errors); return; }
    setLoading(true);
    setError(null);
    setFieldErrors({});
    let result: NonNullable<NonNullable<typeof clerk.client>["signIn"]>;
    try {
      // Clerk verifies the code and sets the password in one first-factor attempt.
      result = await clerk.client.signIn.attemptFirstFactor({
        strategy: "reset_password_email_code", code: verificationCode.trim(), password,
      });
    } catch (err) {
      if (handleTransportFailure(err)) return;
      const passwordError = passwordFieldError(err);
      if (passwordError) { setFieldErrors({ password: passwordError }); return; }
      const attempt = verificationAttemptError(err);
      setResetStep("code");
      setPassword("");
      setPasswordConfirm("");
      setRejectedCode(verificationCode.trim());
      setCodeLocked(attempt.lock);
      setFieldErrors({ code: attempt.message });
      return;
    } finally {
      setLoading(false);
    }
    setPassword("");
    setPasswordConfirm("");
    setResetStep(null);
    setLoading(true);
    try {
      await completeSignInAttempt(result);
    } catch (err) {
      if (!handleTransportFailure(err)) setError(clerkErrorMessage(err, "Could not finish signing in."));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignIn = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signIn) return;
    const code = verificationCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setFieldErrors({ code: "Enter the 6-digit verification code." });
      return;
    }
    if (codeLocked) {
      setFieldErrors({ code: CODE_LOCKED });
      return;
    }
    if (rejectedCode === code) {
      setFieldErrors({ code: CODE_WRONG });
      return;
    }
    const signIn = clerk.client.signIn;
    const factorVerification = (
      signIn as {
        firstFactorVerification?: { status?: string | null };
        secondFactorVerification?: { status?: string | null };
      }
    )[signInFactor === "first" ? "firstFactorVerification" : "secondFactorVerification"];
    if (factorVerification?.status === "failed" || factorVerification?.status === "expired") {
      setCodeLocked(true);
      setFieldErrors({
        code: factorVerification.status === "expired" ? CODE_EXPIRED : CODE_LOCKED,
      });
      return;
    }
    setLoading(true);
    setError(null);
    setCodeNotice(null);
    setFieldErrors({});
    try {
      const result =
        signInFactor === "first"
          ? await signIn.attemptFirstFactor({ strategy: "email_code", code })
          : await signIn.attemptSecondFactor({ strategy: "email_code", code });
      await completeSignInAttempt(result);
    } catch (err) {
      if (handleTransportFailure(err)) return;
      if (isAlreadySignedInError(err)) {
        try {
          await finishExistingSession("email");
          return;
        } catch (inner) {
          setError(
            inner instanceof UserApiError
              ? inner.message
              : clerkErrorMessage(inner, "Could not sign in."),
          );
          return;
        }
      }
      const attempt = verificationAttemptError(err);
      if (attempt.lock) {
        setCodeLocked(true);
        setRejectedCode(null);
      } else if (attempt.message === CODE_WRONG) {
        setRejectedCode(code);
      }
      setFieldErrors({ code: attempt.message });
    } finally {
      setLoading(false);
    }
  };

  const handleResendSignInCode = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signIn) return;
    setLoading(true);
    setError(null);
    try {
      const factor = await prepareSignInEmailCode(clerk.client.signIn);
      if (!factor) {
        setError("Could not resend the code. Try again.");
        return;
      }
      setSignInFactor(factor);
      setVerificationCode("");
      setRejectedCode(null);
      setCodeLocked(false);
      setFieldErrors({});
      setCodeNotice(
        `We sent a new code to ${email.trim().toLowerCase()}. Earlier codes no longer work.`,
      );
    } catch (err) {
      if (handleTransportFailure(err)) return;
      const attempt = verificationAttemptError(err);
      if (attempt.lock || clerkErrorCode(err) === "too_many_requests") {
        setFieldErrors({ code: attempt.message });
      } else {
        setError(clerkErrorMessage(err, "Could not resend the code."));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignUp = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signUp) return;
    if (!validateSignUpDetails()) return;
    track("auth_signup_started", { method: "email_otp" });

    setLoading(true);
    setError(null);
    try {
      await setPendingAuthProvider("email");
      await createSignUpAttempt();
      await clerk.client.signUp.prepareEmailAddressVerification({
        strategy: "email_code",
      });
      setVerificationCode("");
      setRejectedCode(null);
      setCodeLocked(false);
      setCodeNotice(null);
      setSignUpStep("verify");
    } catch (err) {
      if (handleTransportFailure(err)) return;
      if (isExistingIdentifier(err)) {
        setPassword("");
        setPasswordConfirm("");
        setAuthNotice("existing");
        return;
      }
      const passwordError = passwordFieldError(err);
      if (passwordError) {
        setFieldErrors({ password: passwordError });
        return;
      }
      setError(clerkErrorMessage(err, "Could not start sign-up."));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignUp = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signUp) return;
    const code = verificationCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setFieldErrors({ code: "Enter the 6-digit verification code." });
      return;
    }

    if (codeLocked) {
      setFieldErrors({ code: CODE_LOCKED });
      return;
    }
    if (rejectedCode === code) {
      setFieldErrors({ code: CODE_WRONG });
      return;
    }
    const emailStatus =
      (
        clerk.client.signUp as {
          verifications?: { emailAddress?: { status?: string | null } };
        }
      ).verifications?.emailAddress?.status ?? "";
    if (emailStatus === "failed" || emailStatus === "expired") {
      setCodeLocked(true);
      setFieldErrors({
        code: emailStatus === "expired" ? CODE_EXPIRED : CODE_LOCKED,
      });
      return;
    }

    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await clerk.client.signUp.attemptEmailAddressVerification({
        code,
      });
      const sessionId = result.createdSessionId;
      if (result.status === "complete" && sessionId) {
        await activateClerkSession(clerk, sessionId);
        await finishAuth("email");
        return;
      }
      if (sessionId) {
        await activateClerkSession(clerk, sessionId);
        await finishAuth("email");
        return;
      }
      const missing =
        (result as { missingFields?: string[] }).missingFields ?? [];
      if (missing.includes("password")) setError("Please start sign-up again with a valid password.");
      else
      setError("Sign-up is not complete. Try again.");
    } catch (err) {
      if (handleTransportFailure(err)) return;
      if (isAlreadySignedInError(err)) {
        try {
          await finishExistingSession("email");
          return;
        } catch (inner) {
          setError(
            inner instanceof UserApiError
              ? inner.message
              : clerkErrorMessage(inner, "Could not finish sign-up."),
          );
          return;
        }
      }
      if (err instanceof UserApiError) {
        setError(err.message);
      } else {
        const attempt = verificationAttemptError(err);
        if (attempt.lock) {
          setCodeLocked(true);
          setRejectedCode(null);
        } else if (attempt.message === CODE_WRONG) {
          setRejectedCode(code);
        }
        setFieldErrors({ code: attempt.message });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (loading || !clerk.loaded || !clerk.client?.signUp) return;
    setLoading(true);
    setError(null);
    try {
      const signUp = clerk.client.signUp;
      const signupStatus = (signUp as { status?: string | null }).status;
      if (!signUp.id || signupStatus === "abandoned") {
        await createSignUpAttempt();
      }
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setVerificationCode("");
      setRejectedCode(null);
      setCodeLocked(false);
      setFieldErrors({});
      setCodeNotice(
        `We sent a new code to ${email.trim().toLowerCase()}. Earlier codes no longer work.`,
      );
    } catch (err) {
      if (handleTransportFailure(err)) return;
      const code = clerkErrorCode(err);
      if (
        code === "resource_not_found" ||
        code === "sign_up_forbidden_access" ||
        /abandoned/i.test(clerkErrorMessage(err, ""))
      ) {
        try {
          await createSignUpAttempt();
          await clerk.client.signUp.prepareEmailAddressVerification({
            strategy: "email_code",
          });
          setVerificationCode("");
          setRejectedCode(null);
          setCodeLocked(false);
          setFieldErrors({});
          setCodeNotice(
            `We sent a new code to ${email.trim().toLowerCase()}. Earlier codes no longer work.`,
          );
          return;
        } catch (inner) {
          setError(clerkErrorMessage(inner, "Could not resend code."));
          return;
        }
      }
      const attempt = verificationAttemptError(err);
      if (code === "too_many_requests" || code === "rate_limit_exceeded" || attempt.lock) {
        setFieldErrors({ code: attempt.message });
      } else {
        setError(clerkErrorMessage(err, "Could not resend code."));
      }
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  const verifyingSignIn = authMode === "signIn" && signInStep === "verify";
  const verifyingSignUp = authMode === "signUp" && signUpStep === "verify";

  const modalTitle = resetStep
    ? resetStep === "email" ? "Reset your password" : resetStep === "code" ? "Check your email" : "Set a new password"
    : authNotice === "existing" ? "You already have an account"
    : authNotice === "breached" ? "Reset your password"
    : verifyingSignIn
    ? "Check your email"
    : authMode === "signUp"
      ? signUpStep === "verify"
        ? "Verify your email"
        : "Create your account"
      : title;

  const modalSubtitle = resetStep === "email" ? "Enter your email to receive a password reset code."
    : resetStep === "code" ? `Enter the code sent to ${email.trim().toLowerCase()}`
    : resetStep === "password" ? "Choose a new password to finish signing in."
    : authNotice === "existing" ? "Sign in or reset your password to continue."
    : authNotice === "breached" ? "This password appeared in a data breach. Let's set a new one."
    : verifyingSignIn
    ? `Enter the code sent to ${email.trim().toLowerCase()}`
    : authMode === "signUp"
      ? signUpStep === "verify"
        ? `Enter the code sent to ${email.trim().toLowerCase()}`
        : "Enter your email and a password. We'll send a code next."
      : "Welcome back! Sign in to continue";

  const showOAuth =
    !resetStep && !authNotice && ((authMode === "signIn" && signInStep === "credentials") ||
    (authMode === "signUp" && signUpStep === "email"));
  const passwordReady =
    passwordMeetsPolicy(password) &&
    passwordConfirm.length > 0 &&
    password === passwordConfirm;
  const primaryDisabled =
    loading || !clerkReady ||
    (resetStep === "email" && !email.trim()) ||
    (resetStep === "code" && (codeLocked || verificationCode.length < 6 || verificationCode.trim() === rejectedCode)) ||
    (resetStep === "password" && !passwordReady) ||
    (!resetStep && authMode === "signIn" &&
      signInStep === "credentials" &&
      (!email.trim() || !password)) ||
    (verifyingSignIn &&
      (codeLocked ||
        verificationCode.length < 6 ||
        verificationCode.trim() === rejectedCode)) ||
    (authMode === "signUp" &&
      signUpStep === "email" &&
      (!email.trim() || !passwordReady)) ||
    (authMode === "signUp" &&
      signUpStep === "verify" &&
      (codeLocked ||
        verificationCode.length < 6 ||
        verificationCode.trim() === rejectedCode));

  const primaryLabel = resetStep === "email" ? "Send reset code"
    : resetStep === "code" ? "Continue"
    : resetStep === "password" ? "Set password and sign in"
    : verifyingSignIn
    ? "Verify email"
    : authMode === "signUp"
      ? signUpStep === "verify"
        ? "Verify email"
        : "Continue"
      : "Sign in";

  const showOfflineState = isOffline || modalErrorKind === "offline";
  const hasTypedInput =
    email.trim().length > 0 ||
    password.length > 0 ||
    verificationCode.length > 0;
  const showOfflineSkeleton = showOfflineState && !hasTypedInput;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <View
          testID="auth-modal-card"
          style={[styles.modalCard, showOfflineSkeleton && styles.modalCardOffline]}
        >
          <View style={styles.modalScaleToggle}>
            <DesktopDesignProvider enabled={false}><DesktopScaleToggle showOnMobile /></DesktopDesignProvider>
          </View>
          <Pressable
            onPress={handleClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color="#64748B" />
          </Pressable>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.contentPadding,
              showOfflineSkeleton && styles.contentPaddingOffline,
            ]}
          >
            <View style={styles.modalHeader}>
              <StudentlyLogo size={64} style={{ alignSelf: "center", marginBottom: 12 }} />
              <Text style={styles.title}>{modalTitle}</Text>
              {!showOfflineSkeleton ? (
                <Text style={styles.subtitle}>{modalSubtitle}</Text>
              ) : null}
            </View>

            {showOfflineSkeleton ? (
              <AuthModalSkeleton />
            ) : (
            <ContentFadeReveal style={styles.body}>
                {authNotice ? (
                  <>
                    {authNotice === "existing" ? (
                      <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={backToSignIn}>
                        <Text style={styles.primaryBtnText}>Sign in</Text>
                      </Pressable>
                    ) : null}
                    <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={openPasswordReset}>
                      <Text style={styles.primaryBtnText}>Reset password</Text>
                    </Pressable>
                    {authNotice === "breached" ? (
                      <Pressable style={styles.backLinkWrap} onPress={backToSignIn}>
                        <Text style={styles.backLink}>Back to sign in</Text>
                      </Pressable>
                    ) : null}
                  </>
                ) : <>
                {showOAuth ? (
                  <ClerkOAuthSection
                    signUp={authMode === "signUp"}
                    loading={loading || !clerkReady || showOfflineState}
                    lastUsedProvider={lastUsedProvider}
                    setLoading={setLoading}
                    setError={setError}
                    onOfflineError={() => {
                      setModalErrorKind("offline");
                      setError(null);
                    }}
                    onOAuthComplete={handleOAuthComplete}
                  />
                ) : null}

                {verifyingSignIn || verifyingSignUp || resetStep === "code" ? (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Verification code</Text>
                    <TextInput
                      value={verificationCode}
                      onChangeText={(value) => {
                        setVerificationCode(value);
                        setFieldErrors({});
                      }}
                      placeholder="6-digit code"
                      placeholderTextColor="#A1A1AA"
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[
                        styles.input,
                        fieldErrors.code ? styles.inputError : null,
                      ]}
                    />
                    {fieldErrors.code ? (
                      <Text style={styles.fieldErrorText}>
                        {fieldErrors.code}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {resetStep === "email" ? (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Email address</Text>
                    <TextInput value={email} onChangeText={setEmail} placeholder="Enter your email address"
                      placeholderTextColor="#A1A1AA" keyboardType="email-address" autoCapitalize="none"
                      autoCorrect={false} style={[styles.input, fieldErrors.email && styles.inputError]} />
                    {fieldErrors.email ? <Text style={styles.fieldErrorText}>{fieldErrors.email}</Text> : null}
                  </View>
                ) : null}
                {resetStep === "password" ? (
                  <>
                    <View style={styles.inputGroup}>
                      <View style={styles.passwordLabelRow}>
                        <Text style={styles.inputLabel}>New password</Text>
                        <Pressable onPress={() => setShowPassword((v) => !v)}>
                          <Text style={styles.showHideText}>{showPassword ? "HIDE" : "SHOW"}</Text>
                        </Pressable>
                      </View>
                      <TextInput value={password} onChangeText={setPassword} placeholder="Create a password"
                        placeholderTextColor="#A1A1AA" secureTextEntry={!showPassword} autoCapitalize="none"
                        autoCorrect={false} textContentType="newPassword"
                        style={[styles.input, fieldErrors.password && styles.inputError]} />
                      <PasswordStrengthMeter password={password} />
                      {fieldErrors.password ? <Text style={styles.fieldErrorText}>{fieldErrors.password}</Text> : null}
                    </View>
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Confirm password</Text>
                      <TextInput value={passwordConfirm} onChangeText={setPasswordConfirm} placeholder="Re-enter your password"
                        placeholderTextColor="#A1A1AA" secureTextEntry={!showPassword} autoCapitalize="none"
                        autoCorrect={false} textContentType="newPassword"
                        style={[styles.input, passwordMismatch(password, passwordConfirm) && styles.inputError]} />
                      {passwordMismatch(password, passwordConfirm) ? <Text style={styles.fieldErrorText}>Passwords do not match.</Text> : null}
                    </View>
                  </>
                ) : null}
                {!resetStep && ((authMode === "signIn" && signInStep === "credentials") ||
                (authMode === "signUp" && signUpStep === "email")) ? (
                  <>
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Email address</Text>
                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        placeholder="Enter your email address"
                        placeholderTextColor="#A1A1AA"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={[
                          styles.input,
                          fieldErrors.email ? styles.inputError : null,
                        ]}
                      />
                      {fieldErrors.email ? (
                        <Text style={styles.fieldErrorText}>
                          {fieldErrors.email}
                        </Text>
                      ) : null}
                    </View>

                    {authMode === "signIn" ? (
                      <View style={styles.inputGroup}>
                        <View style={styles.passwordLabelRow}>
                          <Text style={styles.inputLabel}>Password</Text>
                          <Pressable
                            onPress={() => setShowPassword((v) => !v)}
                            hitSlop={8}
                          >
                            <Text style={styles.showHideText}>
                              {showPassword ? "HIDE" : "SHOW"}
                            </Text>
                          </Pressable>
                        </View>
                        <TextInput
                          value={password}
                          onChangeText={setPassword}
                          placeholder="Enter your password"
                          placeholderTextColor="#A1A1AA"
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                          textContentType="password"
                          style={[
                            styles.input,
                            fieldErrors.password ? styles.inputError : null,
                          ]}
                        />
                        {fieldErrors.password ? (
                          <Text style={styles.fieldErrorText}>
                            {fieldErrors.password}
                          </Text>
                        ) : null}
                      </View>
                    ) : (
                      <>
                        <View style={styles.inputGroup}>
                          <View style={styles.passwordLabelRow}>
                            <Text style={styles.inputLabel}>Password</Text>
                            <Pressable
                              onPress={() => setShowPassword((v) => !v)}
                              hitSlop={8}
                            >
                              <Text style={styles.showHideText}>
                                {showPassword ? "HIDE" : "SHOW"}
                              </Text>
                            </Pressable>
                          </View>
                          <TextInput
                            value={password}
                            onChangeText={setPassword}
                            placeholder="Create a password"
                            placeholderTextColor="#A1A1AA"
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            textContentType="newPassword"
                            style={[
                              styles.input,
                              fieldErrors.password ? styles.inputError : null,
                            ]}
                          />
                          <PasswordStrengthMeter password={password} />
                          {fieldErrors.password ? (
                            <Text style={styles.fieldErrorText}>
                              {fieldErrors.password}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Confirm password</Text>
                          <TextInput
                            value={passwordConfirm}
                            onChangeText={setPasswordConfirm}
                            placeholder="Re-enter your password"
                            placeholderTextColor="#A1A1AA"
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            textContentType="newPassword"
                            style={[
                              styles.input,
                              fieldErrors.passwordConfirm ||
                              passwordMismatch(password, passwordConfirm)
                                ? styles.inputError
                                : null,
                            ]}
                          />
                          {fieldErrors.passwordConfirm ? (
                            <Text style={styles.fieldErrorText}>
                              {fieldErrors.passwordConfirm}
                            </Text>
                          ) : passwordMismatch(password, passwordConfirm) ? (
                            <Text style={styles.fieldErrorText}>
                              Passwords do not match.
                            </Text>
                          ) : null}
                        </View>
                        <View
                          nativeID="clerk-captcha"
                          accessibilityElementsHidden
                          importantForAccessibility="no-hide-descendants"
                          style={styles.captchaMount}
                        />
                      </>
                    )}
                  </>
                ) : null}

                {lastUsedProvider === "email" && showOAuth ? (
                  <Text style={styles.lastUsedHint}>
                    Email was last used on this device
                  </Text>
                ) : null}

                {codeNotice && !error ? (
                  <Text style={styles.lastUsedHint}>{codeNotice}</Text>
                ) : null}

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable
                  onPress={() => {
                    if (showOfflineState) return;
                    if (resetStep === "email") { void sendResetCode(); return; }
                    if (resetStep === "code") { advanceResetCode(); return; }
                    if (resetStep === "password") { void submitResetPassword(); return; }
                    if (verifyingSignIn) {
                      void handleVerifySignIn();
                      return;
                    }
                    if (authMode === "signUp" && signUpStep === "verify") {
                      void handleVerifySignUp();
                      return;
                    }
                    if (authMode === "signUp") {
                      void handleEmailSignUp();
                      return;
                    }
                    void handleEmailSignIn();
                  }}
                  disabled={primaryDisabled || showOfflineState}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    (primaryDisabled || showOfflineState) && styles.btnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  {loading || !clerkReady ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <View style={styles.btnRow}>
                      <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
                      <Text style={styles.btnChevron}>▸</Text>
                    </View>
                  )}
                </Pressable>

                {!resetStep && authMode === "signIn" && signInStep === "credentials" ? (
                  <Pressable accessibilityRole="button" style={styles.backLinkWrap} onPress={openPasswordReset}>
                    <Text style={styles.backLink}>Forgot password?</Text>
                  </Pressable>
                ) : null}
                {resetStep === "code" ? (
                  <Pressable accessibilityRole="button" style={styles.backLinkWrap} onPress={() => void sendResetCode()}>
                    <Text style={styles.backLink}>Resend code</Text>
                  </Pressable>
                ) : null}
                {resetStep === "password" ? (
                  <Pressable style={styles.backLinkWrap} onPress={() => {
                    setResetStep("code"); setPassword(""); setPasswordConfirm(""); setFieldErrors({}); setError(null);
                  }}>
                    <Text style={styles.backLink}>Back to code</Text>
                  </Pressable>
                ) : null}
                {resetStep ? (
                  <Pressable style={styles.backLinkWrap} onPress={backToSignIn}>
                    <Text style={styles.backLink}>Back to sign in</Text>
                  </Pressable>
                ) : null}

                {verifyingSignIn ? (
                  <>
                    <Pressable
                      onPress={() => void handleResendSignInCode()}
                      style={styles.backLinkWrap}
                    >
                      <Text style={[styles.backLink, codeLocked && styles.backLinkEmphasis]}>
                        Resend code
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSignInStep("credentials");
                        setVerificationCode("");
                        setRejectedCode(null);
                        setCodeLocked(false);
                        setCodeNotice(null);
                        setError(null);
                        setFieldErrors({});
                      }}
                      style={styles.backLinkWrap}
                    >
                      <Text style={styles.backLink}>Back to password</Text>
                    </Pressable>
                  </>
                ) : null}

                {authMode === "signUp" && signUpStep === "verify" ? (
                  <>
                    <Pressable
                      onPress={() => void handleResendCode()}
                      style={styles.backLinkWrap}
                    >
                      <Text style={[styles.backLink, codeLocked && styles.backLinkEmphasis]}>
                        Resend code
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSignUpStep("email");
                        setVerificationCode("");
                        setRejectedCode(null);
                        setCodeLocked(false);
                        setError(null);
                        setFieldErrors({});
                      }}
                      style={styles.backLinkWrap}
                    >
                      <Text style={styles.backLink}>Back</Text>
                    </Pressable>
                  </>
                ) : null}
                </>}
              </ContentFadeReveal>
            )}
          </ScrollView>

          {visible && showOfflineState ? (
            <View style={styles.modalToastWrap}>
              <CompactConnectionToast
                visible={visible}
                message={NETWORK_COPY.toastOffline}
                onRetry={() => void handleModalOfflineRetry()}
                retrying={retryingOffline}
              />
            </View>
          ) : null}

          {!showOfflineSkeleton && !resetStep && !authNotice && (authMode === "signIn" || signUpStep === "email") ? (
            <View style={styles.footerCard}>
              <Text style={styles.footerText}>
                {authMode === "signUp"
                  ? "Already have an account? "
                  : "Don’t have an account? "}
                <Text
                  style={styles.signUpLink}
                  onPress={() => {
                    setAuthMode(authMode === "signUp" ? "signIn" : "signUp");
                    setError(null);
                    setFieldErrors({});
                    setPassword("");
                    setPasswordConfirm("");
                    setVerificationCode("");
                    setAuthNotice(null);
                    setSignUpStep("email");
                    setSignInStep("credentials");
                  }}
                >
                  {authMode === "signUp" ? "Sign in" : "Sign up"}
                </Text>
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    ...studentlyShadow({ color: "#000000", y: 10, blur: 30, opacity: 0.12, elevation: 14 }),
    overflow: "hidden",
    position: "relative",
    paddingTop: 44,
    maxHeight: "92%",
  },
  modalCardOffline: {
    minHeight: 500,
    justifyContent: "space-between",
  },
  closeBtn: {
    position: "absolute",
    top: 12,
    right: 20,
    zIndex: 10,
    padding: 4,
  },
  modalScaleToggle: {
    position: "absolute",
    top: 12,
    left: 16,
    zIndex: 10,
  },
  contentPadding: {
    paddingHorizontal: 28,
    paddingTop: 12,
    paddingBottom: 24,
  },
  contentPaddingOffline: {
    paddingBottom: 16,
  },
  modalToastWrap: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    paddingTop: 8,
    backgroundColor: "#FFFFFF",
  },
  modalHeader: {
    alignItems: "center",
    marginBottom: 24,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 24,
    color: "#09090B",
    letterSpacing: -0.5,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#71717A",
    textAlign: "center",
    marginTop: 6,
  },
  body: {
    gap: 16,
  },
  socialCol: {
    gap: 12,
  },
  socialBtnWrapper: {
    position: "relative",
  },
  socialBtn: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  socialBtnText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    color: "#18181B",
  },
  lastUsedBadge: {
    position: "absolute",
    top: -8,
    right: 12,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#E4E4E7",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  lastUsedText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    color: "#71717A",
  },
  lastUsedHint: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: "#A1A1AA",
    marginTop: -6,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E4E4E7",
  },
  dividerText: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: "#A1A1AA",
    paddingHorizontal: 16,
  },
  nameRow: {
    flexDirection: "row",
    gap: 12,
  },
  nameField: {
    flex: 1,
  },
  inputGroup: {
    gap: 6,
  },
  captchaMount: {
    minHeight: 1,
    width: "100%",
  },
  inputLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#09090B",
  },
  passwordLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  showHideText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: "#18181B",
    letterSpacing: 0.6,
  },
  input: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#09090B",
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
  },
  inputError: {
    borderColor: Studently.color.danger,
  },
  fieldErrorText: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.danger,
  },
  errorText: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.danger,
    marginTop: -2,
  },
  primaryBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  btnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  btnChevron: {
    fontSize: 12,
    color: "#FFFFFF",
    marginTop: 1,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  pressed: {
    opacity: 0.88,
  },
  backLinkWrap: {
    alignItems: "center",
  },
  backLink: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: "#71717A",
    textDecorationLine: "underline",
  },
  backLinkEmphasis: {
    fontFamily: Studently.type.bodyBold,
    color: "#09090B",
  },
  footerCard: {
    backgroundColor: "#FAFAFA",
    borderTopWidth: 1,
    borderColor: "#F4F4F5",
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  footerText: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#71717A",
  },
  signUpLink: {
    fontFamily: Studently.type.bodySemi,
    color: "#09090B",
    textDecorationLine: "underline",
  },
});
