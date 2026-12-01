import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useDesktopDesign } from '@/components/ui/DesktopDesign';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { api } from '@/lib/api';
import { classifyRequestError } from '@/lib/networkError';
import { isMaintenanceModeError } from '@/lib/serviceStatusBridge';
import { onlineManager } from '@tanstack/react-query';
import type { Listing } from '@/types/listing';
import { LButton } from '@/components/lister/Button';
import { LText } from '@/components/lister/Typography';
import { ConnectionErrorState } from '@/components/network/ConnectionErrorState';
import { MaintenanceReadOnlyNotice } from '@/components/network/MaintenanceNotice';
import { ListRowsSkeleton } from '@/components/network/SkeletonPulse';
import { DraftRestoreBanner } from '@/components/forms/DraftRestoreBanner';
import { useAuthSession } from '@/features/auth/AuthSessionProvider';
import { useFormDraft } from '@/features/forms/useFormDraft';
import { NETWORK_COPY, SERVICE_STATUS_COPY } from '@/features/network/networkConfig';
import { useNetwork } from '@/features/network/NetworkProvider';
import { useServiceStatus } from '@/features/network/ServiceStatusProvider';
import { useConnectionLoadState } from '@/features/network/useConnectionLoadState';
import { formatDraftAge } from '@/lib/formDraftStorage';
import { ListingFormContext } from '@/features/listings/forms/ListingFormContext';
import { mapListingToDraft } from '@/features/listings/edit/mapListingToDraft';
import type { CreateListingDraft } from '@/features/listings/create/draft';
import { placeToDraft } from '@/features/listings/create/placeToDraft';
import { mapDraftToBody } from '@/features/listings/create/mapDraftToBody';
import { stepFieldErrors } from '@/features/listings/create/validators';
import { CreateStepLocation } from '../create/CreateStepLocation';
import { CreateStepAmenities } from '../create/CreateStepAmenities';
import { CreateStepRules } from '../create/CreateStepRules';
import { PhotoPickerGrid } from '../PhotoPickerGrid';

