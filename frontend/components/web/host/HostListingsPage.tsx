import { useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { HostDraftModal, type DraftModalTarget } from './HostDraftModal';
import { HostListingsWorkspace } from './HostListingsWorkspace';
import { EditListingDrawer } from '@/components/listings/edit/EditListingDrawer';
import { hostEditSection } from '@/constants/hostRoutes';
import { useAuthSession } from '@/features/auth/AuthSessionProvider';
import { openListingEdit } from '@/features/listings/edit/openListingEdit';
import { useCreationDrafts, creationDraftTitle, creationDraftCover } from "@/features/listings/useCreationDrafts";
import { useMyListings } from '@/features/listings/useMyListings';
import { combineFetchStatus, useConnectionLoadState } from '@/features/network/useConnectionLoadState';

const first = (value: string | string[] | undefined) => typeof value === 'string' ? value.trim() : value?.[0]?.trim() ?? '';

/** Shared web/native host workspace; domain actions retain their existing flows. */
export function HostListingsPage() {
  const auth = useAuthSession();
  const draftQuery = useCreationDrafts();
  const query = useMyListings(auth.isSignedIn);
  const hasSession = auth.isSignedIn || auth.hasClerkSession;
  const hasData = query.data !== undefined || draftQuery.data !== undefined;
  const connection = useConnectionLoadState({
    enabled: hasSession,
    isLoading: auth.isLoading || (auth.isSignedIn && (query.isLoading || draftQuery.isLoading)) || (auth.hasClerkSession && !auth.isSignedIn),
    isError: !hasData && (query.isError || draftQuery.isError),
    error: query.error ?? draftQuery.error,
    fetchStatus: !auth.isSignedIn && auth.hasClerkSession
      ? 'paused'
      : combineFetchStatus(query.fetchStatus, draftQuery.fetchStatus),
    hasData,
    onRetry: async () => {
      if (!auth.isSignedIn && auth.hasClerkSession) {
        await auth.syncWithBackend().catch(() => null);
      }
      await Promise.all([query.refetch(), draftQuery.refetch()]);
    },
  });
  const [draftModal, setDraftModal] = useState<DraftModalTarget | null>(null);
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ edit?: string | string[]; section?: string | string[] }>();
  const editId = Platform.OS === 'web' && focused ? first(params.edit) : '';
  const drafts = useMemo(() => (draftQuery.data ?? []).map(row => ({ key: row.id, title: creationDraftTitle(row), subtitle: [row.payload.place.data.area, row.payload.units.length + (row.payload.units.length === 1 ? " unit" : " units"), new Date(row.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · "), coverUrl: creationDraftCover(row), onPress: () => setDraftModal(row) })), [draftQuery.data]);

  return <>
    <HostListingsWorkspace listings={query.data ?? []} drafts={drafts} loading={connection.phase === 'skeleton'} failed={connection.phase === 'offline_error' || connection.phase === 'server_error' || connection.phase === 'client_error'} connectionPhase={connection.phase} refreshing={query.isFetching || draftQuery.isFetching} signedIn={auth.isSignedIn} createDisabled={false} onRefresh={async () => { await connection.handleRetry(); }} onEdit={listing => openListingEdit(router, listing.id)} />
    <HostDraftModal target={draftModal} onClose={() => setDraftModal(null)} onRemoved={() => { void draftQuery.refetch(); void query.refetch(); }} />
    {editId ? <EditListingDrawer listingId={editId} initialSection={hostEditSection(first(params.section))} onClose={() => router.setParams({ edit: '', section: '' })} /> : null}
  </>;
}
