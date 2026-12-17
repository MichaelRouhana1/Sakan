import type { SoftAskTrigger } from "./notificationCooldown";

export type SoftAskRequest = {
  trigger: SoftAskTrigger;
  userId: string;
  campusName?: string | null;
  listingTitle?: string | null;
};

type Listener = (request: SoftAskRequest) => void;

const listeners = new Set<Listener>();
let promptedThisLaunch = false;

export function hasPromptedSoftAskThisLaunch(): boolean {
  return promptedThisLaunch;
}

export function markPromptedSoftAskThisLaunch(): void {
  promptedThisLaunch = true;
}

/** Test-only reset for unit verification. */
export function resetSoftAskLaunchFlag(): void {
  promptedThisLaunch = false;
}

export function subscribeSoftAskPrompts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function requestSoftAskPrompt(request: SoftAskRequest): void {
  if (!request.userId) return;
  for (const listener of listeners) {
    listener(request);
  }
}