export function PlaceEditor({listing,onClose}:{listing:Listing;onClose:()=>void}){
 const { size: designSize } = useDesktopDesign();
 const { session } = useAuthSession();
 const { reportOfflineFailure } = useNetwork();
 const { isMaintenance } = useServiceStatus();
 const queryClient=useQueryClient();
 const query=useQuery({queryKey:['owner-place',listing.placeId],queryFn:async()=>{const {data}=await api.get(`/api/listings/places/${listing.placeId}`);return data.data;}});
 const [draft,setDraft]=useState(()=>mapListingToDraft(listing));
 const [baseline,setBaseline]=useState<CreateListingDraft|null>(null);
 const [expectedUpdatedAt,setExpectedUpdatedAt]=useState<string>();
 const [loaded,setLoaded]=useState(false);const [saving,setSaving]=useState(false);const [error,setError]=useState<string|null>(null);
 const connection=useConnectionLoadState({isLoading:query.isLoading,isError:query.isError,error:query.error,fetchStatus:query.fetchStatus,hasData:loaded||Boolean(query.data),onRetry:()=>reload(),claimPersistentToast:false});
 useEffect(()=>{if(query.data&&!query.isFetching&&!loaded){const next={...mapListingToDraft(listing),...placeToDraft(query.data)};setDraft(next);setBaseline(next);setExpectedUpdatedAt(query.data.updatedAt);setLoaded(true);}},[query.data,query.isFetching,loaded,listing]);
 const isDirty=useMemo(()=>Boolean(baseline&&JSON.stringify(draft)!==JSON.stringify(baseline)),[draft,baseline]);
 const localDraft=useFormDraft<CreateListingDraft>({
  userId:session?.userId,
  formId:`edit-place:${listing.placeId}`,
  enabled:loaded&&Boolean(baseline),
  value:draft,
  isDirty,
  isRestorable:(saved)=>Boolean(baseline&&JSON.stringify(saved)!==JSON.stringify(baseline)),
  onRestore:(saved)=>setDraft(saved),
  onDiscard:()=>{if(baseline)setDraft(baseline);},
 });
 async function reload(){
  const result=await query.refetch();
  if(result.data&&!result.error){const next={...mapListingToDraft(listing),...placeToDraft(result.data)};setDraft(next);setBaseline(next);setExpectedUpdatedAt(result.data.updatedAt);setError(null);}
 }
 const errors=[1,3].flatMap(s=>stepFieldErrors(draft,s,true));
 const photos=draft.sharedPhotos??[];
 async function save(){
  if(isMaintenance){setError(null);return;}
  setError(null);setSaving(true);
  try{await api.patch(`/api/listings/places/${listing.placeId}`,{details:mapDraftToBody(draft),photos:photos.map(p=>({url:p.url??p.uri,caption:p.caption??''})),expectedUpdatedAt});
   await localDraft.clearSavedDraft();
   await queryClient.invalidateQueries({queryKey:['listings']});await queryClient.invalidateQueries({queryKey:['owner-place']});onClose();
  }catch(e){
   if(isMaintenanceModeError(e)){setError(null);}
   else{
    const kind=classifyRequestError(e,onlineManager.isOnline());
    if(kind==='offline'||kind==='server_error'){
     reportOfflineFailure({force:true,message:kind==='offline'?NETWORK_COPY.toastOffline:NETWORK_COPY.toastServer,onRetry:()=>void save()});
    }
    setError(kind==='offline'?NETWORK_COPY.toastOffline:axios.isAxiosError(e)?e.response?.data?.error?.message??'Could not save shared details.':String(e));
   }
  }finally{setSaving(false);}
 }
 return <View style={{gap:designSize(24)}}>
  <LButton label="Close shared details" variant="secondary" onPress={onClose}/>
  <LText variant="title">{draft.placeKind==='building'?'Building details':'Apartment details'}</LText>
  <LText tone="muted">Changes apply to units using the shared details. Electricity set differently in a unit stays as you set it there.</LText>
  {isMaintenance?<MaintenanceReadOnlyNotice/>:null}
  {localDraft.pendingDraft?<DraftRestoreBanner subtitle={`We saved your unsaved changes (${formatDraftAge(localDraft.pendingDraft.savedAt)}).`} onContinue={localDraft.continueDraft} onStartOver={localDraft.startOver}/>:null}
  {connection.phase==='skeleton'?<ListRowsSkeleton rows={4}/>:connection.phase==='offline_error'||connection.phase==='server_error'||connection.phase==='client_error'?<ConnectionErrorState compact variant={connection.phase==='offline_error'?'offline':'server_error'} onAction={()=>void connection.handleRetry()}/>:!loaded?<ListRowsSkeleton rows={4}/>:
  <ListingFormContext.Provider value={{draft,patch:p=>setDraft(d=>({...d,...p})),setPhotos:u=>setDraft(d=>({...d,photos:typeof u==='function'?u(d.photos):u})),
   committedStep:8,setStep:()=>{},goNext:()=>false,goBack:()=>{},saveAndExit:async()=>{},reset:async()=>{},showValidation:true,fieldErrors:errors,fieldInvalid:f=>errors.includes(f),setShowValidation:()=>{},
   formChrome:'edit',lockedFields:new Set(['genderRestriction']),isLocked:f=>f==='genderRestriction'}}>
   <CreateStepLocation/><CreateStepAmenities/><CreateStepRules sharedOnly/>
   <PhotoPickerGrid shared photos={photos} setPhotos={u=>setDraft(d=>({...d,sharedPhotos:typeof u==='function'?u(d.sharedPhotos??[]):u}))}/>
   {error?<><LText tone="danger" accessibilityRole="alert">{error}</LText><LButton label="Reload saved shared details" variant="secondary" onPress={()=>void reload()} loading={query.isFetching}/></>:null}
   <LButton label="Save shared details" onPress={()=>void save()} loading={saving} disabled={isMaintenance||errors.length>0||photos.some(p=>p.status!=='ready')}/>
  </ListingFormContext.Provider>}
 </View>;
}
