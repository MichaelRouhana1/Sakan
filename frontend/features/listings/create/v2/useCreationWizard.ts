import axios from 'axios';
import { track } from '@/features/analytics/analytics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient, type FetchStatus } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { eventId } from '@/features/promotions/activity';
import { useAuthSession } from '@/features/auth/AuthSessionProvider';
import { NETWORK_COPY, SERVICE_STATUS_COPY } from '@/features/network/networkConfig';
import { useNetwork } from '@/features/network/NetworkProvider';
import { classifyRequestError } from '@/lib/networkError';
import {
  getCurrentServiceStatus,
  isMaintenanceModeError,
} from '@/lib/serviceStatusBridge';
import {
  clearFormDraft,
  readFormDraft,
  writeFormDraft,
  writeFormDraftSyncWeb,
} from '@/lib/formDraftStorage';
import { placeToDraft } from '../placeToDraft';
import { mapDraftToBody } from '../mapDraftToBody';
import { ensureWizardUnit, formDraft, newWizard, persistable, reduceWizard, restoreWizard, type Action, type WizardV2Draft } from './model';

export type PublishedResult = { placeId: string; listingIds: string[]; credits: number[]; total: number };
export type CreationDraftRecord = { id: string; revision: number; status: 'active' | 'published' | 'discarded'; payload: WizardV2Draft; result: PublishedResult | null; updatedAt: string };
export type PublishQuote = { units: { index: number; credits: number }[]; total: number; balance: number };
export type WizardDraftPrompt = {
  newer: 'local' | 'server';
  localDraft: WizardV2Draft;
  localSavedAt: number;
  serverUpdatedAt: number | null;
};
export const CREATION_DRAFTS_KEY = ['creation-drafts'];

const LOCAL_ONLY_DRAFT_ID = 'local-only';

function wizardStorageKey(draftId?: string | null): string {
  if (!draftId || draftId === LOCAL_ONLY_DRAFT_ID) return 'wizard:new';
  return `wizard:${draftId}`;
}

function wizardPayloadsEqual(a: WizardV2Draft, b: WizardV2Draft): boolean {
  try {
    return JSON.stringify(persistable(a)) === JSON.stringify(persistable(b));
  } catch {
    return false;
  }
}

function hasWizardTypedProgress(draft: WizardV2Draft): boolean {
  if (draft.place.kind != null) return true;
  if (Object.keys(draft.place.data).length > 0) return true;
  if (draft.place.photos.length > 0) return true;
  if (Object.keys(draft.contact).length > 0) return true;
  if (draft.completedPlace.length > 0) return true;
  return draft.units.some((u) =>
    Boolean(
      u.data.title ||
        u.data.description ||
        u.data.monthlyRentUsd ||
        (u.data.photos?.length ?? 0) > 0,
    ),
  );
}

export function errorMessage(error: unknown, fallback: string) {
  return axios.isAxiosError(error) ? error.response?.data?.error?.message ?? fallback : error instanceof Error ? error.message : fallback;
}

