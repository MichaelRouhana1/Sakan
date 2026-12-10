import {searchDebug} from '@/features/search/searchDebug';
import React, { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Studently } from '@/constants/theme';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useSearchSuggestions } from '@/features/search/useSearchSuggestions';
import { recentKey } from '@/features/search/recentSearches';
import type { SearchSuggestion } from '@/features/search/types';
import type { SearchAutocompleteProps } from './SearchAutocomplete';
import { SearchDestinationContent } from './SearchDestinationContent';
import { SearchSheetInput } from './SearchSheetInput';
import type { SearchSheetInputHandle } from './SearchSheetInput.types';
import { isNearby, nearbyCountLabel, OSM_ATTRIBUTION, SEARCH_TYPE_LABEL } from './searchDisplay';
const web=Platform.OS==='web';
// Same springs / timings as the native Reanimated morph (MobileSearchAutocomplete.tsx).
const PRESS_EASE=Easing.bezier(0.2,0,0,1);
const OPEN_SPRING={mass:1,stiffness:180,damping:26.85,overshootClamping:true,energyThreshold:2.5e-5};
const CLOSE_SPRING={mass:1,stiffness:250,damping:31.65,overshootClamping:true,energyThreshold:2.5e-5};
const BACK_ICON_SPRING={damping:18,stiffness:180,mass:0.85};
const REDUCED_OPEN_MS=220;
const REDUCED_CLOSE_MS=185;
const FLIGHT_CORNER_RADIUS=28;
const AnimatedPressable=Animated.createAnimatedComponent(Pressable);
const icons={governorate:'map-outline',district:'map-outline',city:'location-outline',area:'location-outline',locality:'location-outline',neighborhood:'location-outline',campus:'school-outline',place:'business-outline',street:'trail-sign-outline',hood:'location-outline'} as const;
const words=['City','University','Property'];
function useWord(enabled:boolean,reduced:boolean) {
 const [frame,setFrame]=useState({word:0,count:0,deleting:false});
 useEffect(()=>{
  if(!enabled||reduced)return;
  const text=words[frame.word];
  const delay=frame.deleting?(frame.count?28:400):(frame.count===text.length?2000:55);
  const timer=setTimeout(()=>setFrame(x=>x.deleting?(x.count?{...x,count:x.count-1}:{word:(x.word+1)%words.length,count:0,deleting:false}):(x.count===words[x.word].length?{...x,deleting:true}:{...x,count:x.count+1})),delay);
  return()=>clearTimeout(timer);
 },[enabled,reduced,frame]);
 return reduced?'city, area or university':words[frame.word].slice(0,frame.count);
}
export function MobileSearchAutocomplete({value:launchValue,onSelect,onSubmitText,variant='bar',containerStyle,barStyle,autoFocus,recentSuggestions=[],onClearRecents,recentsError,recentPersistenceError,onRetryRecents,onOpenSearch,suggestionsEnabled=true}:SearchAutocompleteProps) {
 const [value,setValue]=useState('');
 const dimensions=useWindowDimensions(),insets=useContext(SafeAreaInsetsContext)??{top:0,bottom:0,left:0,right:0};
 const [focused,setFocused]=useState(false),[visible,setVisible]=useState(false),[composing,setComposing]=useState(false),[active,setActive]=useState(-1);
 const [viewport,setViewport]=useState({height:dimensions.height,top:0});
 const input=useRef<SearchSheetInputHandle>(null),trigger=useRef<View>(null),scroll=useRef<ScrollView>(null);
 const closing=useRef(false),historyOwned=useRef(false);
 const grids=useRef<Record<string,ScrollView|null>>({}),gridTargets=useRef<Record<number,{group:string;x:number}>>({}),rowRefs=useRef<Record<number,View|null>>({}),scrollY=useRef(0);
 const reduced=useReducedMotion();
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const listId=`mobile-search-${id}`;
 const query=useSearchSuggestions(value,visible&&!composing&&suggestionsEnabled);
 const typed=[...value.trim().normalize('NFKC').replace(/[\p{M}\u0640\u200b-\u200f\ufeff]/gu,'')].length>=2;
 const arabic=/[\u0600-\u06ff]/.test(value);
 const areas=(query.data?.sections.topAreas??[]);
 const campuses=(query.data?.sections.topCampuses??[]);
 const freshDefaults=[...areas,...campuses];
 const recents=recentSuggestions.slice(0,8).map(item=>freshDefaults.find(fresh=>recentKey(fresh)===recentKey(item))??item);
 const items=useMemo(()=>typed?query.data?.results??[]:[...recents,...areas,...campuses],[typed,query.data,recentSuggestions]);
 const word=useWord(!visible&&!launchValue,reduced);
 // Resolved launcher appearance so the morphing ghost matches the bar 1:1 (same as native).
 const flatLauncherStyle:ViewStyle=useMemo(()=>StyleSheet.flatten([styles.launcher,variant==='pill'?styles.hero:styles.compact,containerStyle as ViewStyle|undefined,barStyle])||{},[variant,containerStyle,barStyle]);
 const restingBorderWidth=typeof flatLauncherStyle.borderWidth==='number'?flatLauncherStyle.borderWidth:variant==='pill'?2:1;
 const restingBorderColor=typeof flatLauncherStyle.borderColor==='string'?flatLauncherStyle.borderColor:variant==='pill'?'#ea3f4a':'#e5e7eb';
 const hasExplicitBorderBottom=typeof flatLauncherStyle.borderBottomWidth==='number';
 const restingBorderBottomWidth=typeof flatLauncherStyle.borderBottomWidth==='number'?flatLauncherStyle.borderBottomWidth:restingBorderWidth;
 const restingBorderBottomColor=typeof flatLauncherStyle.borderBottomColor==='string'?flatLauncherStyle.borderBottomColor:undefined;
 const sheetWidth=dimensions.width,sheetHeight=viewport.height;
 const pressScale=useSharedValue(1),launcherHiddenSV=useSharedValue(0);
 const anchorX=useSharedValue(16),anchorY=useSharedValue(120),anchorW=useSharedValue(Math.max(120,dimensions.width-32)),anchorH=useSharedValue(variant==='pill'?62:44);
 const targetW=useSharedValue(sheetWidth),targetH=useSharedValue(sheetHeight),topInsetSV=useSharedValue(insets.top),isReducedSV=useSharedValue(reduced?1:0);
 const restingBorderWidthSV=useSharedValue(restingBorderWidth),hasExplicitBorderBottomSV=useSharedValue(hasExplicitBorderBottom?1:0),restingBorderBottomWidthSV=useSharedValue(restingBorderBottomWidth);
 const morphProgress=useSharedValue(0),reducedOpacity=useSharedValue(0),closeIconScale=useSharedValue(1);
 useEffect(()=>{
  targetW.value=sheetWidth;targetH.value=sheetHeight;topInsetSV.value=insets.top;isReducedSV.value=reduced?1:0;
  restingBorderWidthSV.value=restingBorderWidth;hasExplicitBorderBottomSV.value=hasExplicitBorderBottom?1:0;restingBorderBottomWidthSV.value=restingBorderBottomWidth;
 },[sheetWidth,sheetHeight,insets.top,reduced,restingBorderWidth,hasExplicitBorderBottom,restingBorderBottomWidth]);
 const measureLauncher=useCallback((done:(rect:{x:number;y:number;w:number;h:number})=>void)=>{
  const node=trigger.current as unknown as (HTMLElement&{measureInWindow?:(cb:(x:number,y:number,w:number,h:number)=>void)=>void})|null;
  const fallback={x:16,y:120,w:Math.max(120,dimensions.width-32),h:variant==='pill'?62:44};
  if(node&&typeof node.getBoundingClientRect==='function'&&node.offsetWidth>0){
   // Layout box centred on the transformed rect, so the 0.98 press scale never skews the anchor.
   const r=node.getBoundingClientRect(),w=node.offsetWidth,h=node.offsetHeight;
   done({x:r.left+r.width/2-w/2,y:r.top+r.height/2-h/2,w,h});return;
  }
  if(!node?.measureInWindow){done(fallback);return;}
  node.measureInWindow((x,y,w,h)=>done(w>0&&h>0?{x,y,w,h}:fallback));
 },[dimensions.width,variant]);
 const syncAnchor=useCallback((rect:{x:number;y:number;w:number;h:number})=>{
  anchorX.value=rect.x;anchorY.value=rect.y;anchorW.value=rect.w;anchorH.value=rect.h;
 },[]);
 const open=()=>{
  if(closing.current||visible)return;
  pressScale.value=withTiming(1,{duration:140,easing:PRESS_EASE});
  measureLauncher(rect=>{
   syncAnchor(rect);
   if(reduced){morphProgress.value=1;reducedOpacity.value=0;closeIconScale.value=1;}
   else{morphProgress.value=0;reducedOpacity.value=1;closeIconScale.value=0.6;}
   // Real launcher stays visible until the sheet is actually presented (no tap blink).
   launcherHiddenSV.value=0;
   closing.current=false;setValue('');setComposing(false);setActive(-1);setVisible(true);onOpenSearch?.();
  });
 };
 // Sheet is on screen: hide the real launcher and reveal the morph shell on the same frame.
 const onModalPresented=useCallback(()=>{if(!reduced&&!closing.current)launcherHiddenSV.value=1;},[reduced]);
 const onModalLayout=useCallback((e:LayoutChangeEvent)=>{
  const {width,height}=e.nativeEvent.layout;
  if(width>0&&height>0){targetW.value=width;targetH.value=height;}
  onModalPresented();
 },[onModalPresented]);
 useLayoutEffect(()=>{
  if(!visible)return;
  if(reduced){reducedOpacity.value=withTiming(1,{duration:REDUCED_OPEN_MS,easing:Easing.out(Easing.quad)});return;}
  morphProgress.value=withSpring(1,OPEN_SPRING);
  closeIconScale.value=withSpring(1,BACK_ICON_SPRING);
  // Fallback in case Modal onLayout is late: the shell must never stay hidden.
  const raf=requestAnimationFrame(()=>requestAnimationFrame(onModalPresented));
  return()=>cancelAnimationFrame(raf);
 },[visible,reduced]);
 const close=useCallback((after?:()=>void,fromHistory=false)=>{
  if(closing.current)return;closing.current=true;
  Keyboard.dismiss();input.current?.blur();
  let animationDone=false,historyDone=true,completed=false;
  let safety:ReturnType<typeof setTimeout>|null=null;
  const finish=()=>{
   if(!animationDone||!historyDone||completed)return;completed=true;
   if(safety)clearTimeout(safety);
   // Restore the real launcher before the sheet unmounts so there is no frame gap.
   launcherHiddenSV.value=0;
   requestAnimationFrame(()=>{
    setVisible(false);setFocused(false);setComposing(false);setActive(-1);closing.current=false;
    // Let the router consume popstate before applying a new search destination.
    if(after){if(web)requestAnimationFrame(after);else after();}
    else if(web)setTimeout(()=>{(trigger.current as unknown as HTMLElement)?.focus?.({preventScroll:true});},0);
   });
  };
  const animationEnded=()=>{animationDone=true;finish();};
  safety=setTimeout(animationEnded,reduced?REDUCED_CLOSE_MS+140:680);
  if(web&&historyOwned.current&&!fromHistory&&window.history.state?.studentlySearchSheet===id){
   historyDone=false;historyOwned.current=false;
   window.addEventListener('popstate',()=>{historyDone=true;finish();},{once:true});window.history.back();
  }
  // Shrink the sheet back into the pill, same path as the app.
  // Re-measure the live bar (the page may have scrolled while the sheet was open).
  measureLauncher(rect=>{
   syncAnchor(rect);
   if(isReducedSV.value>0.5){
    reducedOpacity.value=withTiming(0,{duration:REDUCED_CLOSE_MS,easing:Easing.out(Easing.quad)},finished=>{if(finished)runOnJS(animationEnded)();});
    return;
   }
   closeIconScale.value=withTiming(0.65,{duration:220,easing:PRESS_EASE});
   morphProgress.value=withSpring(0,CLOSE_SPRING,finished=>{if(finished)runOnJS(animationEnded)();});
  });
 },[reduced,id,measureLauncher,syncAnchor]);
 const select=(item:SearchSuggestion)=>{searchDebug('select.begin',{id:item.id,closing:closing.current});if(!closing.current)close(()=>{searchDebug('select.afterClose',{id:item.id});onSelect(item);});};
 const submit=()=>{
  if(composing||closing.current)return;
  if(items.length&&(active>=0||typed))select(items[Math.max(0,active)]);
  else close(()=>onSubmitText(value.trim()));
 };
 useEffect(()=>{if(autoFocus)open();},[]);
 useEffect(()=>{setActive(-1);scrollY.current=0;scroll.current?.scrollTo({y:0,animated:false});},[value,query.data,recentSuggestions]);
 useEffect(()=>{
  if(!visible)return;
  if(!web)return;
  const owner=document.getElementById('studently-web-shell');
  const saved={body:document.body.style.overflow,html:document.documentElement.style.overflow,owner:owner?.style.overflow??''};
  document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';if(owner)owner.style.overflow='hidden';
  window.history.pushState({...window.history.state,studentlySearchSheet:id},'');historyOwned.current=true;
  const back=()=>{if(window.history.state?.studentlySearchSheet!==id){historyOwned.current=false;close(undefined,true);}};
  const resize=()=>setViewport({height:window.visualViewport?.height??window.innerHeight,top:window.visualViewport?.offsetTop??0});
  resize();window.addEventListener('popstate',back);window.visualViewport?.addEventListener('resize',resize);window.visualViewport?.addEventListener('scroll',resize);
  return()=>{
   document.body.style.overflow=saved.body;document.documentElement.style.overflow=saved.html;if(owner)owner.style.overflow=saved.owner;
   window.removeEventListener('popstate',back);window.visualViewport?.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('scroll',resize);
   if(historyOwned.current&&window.history.state?.studentlySearchSheet===id){historyOwned.current=false;window.history.back();}
  };
 },[visible]);
 useEffect(()=>{
  if(active<0)return;
  if(web){document.getElementById(`${listId}-${active}`)?.scrollIntoView({block:'nearest'});return;}
  const target=gridTargets.current[active];if(target)grids.current[target.group]?.scrollTo({x:target.x,animated:!reduced});
  rowRefs.current[active]?.measureInWindow((_x,y,_w,h)=>scroll.current?.getNativeScrollRef()?.measureInWindow((_sx,sy,_sw,sh)=>{
   const delta=y<sy?y-sy-12:y+h>sy+sh?y+h-sy-sh+12:0;
   if(delta)scroll.current?.scrollTo({y:Math.max(0,scrollY.current+delta),animated:!reduced});
  }));
 },[active,reduced,listId]);
 function keyboard(event:any) {
  const key=event.nativeEvent.key;
  if(composing||event.nativeEvent.isComposing)return;
  if(['ArrowDown','ArrowUp','Home','End','Escape'].includes(key))event.preventDefault?.();
  if(key==='ArrowDown'&&items.length)setActive(x=>Math.min(items.length-1,x+1));
  if(key==='ArrowUp'&&items.length)setActive(x=>Math.max(0,x-1));
  if(key==='Home'&&active>=0)setActive(0);
  if(key==='End'&&active>=0)setActive(items.length-1);
  // Match Amber: Escape resets the phone selection; Back closes the sheet.
  if(key==='Escape'){setActive(-1);input.current?.blur();}
 }
 // --- Animated styles: identical keyframes to the native morph ---
 const launcherAnimStyle=useAnimatedStyle(()=>({opacity:isReducedSV.value>0.5?1:1-launcherHiddenSV.value,transform:[{scale:pressScale.value}]}));
 const washAnimStyle=useAnimatedStyle(()=>{
  const p=isReducedSV.value>0.5?reducedOpacity.value:morphProgress.value;
  return {opacity:interpolate(p,[0,0.85],[0,1],Extrapolation.CLAMP)};
 });
 const morphShadowStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {left:0,top:0,width:targetW.value,height:targetH.value,borderRadius:0,opacity:reducedOpacity.value,boxShadow:'0px 0px 0px rgba(0,0,0,0)'} as any;
  const p=morphProgress.value,gate=launcherHiddenSV.value;
  const end=interpolate(p,[0.88,1],[FLIGHT_CORNER_RADIUS,0],Extrapolation.CLAMP);
  const op=gate*interpolate(p,[0,0.18,0.85,1],[0,0.2,0.14,0],Extrapolation.CLAMP);
  const rad=interpolate(p,[0,0.18,0.85,1],[0,20,18,0],Extrapolation.CLAMP);
  const offY=interpolate(p,[0,0.18,1],[0,8,0],Extrapolation.CLAMP);
  return {
   left:interpolate(p,[0,1],[anchorX.value,0],Extrapolation.CLAMP),
   top:interpolate(p,[0,1],[anchorY.value,0],Extrapolation.CLAMP),
   width:interpolate(p,[0,1],[anchorW.value,targetW.value],Extrapolation.CLAMP),
   height:interpolate(p,[0,1],[anchorH.value,targetH.value],Extrapolation.CLAMP),
   borderRadius:interpolate(p,[0,1],[anchorH.value/2,end],Extrapolation.CLAMP),
   opacity:gate,
   boxShadow:`0px ${offY}px ${rad}px rgba(0,0,0,${op})`,
  } as any;
 });
 const morphClipStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {borderRadius:0,borderWidth:0};
  const p=morphProgress.value;
  const end=interpolate(p,[0.88,1],[FLIGHT_CORNER_RADIUS,0],Extrapolation.CLAMP);
  const base={
   borderRadius:interpolate(p,[0,1],[anchorH.value/2,end],Extrapolation.CLAMP),
   borderWidth:interpolate(p,[0,0.25],[restingBorderWidthSV.value,0],Extrapolation.CLAMP),
  };
  if(hasExplicitBorderBottomSV.value>0.5)return {...base,borderBottomWidth:interpolate(p,[0,0.25],[restingBorderBottomWidthSV.value,0],Extrapolation.CLAMP)};
  return base;
 });
 const launcherGhostStyle=useAnimatedStyle(()=>{
  const p=morphProgress.value;
  const currentH=interpolate(p,[0,1],[anchorH.value,targetH.value],Extrapolation.CLAMP);
  const bw=interpolate(p,[0,0.25],[restingBorderWidthSV.value,0],Extrapolation.CLAMP);
  return {
   width:Math.max(0,anchorW.value-2*bw),
   height:Math.max(0,anchorH.value-2*bw),
   opacity:isReducedSV.value>0.5?0:interpolate(p,[0,0.22],[1,0],Extrapolation.CLAMP),
   transform:[{translateY:(currentH-anchorH.value)/2},{scale:interpolate(p,[0,0.24],[1,0.96],Extrapolation.CLAMP)}],
  };
 });
 const innerPageFrameStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {transform:[{translateX:0},{translateY:0}]};
  const p=morphProgress.value;
  const currentW=interpolate(p,[0,1],[anchorW.value,targetW.value],Extrapolation.CLAMP);
  // Align the header centreline (insets.top + 34) with the launcher centreline at p = 0.
  const startShiftY=-(topInsetSV.value+(68-anchorH.value)/2);
  return {transform:[{translateX:(currentW-targetW.value)/2},{translateY:interpolate(p,[0,1],[startShiftY,0],Extrapolation.CLAMP)}]};
 });
 const headerAnimStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {opacity:1,transform:[{scale:1}]};
  const p=morphProgress.value;
  return {opacity:interpolate(p,[0.18,0.56],[0,1],Extrapolation.CLAMP),transform:[{scale:interpolate(p,[0.18,1],[0.96,1],Extrapolation.CLAMP)}]};
 });
 const backIconAnimStyle=useAnimatedStyle(()=>({transform:[{scale:isReducedSV.value>0.5?1:closeIconScale.value}]}));
 const sec0AnimStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {opacity:1,transform:[{translateY:0}]};
  const p=morphProgress.value;
  return {opacity:interpolate(p,[0.22,0.68],[0,1],Extrapolation.CLAMP),transform:[{translateY:interpolate(p,[0.22,0.85],[14,0],Extrapolation.CLAMP)}]};
 });
 const sec1AnimStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {opacity:1,transform:[{translateY:0}]};
  const p=morphProgress.value;
  return {opacity:interpolate(p,[0.32,0.78],[0,1],Extrapolation.CLAMP),transform:[{translateY:interpolate(p,[0.32,0.92],[18,0],Extrapolation.CLAMP)}]};
 });
 const sec2AnimStyle=useAnimatedStyle(()=>{
  if(isReducedSV.value>0.5)return {opacity:1,transform:[{translateY:0}]};
  const p=morphProgress.value;
  return {opacity:interpolate(p,[0.42,0.88],[0,1],Extrapolation.CLAMP),transform:[{translateY:interpolate(p,[0.42,1],[22,0],Extrapolation.CLAMP)}]};
 });
 const sectionAnimStyles=[sec0AnimStyle,sec1AnimStyle,sec2AnimStyle];
 const option=(item:SearchSuggestion,mode:'typed'|'recent'|'area'|'campus',index:number)=>{
  const selected=index===active;
  return <Pressable key={recentKey(item)} nativeID={`${listId}-${index}`} accessibilityRole="button" accessibilityLabel={`${item.label.en}, ${item.context.en}, ${SEARCH_TYPE_LABEL[item.type]}`} accessibilityState={{selected}}
   {...(web?{'role':'option','aria-selected':selected,dataSet:{searchType:item.type}}:{} as object)}
   ref={node=>{rowRefs.current[index]=node;}}
   onPress={()=>{searchDebug('option.onPress',{type:item.type,id:item.id,url:item.url});select(item);}} style={({pressed})=>[mode==='typed'?styles.row:mode==='recent'?styles.recentRow:styles.gridRow,(pressed||selected)&&styles.selected]}>
    {mode!=='typed'?<SearchDestinationContent item={item} recent={mode==='recent'}/>:<>
     <View style={styles.iconTile}><Ionicons name={icons[item.type]} size={22} color={selected?'#ea3f4a':'#667085'}/></View>
     <View style={styles.rowBody}>
      <Text style={[styles.rowTitle,arabic&&styles.rtl]}>{arabic?item.label.ar:item.label.en}</Text>
      <Text style={[styles.translation,!arabic&&styles.rtl]}>{arabic?item.label.en:item.label.ar}</Text>
      <Text style={styles.context}>{item.context.en} · {item.context.ar}{isNearby(item)?` · ${nearbyCountLabel(item)}`:''}</Text>
     </View>
     <Text style={styles.badge}>{SEARCH_TYPE_LABEL[item.type]}</Text>
    </>}
  </Pressable>;
 };
 function section(title:string,entries:SearchSuggestion[],mode:'recent'|'area'|'campus',start:number,slotIndex:number) {
  if(!entries.length)return null;
  const half=Math.ceil(entries.length/2),columnWidth=Math.round((dimensions.width-32)*.48);
  return <Animated.View style={[styles.section,sectionAnimStyles[Math.min(slotIndex,2)]]} accessibilityLabel={title} {...(web?{role:'group'}:{} as object)}>
   <View style={styles.sectionHead}><Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {mode==='recent'&&onClearRecents&&<Pressable accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={onClearRecents} hitSlop={6} style={styles.clearRecents}><Text style={styles.link}>Clear all</Text></Pressable>}
   </View>
   {mode==='recent'?<View style={styles.recentList}>{entries.map((item,index)=>option(item,mode,start+index))}</View>:
    <ScrollView ref={node=>{grids.current[mode]=node;}} horizontal style={styles.horizontalGrid} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" nestedScrollEnabled directionalLockEnabled contentContainerStyle={styles.gridContent}
     {...(web?{dataSet:{searchGrid:mode}}:{} as object)}>
     {Array.from({length:half},(_,column)=><View key={column} style={{width:columnWidth,gap:12}}>
      {[column,column+half].filter(index=>index<entries.length).map(index=>{gridTargets.current[start+index]={group:mode,x:column*(columnWidth+8)};return option(entries[index],mode,start+index);})}
     </View>)}
    </ScrollView>}
  </Animated.View>;
 }
 gridTargets.current={};
 const label=launchValue||(variant==='pill'?`Search by ${word}`:'Search city, area or university');
 let visibleSlot=0;
 const recentSlot=recents.length?visibleSlot++:0,areaSlot=areas.length?visibleSlot++:0,campusSlot=campuses.length?visibleSlot++:0;
 return <>
  <AnimatedPressable ref={trigger as any} collapsable={false} accessibilityRole="button" accessibilityLabel="Open search" onPress={open}
   onPressIn={()=>{if(!reduced&&!visible)pressScale.value=withTiming(0.98,{duration:110,easing:PRESS_EASE});}}
   onPressOut={()=>{if(!reduced)pressScale.value=withTiming(1,{duration:180,easing:PRESS_EASE});}}
   style={[styles.launcher,variant==='pill'?styles.hero:styles.compact,containerStyle,barStyle,launcherAnimStyle]}
   {...(web?{dataSet:{mobileSearchLauncher:variant}}:{} as object)}>
   <Text style={[styles.launcherText,variant==='pill'&&styles.heroText]} numberOfLines={1}>{label}</Text>
   <View style={[styles.searchAction,variant==='pill'&&styles.heroAction]}><Ionicons name="search" size={variant==='pill'?22:18} color="#fff"/></View>
  </AnimatedPressable>
  <Modal accessibilityLabel="Search Lebanon" visible={visible} transparent animationType="none" onRequestClose={()=>{if(web){setActive(-1);input.current?.blur();}else close();}} onShow={()=>{onModalPresented();if(autoFocus)input.current?.focus();}} statusBarTranslucent navigationBarTranslucent>
   <View style={styles.backdrop} onLayout={onModalLayout}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.frostedWash,washAnimStyle]}/>
    <Animated.View style={[styles.morphShadowWrap,morphShadowStyle]}>
    <Animated.View accessibilityViewIsModal accessibilityLabel="Search Lebanon" {...(web?{dataSet:{mobileSearchSheet:'true'}}:{} as object)} style={[styles.morphClipShell,{borderColor:restingBorderColor},restingBorderBottomColor?{borderBottomColor:restingBorderBottomColor}:null,morphClipStyle]}>
     <Animated.View style={[styles.innerPageFrame,{width:sheetWidth,height:sheetHeight,paddingTop:insets.top},innerPageFrameStyle]}>
     <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
      <Animated.View style={[styles.header,headerAnimStyle]}>
       <Pressable accessibilityRole="button" accessibilityLabel="Back from search" onPress={()=>close()} hitSlop={5} style={styles.back}><Animated.View style={backIconAnimStyle}><Ionicons name="chevron-back" size={25} color="#263244"/></Animated.View></Pressable>
       <View style={[styles.inputWrap,focused&&styles.inputFocused]}>
        <Ionicons name="search" size={20} color="#98a2b3" style={{marginLeft:14}}/>
        <SearchSheetInput ref={input} value={value} onChangeText={setValue} onSubmit={submit} onKeyboard={keyboard} onComposing={setComposing}
         listId={listId} activeId={active>=0?`${listId}-${active}`:undefined} arabic={arabic} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}/>
        {value?<Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={()=>{setValue('');input.current?.focus();}} hitSlop={4} style={styles.clear}><Ionicons name="close-circle" size={20} color="#98a2b3"/></Pressable>:null}
       </View>
      </Animated.View>
      <ScrollView ref={scroll} onScroll={event=>{scrollY.current=event.nativeEvent.contentOffset.y;}} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={[styles.listContent,{paddingBottom:24+insets.bottom}]} keyboardShouldPersistTaps="always" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
       {typed&&<View style={styles.locationHeading}><Text style={styles.locationLabel}>Suggested places</Text></View>}
       <View nativeID={listId} {...(web?{role:'listbox','aria-label':'Search suggestions','aria-busy':query.isFetching}:{} as object)}>
        {typed?<Animated.View style={sec0AnimStyle}>
         {(query.isFetching||composing)?<View style={styles.loading}><Text style={styles.context}>Searching Lebanon...</Text>{[0,1,2].map(x=><View key={x} style={styles.skeleton}/>)}</View>:
          query.isError?<View style={styles.empty}><Text style={styles.emptyTitle}>Search is unavailable</Text><Pressable onPress={()=>query.refetch()} style={styles.retry}><Text style={styles.link}>Try again</Text></Pressable></View>:
          items.length?items.map((item,index)=>option(item,'typed',index)):<View style={styles.empty}><Ionicons name="search-outline" size={30} color="#98a2b3"/><Text style={styles.emptyTitle}>No places found.</Text><Text style={styles.emptyText}>Try another spelling, city, area or university.</Text></View>}
        </Animated.View>:<>
         {recentsError&&<View style={styles.historyError}><Text style={styles.context}>Recent searches unavailable.</Text><Pressable onPress={onRetryRecents} hitSlop={8}><Text style={styles.link}>Retry</Text></Pressable></View>}
         {recentPersistenceError&&<Text style={styles.historyError}>Recent searches are saved for this session only.</Text>}{section('Recently searched',recents,'recent',0,recentSlot)}
         {section('Top areas',areas,'area',recents.length,areaSlot)}
         {section('Top universities',campuses,'campus',recents.length+areas.length,campusSlot)}
         {query.isFetching&&<View style={styles.loading}><Text style={styles.context}>Loading popular locations...</Text></View>}
         {query.isError&&<View style={styles.empty}><Text style={styles.context}>Popular locations are unavailable.</Text><Pressable onPress={()=>query.refetch()} style={styles.retry}><Text style={styles.link}>Try again</Text></Pressable></View>}
        </>}
       </View>
       {typed&&<Pressable accessibilityRole="button" onPress={()=>close(()=>onSubmitText(value.trim()))} style={styles.searchAll}><Ionicons name="search-outline" size={17} color="#ea3f4a"/><Text style={styles.link}>Search all for “{value.trim()}”</Text><Ionicons name="arrow-forward" size={17} color="#ea3f4a"/></Pressable>}
       {typed&&items.some(isNearby)&&<Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(OSM_ATTRIBUTION.url)} hitSlop={8} style={styles.attribution}><Text style={styles.attributionText}>{OSM_ATTRIBUTION.text}</Text></Pressable>}
      </ScrollView>
      <Text accessibilityLiveRegion="polite" {...(web?{role:'status'}:{} as object)} style={styles.sr}>{query.isFetching?'Searching':typed?`${items.length} suggestions available`:'Popular locations and campuses'}</Text>
     </KeyboardAvoidingView>
     </Animated.View>
     {/* Launcher ghost inside the shell: owns p in [0, 0.22] so the header never overlaps it */}
     <Animated.View pointerEvents="none" style={[styles.launcherGhost,variant==='pill'?styles.heroGhostPad:styles.compactGhostPad,flatLauncherStyle.paddingLeft!=null?{paddingLeft:flatLauncherStyle.paddingLeft}:null,flatLauncherStyle.paddingRight!=null?{paddingRight:flatLauncherStyle.paddingRight}:null,launcherGhostStyle]}>
      <Text style={[styles.launcherText,variant==='pill'&&styles.heroText]} numberOfLines={1}>{label}</Text>
      <View style={[styles.searchAction,variant==='pill'&&styles.heroAction]}><Ionicons name="search" size={variant==='pill'?22:18} color="#fff"/></View>
     </Animated.View>
    </Animated.View>
    </Animated.View>
   </View>
  </Modal>
 </>;
}
const styles=StyleSheet.create({
 flex:{flex:1,minHeight:0},nativeFill:{height:'100%'},backdrop:{flex:1},
 frostedWash:{backgroundColor:'rgba(244,245,247,0.72)',backdropFilter:'blur(14px)',WebkitBackdropFilter:'blur(14px)'} as ViewStyle,
 morphShadowWrap:{position:'absolute',backgroundColor:'#fff'},
 morphClipShell:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:'#fff',overflow:'hidden'},
 innerPageFrame:{position:'absolute',left:0,top:0,backgroundColor:'#fff'},
 launcherGhost:{position:'absolute',left:0,top:0,flexDirection:'row',alignItems:'center',gap:8},heroGhostPad:{paddingLeft:22,paddingRight:6},compactGhostPad:{paddingLeft:16,paddingRight:4},
 launcher:{flexDirection:'row',alignItems:'center',backgroundColor:'#fff',borderColor:'#e5e7eb',borderWidth:1,borderRadius:999,gap:8},hero:{height:62,paddingLeft:22,paddingRight:6,borderWidth:2,borderColor:'#ea3f4a'},compact:{minHeight:44,paddingVertical:5,paddingLeft:16,paddingRight:4},launcherText:{fontFamily:Studently.type.body,fontSize:13,color:'#667085',flex:1},heroText:{fontSize:15},searchAction:{width:32,height:32,borderRadius:99,backgroundColor:'#ea3f4a',alignItems:'center',justifyContent:'center'},heroAction:{width:46,height:46},
 header:{flexDirection:'row',alignItems:'center',paddingVertical:5,paddingRight:12,paddingLeft:4,gap:2,borderBottomWidth:0,minHeight:68,backgroundColor:'#fff'},back:{width:40,height:44,alignItems:'center',justifyContent:'center'},inputWrap:{flex:1,flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:'transparent',borderRadius:28,backgroundColor:'#fff',height:48,boxShadow:'0 3px 14px rgba(16,24,40,0.10)'},clear:{height:40,width:36,alignItems:'center',justifyContent:'center'},
 listContent:{paddingBottom:24},locationHeading:{paddingHorizontal:16,paddingVertical:16,gap:8,flexDirection:'row',alignItems:'center',borderBottomColor:'#f2f4f7',borderBottomWidth:1},locationLabel:{fontFamily:Studently.type.bodyMedium,fontSize:12,color:'#344054'},section:{paddingBottom:16,borderBottomWidth:1,borderBottomColor:'#f0f1f4'},sectionHead:{paddingTop:16,paddingHorizontal:16,paddingBottom:10,flexDirection:'row',alignItems:'center',gap:6},sectionTitle:{fontFamily:Studently.type.bodyMedium,fontSize:15,color:'#667085',flex:1},clearRecents:{minHeight:44,minWidth:44,paddingVertical:4,paddingLeft:8,alignItems:'flex-end',justifyContent:'center'},horizontalGrid:{flexGrow:0,flexShrink:0,minHeight:140},gridContent:{paddingHorizontal:16,gap:8},gridRow:{width:'100%',height:64,paddingVertical:4,borderRadius:10},recentList:{paddingHorizontal:16,gap:8},recentRow:{height:64,width:'100%',paddingVertical:4,borderRadius:10},inputFocused:{borderColor:'#ea3f4a'},
 row:{flexDirection:'row',alignItems:'center',padding:16,gap:12,borderBottomColor:'#f2f4f7',borderBottomWidth:1,minHeight:88},selected:{backgroundColor:'#fff1f2',borderColor:'#f9b5ba'},iconTile:{width:34,height:34,borderRadius:9,backgroundColor:'#f3f4f6',alignItems:'center',justifyContent:'center'},rowBody:{flex:1,minWidth:0,gap:3},rowTitle:{fontFamily:Studently.type.bodyMedium,fontSize:14,lineHeight:21,color:'#111928'},translation:{fontSize:12,lineHeight:19,color:'#667085'},context:{fontFamily:Studently.type.body,fontSize:12,lineHeight:19,color:'#667085'},badge:{fontFamily:Studently.type.bodyMedium,fontSize:10,color:'#667085',borderColor:'#e4e7ec',borderWidth:1,borderRadius:5,paddingHorizontal:5,paddingVertical:2},rtl:{writingDirection:'rtl',textAlign:'right'},
 loading:{padding:20,gap:16},skeleton:{height:38,borderRadius:8,backgroundColor:'#f3f4f6'},empty:{paddingHorizontal:28,paddingVertical:48,alignItems:'center',gap:12},emptyTitle:{fontFamily:Studently.type.bodySemi,fontSize:16,color:'#344054'},emptyText:{fontFamily:Studently.type.body,fontSize:14,lineHeight:22,color:'#667085',textAlign:'center'},retry:{padding:12},link:{fontFamily:Studently.type.bodyMedium,fontSize:14,color:'#ea3f4a'},searchAll:{margin:16,paddingVertical:15,paddingHorizontal:14,borderRadius:12,borderWidth:1,borderColor:'#fbd5d8',backgroundColor:'#fff8f8',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},historyError:{padding:16,flexDirection:'row',gap:12,alignItems:'center'},attribution:{alignSelf:'center',paddingVertical:4,paddingHorizontal:8},attributionText:{fontFamily:Studently.type.body,fontSize:11,color:'#98a2b3'},sr:{position:'absolute',height:1,width:1,overflow:'hidden',opacity:0},
});
