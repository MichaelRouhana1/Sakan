/**
 * Pure request-queue & single-host ownership state for the mobile listing
 * transition overlay. Kept free of React Native imports so it is directly
 * unit-testable and deterministic across mounts/unmounts.
 */

export type TransitionOpenRequest<TListing = unknown> = {
  nonce: number;
  listing: TListing;
  instanceId?: string;
  scopeKey?: string;
};

export type TransitionCloseRequest = {
  nonce: number;
  reason: "back" | "hardware" | "popstate";
};

export type TransitionRequestSnapshot<TListing = unknown> = {
  open: TransitionOpenRequest<TListing> | null;
  close: TransitionCloseRequest | null;
};

/** Push a listing onto an in-overlay/modal history stack without duplicating the top item. */
export function pushListingHistory<T extends { id: string }>(
  history: readonly T[],
  next: T,
): T[] {
  if (history.length > 0 && history[history.length - 1]!.id === next.id) {
    return [...history];
  }
  return [...history, next];
}

/** Pop the top listing if depth > 1; returns `{ nextHistory, popped }` (`popped=false` at root). */
export function popListingHistory<T>(history: readonly T[]): {
  nextHistory: T[];
  popped: boolean;
} {
  if (history.length <= 1) {
    return { nextHistory: [...history], popped: false };
  }
  return { nextHistory: history.slice(0, -1), popped: true };
}

export function createMobileListingTransitionQueue<TListing = unknown>() {
  const mountedHostIds: string[] = [];
  let legacyMountedCount = 0;
  let openRequest: TransitionOpenRequest<TListing> | null = null;
  let closeRequest: TransitionCloseRequest | null = null;
  let requestSeq = 0;
  const listeners = new Set<() => void>();

  function emit() {
    for (const fn of listeners) fn();
  }

  function activeHostId(): string | null {
    return mountedHostIds.length > 0
      ? mountedHostIds[mountedHostIds.length - 1]!
      : null;
  }

  function isMounted(): boolean {
    return mountedHostIds.length > 0 || legacyMountedCount > 0;
  }

  function isActiveHost(hostId: string): boolean {
    return activeHostId() === hostId;
  }

  function registerHost(hostId: string): () => void {
    const existingIdx = mountedHostIds.indexOf(hostId);
    if (existingIdx >= 0) {
      mountedHostIds.splice(existingIdx, 1);
    }
    mountedHostIds.push(hostId);

    return () => {
      const wasActive = activeHostId() === hostId;
      const idx = mountedHostIds.indexOf(hostId);
      if (idx >= 0) {
        mountedHostIds.splice(idx, 1);
      }
      // Clear pending requests whenever the owning host or the last host unmounts
      // so a later remount can never replay a stale listing open/close request.
      if (wasActive || mountedHostIds.length === 0) {
        const hadPending = openRequest !== null || closeRequest !== null;
        openRequest = null;
        closeRequest = null;
        if (hadPending) emit();
      }
    };
  }

  function setLegacyMounted(mounted: boolean) {
    legacyMountedCount = Math.max(0, legacyMountedCount + (mounted ? 1 : -1));
    if (!isMounted()) {
      const hadPending = openRequest !== null || closeRequest !== null;
      openRequest = null;
      closeRequest = null;
      if (hadPending) emit();
    }
  }

  function enqueueOpen(
    listing: TListing,
    opts?: { instanceId?: string; scopeKey?: string },
  ): TransitionOpenRequest<TListing> | null {
    if (!isMounted()) return null;
    const req: TransitionOpenRequest<TListing> = {
      nonce: ++requestSeq,
      listing,
      instanceId: opts?.instanceId,
      scopeKey: opts?.scopeKey,
    };
    openRequest = req;
    closeRequest = null;
    emit();
    return req;
  }

  function enqueueClose(
    reason: TransitionCloseRequest["reason"] = "back",
  ): TransitionCloseRequest | null {
    if (!isMounted()) return null;
    const req: TransitionCloseRequest = {
      nonce: ++requestSeq,
      reason,
    };
    closeRequest = req;
    emit();
    return req;
  }

  /**
   * Atomically claims and clears the pending open request if and only if
   * `hostId` is the single active host and `nonce` matches.
   */
  function consumeOpen(
    hostId: string,
    nonce: number,
  ): TransitionOpenRequest<TListing> | null {
    if (!isActiveHost(hostId)) return null;
    if (!openRequest || openRequest.nonce !== nonce) return null;
    const claimed = openRequest;
    openRequest = null;
    return claimed;
  }

  /**
   * Atomically claims and clears the pending close request if and only if
   * `hostId` is the single active host and `nonce` matches.
   */
  function consumeClose(
    hostId: string,
    nonce: number,
  ): TransitionCloseRequest | null {
    if (!isActiveHost(hostId)) return null;
    if (!closeRequest || closeRequest.nonce !== nonce) return null;
    const claimed = closeRequest;
    closeRequest = null;
    return claimed;
  }

  function clearPending() {
    const hadPending = openRequest !== null || closeRequest !== null;
    openRequest = null;
    closeRequest = null;
    if (hadPending) emit();
  }

  function getOpen(): TransitionOpenRequest<TListing> | null {
    return openRequest;
  }

  function getClose(): TransitionCloseRequest | null {
    return closeRequest;
  }

  function subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  }

  return {
    registerHost,
    setLegacyMounted,
    isMounted,
    isActiveHost,
    activeHostId,
    enqueueOpen,
    enqueueClose,
    consumeOpen,
    consumeClose,
    clearPending,
    getOpen,
    getClose,
    subscribe,
  };
}