export function useCreationWizard({ userId, draftId, placeId, fresh = false }: { userId: string; draftId?: string; placeId?: string; fresh?: boolean }) {
  const reportPublishFailure = useCallback((reason_code: 'insufficient_credits' | 'validation' | 'conflict' | 'network' | 'server') => {
    track('listing_publish_failed', { reason_code });
  }, []);
  const [state, setState] = useState<WizardV2Draft | null>(null);
  const [record, setRecord] = useState<CreationDraftRecord | null>(null);
  const [draftPrompt, setDraftPrompt] = useState<WizardDraftPrompt | null>(null);
  const current = useRef<WizardV2Draft | null>(null);
  const stored = useRef<CreationDraftRecord | null>(null);
  const draftPromptRef = useRef<WizardDraftPrompt | null>(null);
  draftPromptRef.current = draftPrompt;
  const dirty = useRef(false);
  const tail = useRef<Promise<CreationDraftRecord | null>>(Promise.resolve(null));
  const alive = useRef(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorObj, setLoadErrorObj] = useState<unknown>(null);
  const [loadFetching, setLoadFetching] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const publishLock = useRef(false);
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const [retry, setRetry] = useState(0);
  const client = useQueryClient();
  const { refreshUser } = useAuthSession();
  const { isOnline, subscribeReconnect, reportOfflineFailure } = useNetwork();
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const invalidate = useCallback(() => {
    for (const key of [CREATION_DRAFTS_KEY, ['listings'], ['credits'], ['publish-quote']]) void client.invalidateQueries({ queryKey: key });
  }, [client]);
  const apply = useCallback((row: CreationDraftRecord) => {
    row = { ...row, payload: restoreWizard(row.payload) };
    stored.current = row;
    const payload = row.status === 'published' ? { ...row.payload, position: { ...row.payload.position, screen: 'success' as const } } : row.payload;
    current.current = payload; dirty.current = false;
    if (alive.current) { setRecord(row); setState(payload); setSaveState('saved'); }
  }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (draftId && stored.current?.id === draftId && !fresh) return;
    let cancelled = false;
    setLoadError(null);
    setLoadErrorObj(null);
    if (!isOnlineRef.current && !stored.current) {
      // Offline cold open: if a local device draft exists, open cleanly from local storage
      // with the restore prompt instead of hiding what the user already typed.
      void readFormDraft<WizardV2Draft>(userId, wizardStorageKey(draftId)).then((local) => {
        if (cancelled) return;
        if (local && hasWizardTypedProgress(local.data)) {
          const basePayload = newWizard(eventId(), placeId);
          const localRow: CreationDraftRecord = {
            id: draftId ?? LOCAL_ONLY_DRAFT_ID,
            revision: 0,
            status: 'active',
            payload: basePayload,
            result: null,
            updatedAt: new Date(0).toISOString(),
          };
          apply(localRow);
          setDraftPrompt({
            newer: 'local',
            localDraft: local.data,
            localSavedAt: local.savedAt,
            serverUpdatedAt: null,
          });
        }
        setLoadFetching(false);
      });
      return () => { cancelled = true; };
    }
    setLoadFetching(true);
    async function load() {
      let row: CreationDraftRecord;
      if (draftId) {
        row = (await api.get(`/api/listings/creation-drafts/${draftId}`)).data.data;
        if (cancelled) return;
        apply(row);
        if (row.status === 'active') {
          const localBackup = await readFormDraft<WizardV2Draft>(userId, wizardStorageKey(row.id));
          if (!cancelled && localBackup && !wizardPayloadsEqual(localBackup.data, row.payload)) {
            const serverMs = Date.parse(row.updatedAt);
            const serverValid = Number.isFinite(serverMs);
            const localIsNewer = !serverValid || localBackup.savedAt > serverMs;
            setDraftPrompt({
              newer: localIsNewer ? 'local' : 'server',
              localDraft: localBackup.data,
              localSavedAt: localBackup.savedAt,
              serverUpdatedAt: serverValid ? serverMs : null,
            });
          }
        }
        return;
      }

      const localNew = await readFormDraft<WizardV2Draft>(userId, 'wizard:new');
      if (cancelled) return;

      let payload = newWizard(eventId(), placeId);
      if (placeId) {
        const place = (await api.get(`/api/listings/places/${placeId}`)).data.data;
        payload = reduceWizard(payload, { type: 'loadedPlace', data: { ...placeToDraft(place), expectedPlaceUpdatedAt: new Date(place.updatedAt).toISOString() } });
      }
      if (cancelled) return;

      if (getCurrentServiceStatus().status === 'maintenance') {
        const localRow: CreationDraftRecord = {
          id: LOCAL_ONLY_DRAFT_ID,
          revision: 0,
          status: 'active',
          payload,
          result: null,
          updatedAt: new Date().toISOString(),
        };
        apply(localRow);
        if (localNew && hasWizardTypedProgress(localNew.data)) {
          setDraftPrompt({
            newer: 'local',
            localDraft: localNew.data,
            localSavedAt: localNew.savedAt,
            serverUpdatedAt: null,
          });
        }
        return;
      }

      try {
        row = (await api.post('/api/listings/creation-drafts', { id: eventId(), payload })).data.data;
      } catch (postErr) {
        if (isMaintenanceModeError(postErr)) {
          const localRow: CreationDraftRecord = {
            id: LOCAL_ONLY_DRAFT_ID,
            revision: 0,
            status: 'active',
            payload,
            result: null,
            updatedAt: new Date().toISOString(),
          };
          apply(localRow);
          if (localNew && hasWizardTypedProgress(localNew.data)) {
            setDraftPrompt({
              newer: 'local',
              localDraft: localNew.data,
              localSavedAt: localNew.savedAt,
              serverUpdatedAt: null,
            });
          }
          return;
        }
        throw postErr;
      }
      if (cancelled) return;
      apply(row);
      router.setParams({ draftId: row.id, placeId: undefined, new: undefined });
      invalidate();
      if (!placeId && localNew && hasWizardTypedProgress(localNew.data)) {
        setDraftPrompt({
          newer: 'local',
          localDraft: localNew.data,
          localSavedAt: localNew.savedAt,
          serverUpdatedAt: null,
        });
      }
    }
    void load()
      .catch(e => {
        if (!cancelled) {
          setLoadErrorObj(e);
          setLoadError(errorMessage(e, 'Couldn’t open your draft. Try again.'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadFetching(false);
      });
    return () => { cancelled = true; };
  }, [draftId, placeId, fresh, retry, userId, apply, invalidate]);

  useEffect(() => {
    return subscribeReconnect(() => {
      if (!stored.current || stored.current.id === LOCAL_ONLY_DRAFT_ID) {
        setRetry(n => n + 1);
      }
    });
  }, [subscribeReconnect]);

  const flushLocalBackup = useCallback(
    (syncWeb = false) => {
      if (!current.current || !stored.current || stored.current.status !== 'active') return;
      if (draftPromptRef.current != null) return;
      const key = wizardStorageKey(stored.current.id);
      const snapshot = persistable(current.current);
      if (syncWeb && Platform.OS === 'web') {
        writeFormDraftSyncWeb(userId, key, snapshot);
      } else {
        void writeFormDraft(userId, key, snapshot);
      }
    },
    [userId],
  );

  // Debounced device auto-save on every edit (separate from server PUT so offline/failed saves are never lost).
  useEffect(() => {
    if (!state || !dirty.current || draftPrompt != null || stored.current?.status !== 'active') return;
    const key = wizardStorageKey(stored.current.id);
    const snapshot = persistable(state);
    const timer = setTimeout(() => {
      void writeFormDraft(userId, key, snapshot);
    }, 600);
    return () => clearTimeout(timer);
  }, [state, userId, draftPrompt]);

  // Flush dirty local backup when leaving/backgrounding or closing browser tab.
  useEffect(() => {
    const onBeforeUnload = () => {
      if (dirty.current) flushLocalBackup(true);
    };
    const hasWeb =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function';
    if (hasWeb) window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      if (dirty.current) flushLocalBackup(true);
      if (hasWeb) window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [flushLocalBackup]);

  const persist = useCallback(async () => {
    const work = tail.current.catch(() => null).then(async () => {
      if (!dirty.current || !stored.current || !current.current || stored.current.status !== 'active') return stored.current;
      const repaired = ['review', 'success'].includes(current.current.position.screen) ? current.current : ensureWizardUnit(current.current);
      if (repaired !== current.current) { current.current = repaired; if (alive.current) setState(repaired); }
      const snapshot = current.current;
      const localKey = wizardStorageKey(stored.current.id);
      // Local-only draft (created offline or during maintenance) stays safely on device.
      if (stored.current.id === LOCAL_ONLY_DRAFT_ID || getCurrentServiceStatus().status === 'maintenance') {
        await writeFormDraft(userId, localKey, persistable(snapshot));
        if (alive.current) setSaveState('saved');
        return stored.current;
      }
      if (alive.current) setSaveState('saving');
      try {
        const { data } = await api.put(`/api/listings/creation-drafts/${stored.current.id}`, { payload: persistable(snapshot), revision: stored.current.revision });
        const row = data.data as CreationDraftRecord & { updatedElsewhere?: boolean };
        stored.current = row;
        if (current.current === snapshot) dirty.current = false;
        const serverMs = Date.parse(row.updatedAt);
        await writeFormDraft(
          userId,
          localKey,
          persistable(snapshot),
          Number.isFinite(serverMs) ? serverMs : Date.now(),
        );
        if (alive.current) { setRecord(row); setSaveState(dirty.current ? 'saving' : 'saved'); if (row.updatedElsewhere) setChangedElsewhere(true); }
        void client.invalidateQueries({ queryKey: CREATION_DRAFTS_KEY });
        return row;
      } catch(e) {
        // Keep a newer local backup on device whenever server save fails.
        await writeFormDraft(userId, localKey, persistable(snapshot), Date.now());
        if (alive.current) {
          if (isMaintenanceModeError(e)) {
            setSaveState('saved');
          } else {
            setSaveState('error');
            if (axios.isAxiosError(e) && e.response?.status === 409) setChangedElsewhere(true);
          }
        }
        throw e;
      }
    });
    tail.current = work;
    return work;
  }, [client, userId]);

  const send = useCallback((action: Action) => {
    if (!current.current || stored.current?.status !== 'active' || (current.current.pendingAttempt && action.type !== 'attempt')) return;
    if (draftPromptRef.current) setDraftPrompt(null);
    const next = reduceWizard(current.current, action);
    if (next === current.current) return;
    current.current = next; dirty.current = true; setState(next); setSaveState('saving');
    if (['next','back','review','add','editUnit','editPlace','remove'].includes(action.type)) void persist().catch(() => {});
  }, [persist]);
  useEffect(() => {
    if (!state || !dirty.current || draftPrompt != null) return;
    const timer = setTimeout(() => { void persist().catch(() => {}); }, 700);
    return () => clearTimeout(timer);
  }, [state, persist, draftPrompt]);

  const continueDraftPrompt = useCallback(() => {
    const prompt = draftPromptRef.current;
    if (!prompt || !stored.current) return;
    setDraftPrompt(null);
    const localKey = wizardStorageKey(stored.current.id);
    if (prompt.newer === 'local') {
      const restored = ensureWizardUnit(prompt.localDraft);
      current.current = restored;
      dirty.current = true;
      setState(restored);
      setSaveState('saving');
      if (localKey !== 'wizard:new') {
        void clearFormDraft(userId, 'wizard:new');
      }
      void writeFormDraft(userId, localKey, persistable(restored));
      void persist().catch(() => {});
      return;
    }
    // Server draft is newer — keep it in state and clear the older local copy.
    void clearFormDraft(userId, localKey);
  }, [userId, persist]);

  const discardDraftPrompt = useCallback(() => {
    const prompt = draftPromptRef.current;
    if (!prompt || !stored.current) return;
    setDraftPrompt(null);
    const localKey = wizardStorageKey(stored.current.id);
    if (prompt.newer === 'local') {
      // User chose "Start over" — discard local backup and keep server baseline.
      void clearFormDraft(userId, localKey);
      void clearFormDraft(userId, 'wizard:new');
      return;
    }
    // Server was newer, but user explicitly picked "Use device copy".
    const restored = ensureWizardUnit(prompt.localDraft);
    current.current = restored;
    dirty.current = true;
    setState(restored);
    setSaveState('saving');
    void writeFormDraft(userId, localKey, persistable(restored));
    void persist().catch(() => {});
  }, [userId, persist]);

  const reload = useCallback(async () => {
    if (!stored.current || stored.current.id === LOCAL_ONLY_DRAFT_ID) { setRetry(n => n + 1); return; }
    try {
      let row: CreationDraftRecord = (await api.get(`/api/listings/creation-drafts/${stored.current.id}`)).data.data;
      if (row.status === 'active' && row.payload.place.id && !row.payload.pendingAttempt) {
        const place = (await api.get(`/api/listings/places/${row.payload.place.id}`)).data.data;
        row = { ...row, payload: reduceWizard(row.payload, { type: 'loadedPlace', data: { ...placeToDraft(place), expectedPlaceUpdatedAt: new Date(place.updatedAt).toISOString() } }) };
      }
      apply(row); setChangedElsewhere(false); setLoadError(null); setPublishError(null);
    } catch(e) { setPublishError(errorMessage(e, 'Couldn’t reload. Try again.')); }
  }, [apply]);
  useEffect(() => {
    const check = async () => {
      if (!stored.current || stored.current.id === LOCAL_ONLY_DRAFT_ID || stored.current.status !== 'active' || publishing) return;
      try {
        const row: CreationDraftRecord = (await api.get(`/api/listings/creation-drafts/${stored.current.id}`)).data.data;
        if (alive.current && row.revision > stored.current.revision) { setChangedElsewhere(true); if (row.status === 'published') { apply(row); invalidate(); } }
      } catch { /* A failed save, rather than a background check, shows the retry state. */ }
    };
    const sub = AppState.addEventListener('change', value => { if (value === 'active') void check(); else { if (dirty.current) flushLocalBackup(false); void persist().catch(() => {}); } });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void check(); }, 15000);
    const focus = () => { void check(); };
    const hasWebFocus = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (hasWebFocus) window.addEventListener('focus', focus);
    return () => { sub.remove(); clearInterval(timer); if (hasWebFocus) window.removeEventListener('focus', focus); };
  }, [publishing, persist, apply, invalidate, flushLocalBackup]);
  const finish = useCallback((result: PublishedResult) => {
    if (!stored.current || stored.current.status === 'published') return;
    const finishedId = stored.current.id;
    apply({ ...stored.current, revision: stored.current.revision + 1, status: 'published', result });
    void clearFormDraft(userId, wizardStorageKey(finishedId));
    void clearFormDraft(userId, 'wizard:new');
    invalidate(); void refreshUser().catch(() => {});
  }, [apply, invalidate, refreshUser, userId]);
  useEffect(() => {
    if (!record?.payload.pendingAttempt || record.status !== 'active') return;
    let cancelled = false;
    void api.get(`/api/listings/publish-units/${record.payload.pendingAttempt.requestId}`).then(({data}) => { if (!cancelled && data.data) finish(data.data); }).catch(() => {});
    return () => { cancelled = true; };
  }, [record?.id, record?.status, record?.payload.pendingAttempt?.requestId, finish]);

  const publish = useCallback(async (quote: PublishQuote) => {
    if (publishLock.current || !current.current || !stored.current || stored.current.status !== 'active') return;
    if (getCurrentServiceStatus().status === 'maintenance') {
      reportPublishFailure('server');
      flushLocalBackup(true);
      setPublishError(SERVICE_STATUS_COPY.maintenanceFormNote);
      return;
    }
    publishLock.current = true; setPublishing(true); setPublishError(null);
    try {
      let attempt = current.current.pendingAttempt;
      if (!attempt) {
        await persist();
        const snapshot = current.current;
        const requestId = eventId();
        attempt = { requestId, body: {
          requestId, expectedTotal: quote.total, placeId: snapshot.place.id, kind: snapshot.place.kind,
          expectedPlaceUpdatedAt: snapshot.place.data.expectedPlaceUpdatedAt,
          shared: mapDraftToBody(formDraft(snapshot)),
          sharedPhotos: snapshot.place.photos.map(p => ({ url: p.url ?? p.uri, caption: p.caption ?? '' })),
          units: snapshot.units.map(u => { const d = formDraft(snapshot, u.id); return { details: mapDraftToBody(d),
            differentFields: d.differentFields ?? [], bathroomPrivacy: d.bathroomPrivacy,
            bedsAvailable: d.spaceType === 'shared_room' ? d.bedsAvailable : undefined }; }),
        } };
        send({ type: 'attempt', attempt }); await persist();
      }
      const receipt = (await api.get(`/api/listings/publish-units/${attempt.requestId}`)).data.data;
      if (receipt) { finish(receipt); return; }
      const result = (await api.post('/api/listings/publish-units', { ...attempt.body, draftId: stored.current.id, expectedDraftRevision: stored.current.revision })).data.data;
      finish(result);
    } catch(e) {
      const statusCode = axios.isAxiosError(e) ? e.response?.status : undefined;
      const errorCode = axios.isAxiosError(e) ? e.response?.data?.error?.code : undefined;
      reportPublishFailure(errorCode === 'INSUFFICIENT_CREDITS' ? 'insufficient_credits' : statusCode === 409 ? 'conflict' : statusCode === 400 || statusCode === 422 ? 'validation' : !statusCode ? 'network' : 'server');
      // Preserve form state and flush local backup so nothing typed is ever lost.
      flushLocalBackup(true);
      if (isMaintenanceModeError(e)) {
        setPublishError(SERVICE_STATUS_COPY.maintenanceFormNote);
      } else {
        const kind = classifyRequestError(e, isOnlineRef.current);
        const status = axios.isAxiosError(e) ? e.response?.status : undefined;
        setPublishError(
          kind === 'offline'
            ? NETWORK_COPY.toastOffline
            : errorMessage(e, 'We couldn’t confirm publishing. Retry safely to check the result.'),
        );
        if (kind === 'offline' || kind === 'server_error') {
          reportOfflineFailure({
            force: true,
            message:
              kind === 'offline'
                ? NETWORK_COPY.toastOffline
                : NETWORK_COPY.toastServer,
            onRetry: () => {
              void publish(quote);
            },
          });
        }
        if (status && status >= 400 && status < 500) {
          send({ type: 'attempt', attempt: undefined }); await persist().catch(() => {});
          if (status === 409) setChangedElsewhere(true);
        }
      }
      invalidate();
    } finally { publishLock.current = false; if (alive.current) setPublishing(false); }
  }, [persist, send, finish, invalidate, flushLocalBackup, reportOfflineFailure, reportPublishFailure]);
  const loadFetchStatus: FetchStatus = !isOnline && !state ? 'paused' : loadFetching ? 'fetching' : 'idle';
  return { state, record, send, persist, saveState, loadError, loadErrorObj, loadFetchStatus, publishError, publishing, publish, reportPublishFailure, reload,
    changedElsewhere, dismissNotice: () => setChangedElsewhere(false), retryLoad: () => setRetry(n => n + 1),
    draftPrompt, continueDraftPrompt, discardDraftPrompt };
}
