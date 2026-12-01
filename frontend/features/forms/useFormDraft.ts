import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import {
  clearFormDraft,
  readFormDraft,
  writeFormDraft,
  writeFormDraftSyncWeb,
  type StoredFormDraft,
} from "@/lib/formDraftStorage";

type Options<T> = {
  userId: string | null | undefined;
  formId: string;
  /** Gate reading/saving until the form's baseline has finished loading. */
  enabled: boolean;
  /** Current serializable form snapshot to persist on change. */
  value: T;
  /** True when `value` contains unsaved edits compared to the loaded baseline. */
  isDirty: boolean;
  /** Checks whether a previously stored local draft differs from the current baseline. */
  isRestorable: (saved: T) => boolean;
  /** Apply the restored draft back into form state. */
  onRestore: (saved: T) => void;
  /** Optional reset callback when the user taps "Start over". */
  onDiscard?: () => void;
  debounceMs?: number;
};

/**
 * Auto-saves debounced form drafts to AsyncStorage (native) / localStorage (web)
 * keyed per user per form, prompts to restore on return without clobbering
 * saved state, and clears cleanly on submit or Start over.
 */
export function useFormDraft<T>({
  userId,
  formId,
  enabled,
  value,
  isDirty,
  isRestorable,
  onRestore,
  onDiscard,
  debounceMs = 600,
}: Options<T>) {
  const [pendingDraft, setPendingDraft] = useState<StoredFormDraft<T> | null>(
    null,
  );
  const checkedKeyRef = useRef<string | null>(null);
  const latestRef = useRef({ value, isDirty, enabled, userId, formId });
  latestRef.current = { value, isDirty, enabled, userId, formId };
  const pendingRef = useRef(pendingDraft);
  pendingRef.current = pendingDraft;
  const isRestorableRef = useRef(isRestorable);
  isRestorableRef.current = isRestorable;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Load any previously saved local draft once the form baseline is ready.
  useEffect(() => {
    if (!enabled) return;
    const scopeKey = `${userId ?? "guest"}:${formId}`;
    if (checkedKeyRef.current === scopeKey) return;
    checkedKeyRef.current = scopeKey;

    let cancelled = false;
    void readFormDraft<T>(userId, formId).then((stored) => {
      if (cancelled || !stored) return;
      if (isRestorableRef.current(stored.data)) {
        setPendingDraft(stored);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId, formId]);

  // Reset check key if formId or userId changes.
  useEffect(() => {
    const scopeKey = `${userId ?? "guest"}:${formId}`;
    if (checkedKeyRef.current && checkedKeyRef.current !== scopeKey) {
      checkedKeyRef.current = null;
      setPendingDraft(null);
    }
  }, [userId, formId]);

  // Debounced auto-save when dirty and no restore prompt is awaiting choice.
  useEffect(() => {
    if (!enabled || pendingDraft != null) return;
    cancelTimer();
    if (!isDirty) return;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void writeFormDraft(userId, formId, value);
    }, debounceMs);

    return cancelTimer;
  }, [enabled, pendingDraft, isDirty, userId, formId, value, debounceMs, cancelTimer]);

  // Flush dirty draft immediately if app backgrounds or browser tab closes.
  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      const cur = latestRef.current;
      if (!cur.enabled || !cur.isDirty || pendingRef.current != null) return;
      if (Platform.OS === "web") {
        writeFormDraftSyncWeb(cur.userId, cur.formId, cur.value);
      } else {
        void writeFormDraft(cur.userId, cur.formId, cur.value);
      }
    };

    const appSub = AppState.addEventListener("change", (next) => {
      if (next !== "active") flush();
    });
    const hasWeb =
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      typeof window.addEventListener === "function";
    if (hasWeb) {
      window.addEventListener("beforeunload", flush);
    }
    return () => {
      flush();
      appSub.remove();
      if (hasWeb) {
        window.removeEventListener("beforeunload", flush);
      }
    };
  }, [enabled]);

  const continueDraft = useCallback(() => {
    const draft = pendingRef.current;
    if (!draft) return;
    setPendingDraft(null);
    onRestore(draft.data);
  }, [onRestore]);

  const startOver = useCallback(() => {
    cancelTimer();
    setPendingDraft(null);
    const cur = latestRef.current;
    void clearFormDraft(cur.userId, cur.formId);
    onDiscard?.();
  }, [cancelTimer, onDiscard]);

  const clearSavedDraft = useCallback(async () => {
    cancelTimer();
    setPendingDraft(null);
    const cur = latestRef.current;
    await clearFormDraft(cur.userId, cur.formId);
  }, [cancelTimer]);

  return {
    pendingDraft,
    continueDraft,
    startOver,
    clearSavedDraft,
  };
}
