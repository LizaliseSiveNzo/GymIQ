import {loadMembership} from '../../lib/membership.js';
import {hasPremium} from '../../lib/premium.js';
/*
 * Copyright © 2026 Lizalise Nzo. All rights reserved.
 * GymIQ — proprietary and confidential. See LICENSE.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import '../../components/ui/workoutOption.css';
import {isHealthAccount} from '../../lib/healthAccount.js';
import {readView,saveView,removeView} from '../../lib/deviceCache.js';
import {choiceKey,runningKey,sessionChoice,hiddenForSession} from '../../lib/workoutOption.js';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {exerciseScene, workoutScene} from '../../lib/scenes.js';
import TabShell from '../../shell/TabShell.jsx';
import ExercisePicker from '../../components/ui/ExercisePicker.jsx';
import ProgressionCoach from '../../components/ui/ProgressionCoach.jsx';
import ExerciseIllustration from '../../components/ui/ExerciseIllustration.jsx';
import {SessionExerciseInsight} from '../../components/ui/ExerciseInsight.jsx';
import SessionRecords from '../../components/ui/SessionRecords.jsx';
import {reportClientIssue} from '../../lib/clientIssues.js';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {useLogSync} from '../../context/LogSyncContext.jsx';
import {subscribeSynced,queueStore} from '../../lib/logQueue.js';
import { detectPRs, plateBreakdown } from '../../lib/engines/prs.js';
import TimerNotice from '../../components/ui/TimerNotice.jsx';
import { hasPhoneTimers } from '../../lib/androidTimers.js';
import useSessionTimer from '../../hooks/useSessionTimer.js';
import CanopyLight from '../../shell/CanopyLight.jsx';
import {SessionBanner,ExerciseStrip,SessionIcon} from '../../components/ui/SessionCanopy.jsx';
import SessionTiming, { SessionDuration } from '../../components/ui/SessionTiming.jsx';
import SessionReadinessDialog from '../../components/ui/SessionReadinessDialog.jsx';
import { createRestBell } from '../../lib/restBell.js';
import { loadExerciseProgress,loadRecentExerciseProgress } from '../../lib/loadExerciseProgress.js';
import {startSessionBackground,sessionRestSeconds,optionalWithTimeout} from '../../lib/sessionLoading.js';
import { previousFor } from '../../lib/exerciseProgress.js';
import SessionDiscardDialog from '../../components/ui/SessionDiscardDialog.jsx';
import SetEditDialog from '../../components/ui/SetEditDialog.jsx';
import ExerciseTargetDialog from '../../components/ui/ExerciseTargetDialog.jsx';
import { exerciseDefault, loadExerciseTargets, targetKey } from '../../lib/exerciseTargets.js';

import {loadWorkoutWeek,weekStart,dayKey,exerciseIdentity} from '../../lib/workoutWeek.js';
import {loadResumedWorkout,rememberWorkout,forgetWorkout} from '../../lib/workoutRecovery.js';
import {
  acceptSetTap, canRemoveLastSetRow, mergeSessionSets, numberedSets, numberForWorkingRow,
  parseSetDraft, runSessionWrite, saveSetOnce, sessionExerciseKey as keyFor,
  sessionSetRowCount, sessionSetTarget, upsertSessionSet, workingRows,
} from '../../lib/sessionSets.js';
import {currentWorkoutForCoach,validateCoachSessionSwap,buildCoachSessionPlan} from '../../lib/liveWorkoutCoach.js';

const DEFAULT_SCHEME = { sets: 3, repMin: 8, repMax: 12, rir: 2, restSeconds: 90 };

/**
 * Live workout logger.
 * /workout/session/:dayId  → prescribed day from the active program
 * /workout/session/free    → ad-hoc empty workout
 */
export default function SessionPlayer() {
  const params = useParams();
  const [search]=useSearchParams();
  const resumeId=search.get('resume');
  const ticket=useLocation().state?.workoutChoice;
  const dayId = params.dayId && params.dayId !== 'free' ? params.dayId : null;
  const isFree = !dayId;
  const { profile } = useAuth();
  const sync=useLogSync();
  const navigate = useNavigate();

  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [errText, setErrText] = useState('');
  const [logId, setLogId] = useState(null);
  const [plan, setPlan] = useState([]);       // [{key,name,exerciseId,peId,laterality,equipmentIds,scheme}]
  const [serverDone, setDone] = useState({});        // key → [inserted set rows]
  const queuedSets = useMemo(() => sync.pending.filter(
    entry => entry.kind === 'set' && entry.payload.log_id === logId
  ), [sync.pending, logId]);
  const done = useMemo(() => mergeSessionSets(serverDone, queuedSets), [serverDone, queuedSets]);
  useEffect(()=>subscribeSynced(entry=>{
    if(entry.userId!==profile?.id||entry.kind!=='set'||entry.payload.log_id!==logId)return;
    const row=entry.result?.record;
    if(!row){setDone(old=>Object.fromEntries(Object.entries(old).map(([key,rows])=>[key,rows.filter(s=>s.id!==entry.id)])));return;}
    const key=keyFor(row.programme_exercise_id,row.exercise_name);
    setDone(old=>({...old,[key]:upsertSessionSet(old[key],row)}));
  }),[profile?.id,logId]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showFinish, setShowFinish] = useState(false);
  const [finishing, setFinishing] = useState(false);
  // Presentation metadata stays outside the saved session plan and its concurrency checks.
  const [musclesById,setMusclesById]=useState({});
  function rememberMuscle(ex) {
    if(ex?.id && ex.primary_muscle_id) setMusclesById(previous=>({...previous,[ex.id]:ex.primary_muscle_id}));
  }
  const [sessionTitle,setSessionTitle]=useState(isFree?'Freestyle workout':'Your workout');
  const [activeIdx, setActiveIdx] = useState(0);
  const [extraRows, setExtraRows] = useState({}); // key → extra set rows beyond target
  const [barDenoms, setBarDenoms] = useState([1.25, 2.5, 5, 10, 20, 25]);
  const priorPrRef = useRef({});
  const logIdRef = useRef(null);
  const pendingSets = useRef(new Set());
  const liveWorkoutRef = useRef(null);
  const coachEditBusyRef = useRef(false);
  const savedPlanRef = useRef(null);
  const rowMutationIds=useRef({}),lastSetTap=useRef({});
  const [rowBusy,setRowBusy]=useState({}),[rowErrors,setRowErrors]=useState({});
  const [progress,setProgress] = useState([]);
  const [targets,setTargets]=useState([]);
  const [coachFeedback,setCoachFeedback]=useState([]),[coachPreferences,setCoachPreferences]=useState([]),[coachUnavailable,setCoachUnavailable]=useState(true);
  const [readinessChecked,setReadinessChecked]=useState(false);
  const [readiness,setReadiness]=useState('ready'),[readinessBusy,setReadinessBusy]=useState(false);
  const [knownBarIncrement,setKnownBarIncrement]=useState(null),[availableEquipment,setAvailableEquipment]=useState(null);
  const [swapItem,setSwapItem]=useState(null),[swapBusy,setSwapBusy]=useState(false);
  const [targetsUnavailable,setTargetsUnavailable]=useState(false);
  const [weeklyUnavailable,setWeeklyUnavailable]=useState(false);
  const [editingSet,setEditingSet]=useState(null);
  const [targetExercise,setTargetExercise]=useState(null);
  const [historyStatus,setHistoryStatus] = useState('loading'),[recentStatus,setRecentStatus]=useState({key:null,status:'loading'});
  const fullHistoryReady=useRef(false),targetRevision=useRef(0);
  const [removedKeys,setExcludedKeys] = useState([]);
  const [omitted,setOmitted]=useState([]);
  const hidden=useMemo(()=>hiddenForSession(plan,omitted,done),[plan,omitted,done]);
  const excludedKeys=useMemo(()=>[...removedKeys,...hidden],[removedKeys,hidden]);
  function restoreFull(){
    removeView(profile.id,runningKey);
    setOmitted([]);
    setActiveIdx(Math.max(0,plan.filter(row=>!removedKeys.includes(row.key)).findIndex(row=>row.key===activeItem?.key)));
  }
  const [discard,setDiscard] = useState(null);
  const [discardBusy,setDiscardBusy] = useState(false);
  const [discardError,setDiscardError] = useState('');
  const includedPlan = plan.filter(item=>!excludedKeys.includes(item.key));
  const activeItem=includedPlan[Math.min(activeIdx,Math.max(0,includedPlan.length-1))]||null;
  const activeProgressReady=historyStatus==='ready'||(activeItem&&recentStatus.key===targetKey(activeItem)&&recentStatus.status==='ready');
  const progressUnavailable=historyStatus==='error'&&!activeProgressReady;

  const bellRef = useRef(null);
  if (!bellRef.current) bellRef.current = createRestBell();
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('gymiq_rest_bell') !== 'off'; } catch { return true; }
  });
  const [restComplete, setRestComplete] = useState(false);
  const [soundUnavailable, setSoundUnavailable] = useState(false);
  const [timingSyncError, setTimingSyncError] = useState(false);
  const timer = useSessionTimer({
    soundOn,
    getRecovery: () => ({ drafts: drafts.current, activeIdx, extraRows, readinessChecked, rowMutationIds:rowMutationIds.current }),
    onRestEnd: () => {
      setRestComplete(true);
      if (hasPhoneTimers()) return;
      void bellRef.current.play().then((played) => { if (soundOn && !played) setSoundUnavailable(true); });
    },
    onCheckpoint: async (seconds) => {
      if (!logIdRef.current) return;
      try {
        const { error } = await supabase.rpc('checkpoint_workout_duration', { p_log: logIdRef.current, p_duration: seconds });
        setTimingSyncError(!!error);
      } catch { setTimingSyncError(true); }
    },
  });
  useEffect(() => {
    bellRef.current.setEnabled(soundOn);
    try { localStorage.setItem('gymiq_rest_bell', soundOn ? 'on' : 'off'); } catch { /* optional preference */ }
  }, [soundOn]);
  useEffect(() => { if (timer.paused) bellRef.current.stop(); }, [timer.paused]);
  useEffect(() => () => bellRef.current.dispose(), []);
  useEffect(() => {
    if (status === 'ready') timer.saveRecovery();
  }, [status, logId, activeIdx, extraRows, readinessChecked, timer.saveRecovery]);
  const [restSpan,setRestSpan]=useState(0);
  const beginRest = (seconds) => { setRestSpan(seconds); setRestComplete(false); timer.changeRest(seconds); };
  const pauseSession = () => { timer.pause(); bellRef.current.stop(); };
  const resumeSession = () => { if (!hasPhoneTimers()) void bellRef.current.unlock(); timer.resume(); };
  const testBell = async () => { setSoundUnavailable(!await bellRef.current.play()); };

  /* ------------------------------ load ------------------------------ */
  useEffect(() => {
    if (!profile?.id || profile.demo) { setStatus('error'); setErrText('Sign in to track workouts.'); return; }
    timer.pause();
    setStatus('loading');
    fullHistoryReady.current=false;setHistoryStatus('loading');setProgress([]);priorPrRef.current={};
    setTargets([]);setTargetsUnavailable(false);setWeeklyUnavailable(false);setCoachUnavailable(true);setCoachFeedback([]);setCoachPreferences([]);setRecentStatus({key:null,status:'loading'});setAvailableEquipment(null);setKnownBarIncrement(null);setBarDenoms([1.25,2.5,5,10,20,25]);
    let cancelled = false;
    (async () => {
      try {
        let log=await loadResumedWorkout(supabase,{userId:profile.id,dayId,resumeId});
        let weekly=null,workoutName=isFree?'Freestyle workout':'Your workout';
        // Recover an unfinished log for this day, including an earlier paused workout.
        if(!log){
          const opened = await supabase.rpc('open_workout', { p_day: dayId });
          if (opened.error) throw opened.error;
          log = Array.isArray(opened.data) ? opened.data[0] : opened.data;
        }
        if (!log?.id) throw new Error('Could not open your workout. Please try again.');
        if (cancelled) return;
        if(!isFree&&!Array.isArray(log.session_plan)){
          try{
            const optional=await optionalWithTimeout(async()=>{
              const dayLookup=await supabase.from('programme_days').select('programme_id,name').eq('id',dayId).single();
              if(dayLookup.error)throw dayLookup.error;
              const premium=hasPremium(await loadMembership(profile.id));
              const logWeek=weekStart(dayKey(new Date(log.created_at)));
              const week=premium?await loadWorkoutWeek({programmeId:dayLookup.data.programme_id,week:logWeek}):null;
              return {name:dayLookup.data.name,programmeId:dayLookup.data.programme_id,week};
            });
            workoutName=optional.name||workoutName;weekly=optional.week;
          }catch{if(!cancelled)setWeeklyUnavailable(true);}
        }
        if(cancelled)return;
        savedPlanRef.current=log.session_plan??null;
        setSessionTitle(workoutName);
        rememberWorkout(profile.id,log,workoutName);
        logIdRef.current = log.id;
        setLogId(log.id);setReadiness(log.coach_readiness||'ready');
        setExcludedKeys(log.excluded_exercises || []);
        // Plan
        let items = [];
        if (!isFree&&!Array.isArray(log.session_plan)) {
          const pes = await supabase.from('programme_exercises')
            .select('id,exercise_id,name,target_sets,target_reps,target_rir,rest_seconds,exercises(laterality,equipment_ids,primary_muscle_id)')
            .eq('day_id', dayId).is('retired_on',null).order('sort_order');
          if (pes.error) throw pes.error;
          if(cancelled)return;
          setMusclesById(Object.fromEntries([...(pes.data||[]),...(weekly?.extras||[])]
            .filter(pe=>pe.exercise_id && pe.exercises?.primary_muscle_id)
            .map(pe=>[pe.exercise_id,pe.exercises.primary_muscle_id])));
          items = [...(pes.data||[]),...(weekly?.extras||[]).filter(e=>e.day_id===dayId&&!weekly.sessions.some(session=>session.id!==log.id&&(session.sets||[]).some(set=>exerciseIdentity(set)===exerciseIdentity(e))))].map((pe) => {
            const [repMin, repMax] = String(pe.target_reps || '8-12').split('-').map((v) => parseInt(v, 10));
            return {
              key: pe.optional?keyFor(null,pe.name):`pe_${pe.id}`, peId: pe.optional?null:pe.id, exerciseId: pe.exercise_id || null,optional:pe.optional,sourceWeek:pe.source_week,
              name: pe.name, laterality: pe.exercises?.laterality || 'bilateral',
              equipmentIds: pe.exercises?.equipment_ids || [],
              scheme: {
                sets: pe.target_sets || 3,
                repMin: repMin || 8, repMax: repMax || 12,
                rir: pe.target_rir ?? 2, restSeconds: pe.rest_seconds ?? 90,
              },
            };
          });
        }

        if(!isFree&&Array.isArray(log.session_plan))items=log.session_plan;

        // Resume: sets already logged in THIS log
        const existing = await supabase.from('logged_sets')
          .select('*').eq('log_id', log.id).order('created_at');
        if (existing.error) throw existing.error;
        if (isFree) {
          let saved = [];
          try { saved = JSON.parse(localStorage.getItem(`gymiq_session_${profile.id}_${log.id}`) || '[]'); } catch { /* use logged sets */ }
          items = Array.isArray(log.session_plan)?log.session_plan:Array.isArray(saved)?saved:[];
          for (const s of existing.data || []) {
            const key = keyFor(null, s.exercise_name);
            if (!items.some(item => item.key === key)) items.push({ key, name: s.exercise_name,
              exerciseId: s.exercise_id, peId: null, laterality: s.reps_left != null ? 'unilateral' : 'bilateral', scheme: { ...DEFAULT_SCHEME } });
          }
        }
        const doneMap = {};
        for (const s of existing.data || []) {
          const k = keyFor(s.programme_exercise_id, s.exercise_name);
          (doneMap[k] ||= []).push(s);
        }
        setDone(doneMap);

        if (cancelled) return;
        // Keep the full plan in memory for swaps and restoration. Only the local
        // exercise strip for this log can be shortened by an explicit confirmation.
        let selection=null;
        if(dayId){
          const running=readView(profile.id,runningKey)?.data;
          if((running?.log===log.id||ticket)&&isHealthAccount(profile.id)){
            if(cancelled)return;
            selection=sessionChoice({pending:readView(profile.id,choiceKey)?.data,running,ticket,day:dayId,
              date:dayKey(),log,items,resume:resumeId!==null,hasSets:!!existing.data?.length});
            if(selection){
              saveView(profile.id,runningKey,selection);
              if(readView(profile.id,runningKey)?.data?.log===log.id)removeView(profile.id,choiceKey);
              else selection=null;
            }
          }
        }
        if(cancelled)return;
        setOmitted(selection?.omit||[]);
        if(ticket&&!selection)setErrText('The shorter selection could not be verified. Your full session is shown.');
        const recovery = timer.initialize({
          key: `gymiq_timing_${profile.id}_${log.id}`,
          serverSeconds: Number(log.duration_sec) || 0,
          startFresh: resumeId===null && log.duration_sec == null && !existing.data?.length && Date.now() - new Date(log.created_at).getTime() < 60000,
        });
        rowMutationIds.current=recovery?.rowMutationIds&&typeof recovery.rowMutationIds==='object'?recovery.rowMutationIds:{};
        drafts.current = recovery?.drafts && typeof recovery.drafts === 'object' ? recovery.drafts : {};
        setActiveIdx(Number.isInteger(recovery?.activeIdx) ? Math.max(0, recovery.activeIdx) : 0);
        setReadinessChecked(!!recovery?.readinessChecked || !!existing.data?.length || Date.now()-new Date(log.created_at).getTime()>60000);
        setExtraRows(recovery?.extraRows && typeof recovery.extraRows === 'object' ? recovery.extraRows : {});
        setPlan(items);
        setStatus('ready');
        const revision=targetRevision.current;
        startSessionBackground([
          {load:()=>loadExerciseProgress(()=>cancelled),success:value=>{fullHistoryReady.current=true;priorPrRef.current=Object.fromEntries(value.map(p=>[p.name,{e1rm:p.estimatedMax,volume:p.topVolume}]));setProgress(value);setHistoryStatus('ready');},failure:()=>setHistoryStatus('error')},
          {load:()=>loadExerciseTargets(),success:value=>{if(targetRevision.current===revision)setTargets(value);},failure:()=>setTargetsUnavailable(true)},
          {load:async()=>{const [feedback,preferences]=await Promise.all([supabase.from('exercise_coach_feedback').select('*').eq('user_id',profile.id).order('updated_at',{ascending:false}).limit(1000),supabase.from('exercise_coach_preferences').select('*').eq('user_id',profile.id)]);if(feedback.error||preferences.error)throw Error('Coach settings unavailable');return {feedback:feedback.data||[],preferences:preferences.data||[]};},success:value=>{setCoachFeedback(value.feedback);setCoachPreferences(value.preferences);setCoachUnavailable(false);},failure:()=>setCoachUnavailable(true)},
          {load:async()=>{const gp=await supabase.from('gym_profiles').select('id').eq('user_id',profile.id).eq('is_default',true).limit(1);if(gp.error)throw gp.error;if(!gp.data?.[0])return null;const [kit,bar]=await Promise.all([supabase.from('gym_profile_equipment').select('equipment_id').eq('profile_id',gp.data[0].id).eq('selected',true),supabase.from('gym_profile_equipment').select('denominations_kg').eq('profile_id',gp.data[0].id).eq('equipment_id','barbell').limit(1)]);return {kit:kit.error?null:(kit.data||[]).map(e=>e.equipment_id),denoms:bar.error?null:bar.data?.[0]?.denominations_kg};},success:value=>{if(value?.kit)setAvailableEquipment(value.kit);const d=value?.denoms;if(Array.isArray(d)&&d.length){setBarDenoms(d.map(Number));const smallest=Math.min(...d.map(Number).filter(n=>n>0));if(Number.isFinite(smallest))setKnownBarIncrement(smallest*2);}},failure:()=>{}},
        ],()=>cancelled);
      } catch (e) {
        if (cancelled) return;
        setStatus('error'); setErrText(e?.message || 'Could not open the session.');
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.id, dayId,resumeId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    if(status!=='ready'||!activeItem||historyStatus==='ready')return;
    let cancelled=false;const key=targetKey(activeItem);
    setRecentStatus({key,status:'loading'});
    loadRecentExerciseProgress(activeItem).then(value=>{
      if(cancelled)return;
      if(!fullHistoryReady.current)setProgress(old=>[...old.filter(p=>p.key!==key),...value]);
      setRecentStatus({key,status:'ready'});
    },()=>{if(!cancelled)setRecentStatus({key,status:'error'});});
    return()=>{cancelled=true;};
  },[status,logId,activeItem?.exerciseId,activeItem?.name,historyStatus]);
  useEffect(() => {
    if (isFree && logId && status === 'ready') {
      try { localStorage.setItem(`gymiq_session_${profile.id}_${logId}`, JSON.stringify(plan)); } catch { /* saved sets remain on server */ }
    }
  }, [plan, isFree, logId, status, profile?.id]);

  /* ----------------------------- state bits ----------------------------- */
  const drafts = useRef({});
  const [, setTick] = useState(0);
  const forceRender = () => setTick((t) => t + 1);
  const unilateral = (item) => String(item.laterality || '').startsWith('unilateral');

  async function removeSet(item, row, idx) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(discardBusy||discard||showFinish||finishing)return;
    const key=`${item.key}_${idx}`;
    const tapKey=`${logIdRef.current}:${key}`;
    if(!acceptSetTap(lastSetTap.current,tapKey))return;
    await saveSetOnce({locks:pendingSets.current,key,save:async()=>{
      if(!sync.online){setRowErrors(e=>({...e,[key]:'Connect to undo a synced set. You can keep logging new sets offline.'}));return;}
      setRowBusy(rows=>({...rows,[key]:true}));setRowErrors(e=>({...e,[key]:''}));
      try{
        const expected=Object.fromEntries(['weight','reps','weight_left','reps_left','rir'].map(field=>[field,row[field]??null]));
        const result=await runSessionWrite(signal=>supabase.rpc('undo_session_set',{p_log:logIdRef.current,p_set:row.id,p_expected:expected}).abortSignal(signal));
        if(result.error)throw result.error;
        drafts.current[`rows_${item.key}`]||={};
        drafts.current[`rows_${item.key}`][idx]={kg:String(row.weight??0),reps:String(row.reps??''),rir:row.rir,source:'manual'};
        delete rowMutationIds.current[key];timer.saveRecovery();
        setDone(prev=>({...prev,[item.key]:(prev[item.key]||[]).filter(s=>s.id!==row.id)}));
      }catch(error){setRowErrors(e=>({...e,[key]:error.message||'Could not undo this set. It is still saved; reconnect and retry.'}));}
      finally{setRowBusy(rows=>({...rows,[key]:false}));}
    }});
  }

  // Per-set-row drafts for the clean table (namespaced under rows_<key>).
  function rowDraft(item, idx) {
    const k = `rows_${item.key}`;
    const store = (drafts.current[k] ||= {});
    const initial=exerciseDefault(progress,targets,item,idx);
    if (!store[idx] || (store[idx].source && store[idx].source!=='manual' && store[idx].signature!==initial.signature)) {
      store[idx]={kg:String(initial.weight),reps:String(initial.reps),rir:item.scheme.rir,source:initial.source,signature:initial.signature};
    }
    return store[idx];
  }
  function setRowDraft(item, idx, patch) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    setRowErrors(errors=>({...errors,[`${item.key}_${idx}`]:''}));
    const k = `rows_${item.key}`;
    const store = (drafts.current[k] ||= {});
    store[idx] = { ...rowDraft(item, idx), ...patch, source:'manual' };
    timer.saveRecovery();
    forceRender();
  }
  // Commit a set when its tick-box is checked.
  async function logSet(item, idx) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(discardBusy||discard||showFinish||finishing||numberedSets(done[item.key]).has(idx+1))return;
    const key=`${item.key}_${idx}`;
    const tapKey=`${logIdRef.current}:${key}`;
    if(!acceptSetTap(lastSetTap.current,tapKey))return;
    await saveSetOnce({locks:pendingSets.current,key,save:async()=>{
      let values,setNumber;
      try{values=parseSetDraft(rowDraft(item,idx));setNumber=numberForWorkingRow(idx+1,done[item.key]);}catch(error){delete lastSetTap.current[tapKey];setRowErrors(e=>({...e,[key]:error.message}));return;}
      setRowBusy(rows=>({...rows,[key]:true}));setRowErrors(e=>({...e,[key]:''}));setErrText('');
      const id=rowMutationIds.current[key]||crypto.randomUUID();rowMutationIds.current[key]=id;timer.saveRecovery();
      const uni=unilateral(item);
      const row={client_id:profile.id,log_id:logIdRef.current,exercise_name:item.name,exercise_id:item.exerciseId,programme_exercise_id:item.peId||null,
        set_number:setNumber,set_type:'normal',rir:values.rir,weight:values.weight,reps:values.reps,
        ...(uni?{weight_left:values.weight,reps_left:values.reps}:{}),target_rep_min:item.scheme.repMin,target_rep_max:item.scheme.repMax,target_rir:item.scheme.rir,completed:true};
      try{
        await sync.enqueue('set',row,id);
        if(!timer.isPaused() && !hasPhoneTimers()) void bellRef.current.unlock();
        beginRest(sessionRestSeconds(item.scheme,DEFAULT_SCHEME.restSeconds));
      }catch(error){delete lastSetTap.current[tapKey];setRowErrors(e=>({...e,[key]:error.message||'Could not save on this device. Your inputs are kept; try again.'}));}
      finally{setRowBusy(rows=>({...rows,[key]:false}));}
    }});
  }

  async function addFreeExercise(ex) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(swapBusy)return;setSwapBusy(true);setErrText('');
    const updated=[...plan,{key:keyFor(null,ex.name),peId:null,exerciseId:ex.id,name:ex.name,laterality:ex.laterality,equipmentIds:ex.equipment_ids||[],scheme:{...DEFAULT_SCHEME}}];
    try{const {data,error}=await supabase.rpc('save_coach_session_plan',{p_log:logIdRef.current,p_expected:savedPlanRef.current,p_plan:updated});if(error)throw error;savedPlanRef.current=data;rememberMuscle(ex);setPlan(data);setPickerOpen(false);}
    catch(e){setErrText(e.message||'Could not save the exercise.');}finally{setSwapBusy(false);}
  }

  async function updateReadiness(value){
    if(readinessBusy)return;setReadinessBusy(true);setErrText('');
    try{const {error}=await supabase.rpc('set_workout_readiness',{p_log:logIdRef.current,p_readiness:value});if(error)throw error;setReadiness(value);setReadinessChecked(true);}
    catch{setErrText('Could not save your readiness check-in. Please retry.');}finally{setReadinessBusy(false);}
  }
  function applyCoach(item,suggestion){
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if((done[item.key]||[]).length||pendingSets.current.size||discardBusy)return;
    const k=`rows_${item.key}`;drafts.current[k]||={};
    for(let i=0;i<(item.scheme.sets||3);i++)drafts.current[k][i]={...rowDraft(item,i),kg:String(suggestion.weight),reps:String(suggestion.rowReps?.[i]??suggestion.reps),source:'manual',coachSignature:suggestion.signature};
    timer.saveRecovery();forceRender();
  }
  async function saveSessionReplacement(item,ex){
    if(coachEditBusyRef.current)throw Error('Wait for the coach to finish updating your workout.');
    if(!item||swapBusy||pendingSets.current.size||discardBusy||discard||showFinish||finishing)throw Error('Wait for your workout to finish saving, then try again.');
    if((done[item.key]||[]).length)throw Error('Remove the logged sets before swapping this exercise.');
    if(!sync.online)throw Error('Connect to change an exercise in this session.');
    if(plan.some(p=>p.key!==item.key&&p.exerciseId===ex.id))throw Error('That exercise is already in this workout.');
    setSwapBusy(true);setErrText('');
    const replacement={...item,key:item.peId?item.key:keyFor(null,ex.name),exerciseId:ex.id,name:ex.name,laterality:ex.laterality,equipmentIds:ex.equipment_ids||[],replacesKey:item.key,originalName:item.originalName||item.name};
    try{
      const updated=plan.map(row=>row.key===item.key?replacement:row);
      const {data,error}=await supabase.rpc('save_coach_session_plan',{p_log:logIdRef.current,p_expected:savedPlanRef.current,p_plan:updated});
      if(error)throw error;
      savedPlanRef.current=data;
      delete drafts.current[`rows_${item.key}`];delete drafts.current[`rows_${replacement.key}`];
      setExtraRows(rows=>{const next={...rows};delete next[item.key];return next;});
      rememberMuscle(ex);setPlan(data);setSwapItem(null);timer.saveRecovery();forceRender();
      return {status:'updated',previous:item.name,exercise:ex.name,scope:'current workout only'};
    }finally{setSwapBusy(false);}
  }
  async function replaceExercise(ex){
    try{await saveSessionReplacement(swapItem,ex);}catch(e){setErrText(e.message||'Could not save this exercise replacement.');}
  }
  function correctSessionSet(row) {
    setDone(done=>Object.fromEntries(Object.entries(done).map(([key,sets])=>[key,sets.map(s=>s.id===row.id?row:s)])));
  }
  function savedTarget(target,key) {
    targetRevision.current++;
    setTargets(items=>[...items.filter(t=>t.exercise_key!==key),...(target?[target]:[])]);
    const item=plan.find(item=>targetKey(item)===key);
    if(item) {
      const store=drafts.current[`rows_${item.key}`];
      if(store)Object.keys(store).forEach(index=>{if(!numberedSets(done[item.key]).has(Number(index)+1))delete store[index];});
    }
    timer.saveRecovery();forceRender();
  }
  function editSessionSet(row) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(row._queued){setErrText('Sync this set before editing it.');return;}
    if(pendingSets.current.size){setErrText('Wait for your set to finish saving first.');return;}
    setEditingSet(row);
  }

  function requestDiscard(action) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(queuedSets.length){setErrText('Sync or review the queued sets before removing an exercise or cancelling this workout.');return;}
    if (pendingSets.current.size) { setErrText('Wait for your set to finish saving, then try again.'); return; }
    setDiscardError(''); setDiscard(action);
  }
  async function confirmDiscard() {
    if (!discard || discardBusy || pendingSets.current.size) return;
    setDiscardBusy(true); setDiscardError('');
    try {
      const {error} = discard.type==='workout'
        ? await supabase.rpc('cancel_workout',{p_log:logIdRef.current,p_restore:false})
        : await supabase.rpc('set_workout_exercise_excluded',{p_log:logIdRef.current,p_key:discard.key,p_excluded:true});
      if(error)throw error;
      if(discard.type==='workout') {
        timer.changeRest(0); setRestComplete(false); bellRef.current.stop();
        timer.complete();forgetWorkout(profile.id,logIdRef.current);
      if(readView(profile.id,runningKey)?.data?.log===logIdRef.current)removeView(profile.id,runningKey);
        try {localStorage.removeItem(`gymiq_session_${profile.id}_${logIdRef.current}`);}catch{/* retained on server */}
        navigate('/workout',{replace:true});
      } else { setExcludedKeys(keys=>[...new Set([...keys,discard.key])]); setActiveIdx(0); setDiscard(null); }
    } catch(error) {setDiscardError(error.message || 'Could not cancel. Your session is still saved.');}
    finally {setDiscardBusy(false);}
  }
  async function restoreExercise(item) {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    if(discardBusy)return;
    setDiscardBusy(true);
    try {
      const {error}=await supabase.rpc('set_workout_exercise_excluded',{p_log:logIdRef.current,p_key:item.key,p_excluded:false});
      if(error)throw error;
      setExcludedKeys(keys=>keys.filter(key=>key!==item.key));
    } catch(error){setErrText(error.message || 'Could not restore exercise.');}
    finally{setDiscardBusy(false);}
  }

  /* ------------------------------ finish ------------------------------ */
  const sessionSets = useMemo(() =>
    Object.entries(done).filter(([key])=>!excludedKeys.includes(key)).flatMap(([,sets])=>sets).map((s) => ({
      exerciseName: s.exercise_name, weight: Number(s.weight) || 0, reps: Number(s.reps) || 0,
      weightLeft: Number(s.weight_left) || 0, repsLeft: Number(s.reps_left) || 0,
      setType: s.set_type,
    })), [done,excludedKeys]);

  const summary = useMemo(() => {
    const hard = sessionSets.filter((s) => s.setType !== 'warmup');
    const volume = hard.reduce((a, s) => a + (s.weight * s.reps) + (s.weightLeft * s.repsLeft), 0);
    const prs = historyStatus === 'ready' ? detectPRs(hard, priorPrRef.current).prs : [];
    return { sets: hard.length, volume: Math.round(volume), prs };
  }, [sessionSets, historyStatus]);

  async function finishWorkout() {
    if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}
    let pending;try{pending=await queueStore.list(profile.id);}catch{setErrText('Could not check device saves. Keep this workout open and retry.');return;}
    if(pending.some(e=>e.kind==='set'&&e.payload.log_id===logIdRef.current)){setErrText('Your sets are saved on this device. Connect and sync them before finishing the workout.');setShowFinish(false);return;}
    if (pendingSets.current.size) { setErrText('Wait for your set to finish saving, then try again.'); return; }
    setFinishing(true);
    try {
      const day = new Date();
      const today = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
      const { error } = await supabase.rpc('finish_workout', { p_log: logIdRef.current,
        p_duration: timer.getSeconds(), p_day: today, p_prs: summary.prs });
      if (error) throw error;
      timer.complete();forgetWorkout(profile.id,logIdRef.current);
      if(readView(profile.id,runningKey)?.data?.log===logIdRef.current)removeView(profile.id,runningKey);
      try { localStorage.removeItem(`gymiq_session_${profile.id}_${logIdRef.current}`); } catch { /* ignore */ }
      navigate(`/workout/history/${logIdRef.current}?recap=1`, { replace: true });
    } catch (e) {
      reportClientIssue(profile.id,'workout_save_failed');
      setErrText(e.message || 'Could not finish saving. Your sets are retained; please try again.');
      setShowFinish(false);
    } finally {
      setFinishing(false);
    }
  }

  /* ------------------------------- render ------------------------------- */
  if (status === 'loading') return <TabShell active="workout" title="Session"><div className="mf-card"><div className="subtle">Preparing your session…</div></div></TabShell>;
  if (status === 'error') return <TabShell active="workout" title="Session"><div className="mf-card"><h4>⚠️ {errText}</h4><Link className="btn btn-secondary" to="/workout">Return to Training</Link></div></TabShell>;

  const workingDone = (item) => numberedSets(done[item.key]).size;
  const targetMet = (item) => workingDone(item) >= sessionSetTarget(item.scheme.sets,extraRows[item.key],done[item.key]);
  const allMet = includedPlan.length > 0 && includedPlan.every(targetMet);
  const active = activeItem;
  liveWorkoutRef.current={active,plan,done,progress,availableEquipment,logId,excludedKeys};
  const coachContext={kind:'workout',
    getCurrentWorkout:()=>currentWorkoutForCoach(liveWorkoutRef.current),
    prepareSessionWorkout:async(args,isActive=()=>true)=>{
      const snapshot=liveWorkoutRef.current;
      let exercise=null;
      if(args?.action==='add'||args?.action==='replace'){
        const result=await supabase.from('exercises').select('id,name,laterality,equipment_ids,primary_muscle_id').eq('id',args.exercise_id).maybeSingle();
        if(result.error||!result.data)throw Error('That exercise is not available in your library.');
        exercise=result.data;
      }
      if(!isActive()||liveWorkoutRef.current?.plan!==snapshot?.plan)throw Error('Your workout changed. Please ask again.');
      const change=buildCoachSessionPlan(snapshot,args,exercise,pendingSets.current.size);
      const scheme=change.next?.scheme;
      const details=[args.action==='replace'?`${change.item.name} → ${change.next.name}`:change.next?.name,scheme?`${scheme.sets} sets · ${scheme.repMin}–${scheme.repMax} reps · ${scheme.restSeconds}s rest`:null,'This workout only'].filter(Boolean).join(' · ');
      return {details,apply:async()=>{
        const latest=liveWorkoutRef.current;
        if(!isActive()||latest?.logId!==snapshot.logId||latest.plan!==snapshot.plan||latest.active?.key!==snapshot.active?.key)throw Error('Your workout changed. Ask the coach for a new review.');
        return coachContext.editSessionWorkout(args,isActive);
      }};
    },
    replaceCurrentExercise:async (exerciseId,isActive=()=>true)=>{
      const snapshot=liveWorkoutRef.current,item=snapshot?.active;
      if(!item||typeof exerciseId!=='string')throw Error('Choose a replacement for the current exercise.');
      const {data:ex,error}=await supabase.from('exercises').select('id,name,laterality,equipment_ids,primary_muscle_id').eq('id',exerciseId).maybeSingle();
      if(error||!ex)throw Error('That exercise is not available in your library.');
      const latest=liveWorkoutRef.current;
      validateCoachSessionSwap(snapshot,latest,ex,pendingSets.current.size);
      if(!isActive())throw Error('This request was interrupted.');
      return saveSessionReplacement(item,ex);
    },
    editSessionWorkout:async (args,isActive=()=>true)=>{
      if(coachEditBusyRef.current||swapBusy||discardBusy||discard||showFinish||finishing||pendingSets.current.size||queuedSets.length)throw Error('Wait for your workout to finish saving, then try again.');
      if(!sync.online)throw Error('Connect to change the workout.');
      coachEditBusyRef.current=true;setSwapBusy(true);
      try {
        const snapshot=liveWorkoutRef.current;
        let ex=null;
        if(args?.action==='add'||args?.action==='replace'){
          if(typeof args.exercise_id!=='string')throw Error('Choose an exercise from the library.');
          const result=await supabase.from('exercises').select('id,name,laterality,equipment_ids,primary_muscle_id').eq('id',args.exercise_id).maybeSingle();
          if(result.error||!result.data)throw Error('That exercise is not available in your library.');
          ex=result.data;
        }
        const latest=liveWorkoutRef.current;
        if(!isActive())throw Error('This request was interrupted.');
        if(!latest||latest.logId!==snapshot?.logId||latest.plan!==snapshot.plan||latest.active?.key!==snapshot.active?.key)throw Error('Your workout changed. Please ask again.');
        const change=buildCoachSessionPlan(latest,args,ex,pendingSets.current.size);
        const {data,error}=await supabase.rpc('save_coach_session_plan',{p_log:latest.logId,p_expected:savedPlanRef.current,p_plan:change.plan});
        if(error)throw error;
        savedPlanRef.current=data;
        if(args.action==='replace'||args.action==='remove'){
          delete drafts.current[`rows_${change.item.key}`];
          if(change.next)delete drafts.current[`rows_${change.next.key}`];
          setExtraRows(rows=>{const next={...rows};delete next[change.item.key];return next;});
        }
        if(args.action==='remove'){
          const visible=data.filter(row=>!excludedKeys.includes(row.key));
          const oldActive=latest.active.key;
          const nextIndex=visible.findIndex(row=>row.key===oldActive);
          setActiveIdx(nextIndex<0?0:nextIndex);
        }
        // Update the snapshot immediately so back-to-back tool calls cannot use an old plan.
        const currentKey=args.action==='replace'&&change.item?.key===latest.active?.key?change.next.key:latest.active?.key;
        liveWorkoutRef.current={...latest,plan:data,active:data.find(row=>row.key===currentKey)||data.find(row=>!excludedKeys.includes(row.key))||null};
        rememberMuscle(ex);setPlan(data);timer.saveRecovery();forceRender();
        return {status:'updated',message:change.description+'. This change applies to the current workout only; logged sets were kept.',scope:'current workout only',exercise:change.next?.name||change.item?.name,targets:change.next?.scheme};
      } finally {coachEditBusyRef.current=false;setSwapBusy(false);}
    }};

  const restTimer=(
      <SessionTiming defaultSeconds={sessionRestSeconds(active?.scheme,DEFAULT_SCHEME.restSeconds)} restSpan={restSpan}
        onStartRest={seconds=>{if (!hasPhoneTimers()) void bellRef.current.unlock();beginRest(seconds);}} timer={timer.clock} soundOn={soundOn} restComplete={restComplete}
        onPause={pauseSession} onResume={resumeSession}
        onAddRest={() => {setRestSpan(s=>(s||Math.ceil(timer.clock.read().restMs/1000))+15);timer.addRest(15);}}
        onSkipRest={() => { setRestComplete(false); timer.changeRest(0); bellRef.current.stop(); }}
        onSoundToggle={() => {
          const enabled = !soundOn;
          bellRef.current.setEnabled(enabled);
          if (enabled && !hasPhoneTimers()) void bellRef.current.unlock();
          setSoundOn(enabled); setSoundUnavailable(false);
        }} onTestBell={testBell} />
  );
  const scene=exerciseScene(active,musclesById[active?.exerciseId])
    || workoutScene({name:sessionTitle},includedPlan);
  const banner=active&&(
    <SessionBanner title={sessionTitle} active={active} index={includedPlan.indexOf(active)} count={includedPlan.length}
      timer={timer} onPause={pauseSession} onResume={resumeSession}>
      <button type="button" onClick={()=>{
        const previous=previousFor(progress,active);
        setTargetExercise({exerciseId:active.exerciseId,name:active.name,weight:previous?.weight,reps:previous?.reps});
      }}>Set target</button>
      <button type="button" disabled={discardBusy||swapBusy||workingRows(done[active.key]).length>0} onClick={()=>setSwapItem(active)}>Swap exercise</button>
      <button type="button" disabled={discardBusy} onClick={()=>requestDiscard({type:'exercise',key:active.key,name:active.name})}>Remove exercise</button>
    </SessionBanner>
  );
  return (
    <TabShell active="workout" title={isFree ? 'Freestyle workout' : 'Your session'} coachContext={coachContext} coachDocked={plan.length > 0} sessionHeader={banner} scene={scene}>
      {errText && <div className="inline-error" role="alert">{errText}</div>}
      {!active&&<div className="session-empty-clock"><SessionDuration timer={timer.clock}/>
        <button type="button" className="btn btn-ghost" onClick={timer.paused?resumeSession:pauseSession}>{timer.paused?'Resume':'Pause'}</button>
        {restTimer}</div>}
      {restComplete&&<p className="session-rest-done" role="status">Rest complete. Ready for your next set.</p>}
      <TimerNotice/>
      {soundUnavailable && <p className="subtle" role="status">Bell audio is unavailable in this browser. The rest-complete message will still appear.</p>}
      {(timingSyncError || timer.storageError) && <p className="subtle" role="status">{timer.storageError ? 'Device recovery storage is unavailable. Keep this session open until it finishes saving online.' : 'Active time is saved on this device. Cloud sync will retry when connected.'}</p>}
      {hidden.length>0&&<div className="wo-session">
        <b>Shorter session · {hidden.length} left out</b>
        <button type="button" disabled={discardBusy||swapBusy||finishing} onClick={restoreFull}>Restore full workout</button>
      </div>}
      {(plan.length>0||isFree)&&<ExerciseStrip items={includedPlan} selected={active} done={done} extraRows={extraRows}
        onSelect={setActiveIdx} pickerOpen={pickerOpen} onAdd={()=>setPickerOpen(v=>!v)}/>}
      {active&&<div className="session-refs">
        <ExerciseIllustration key={active.key} exerciseId={active.exerciseId} name={active.name} variant="button" icon={<SessionIcon name="image"/>}/>
        <SessionExerciseInsight item={active} icon={<SessionIcon name="search"/>}/>
        <SessionRecords key={`records:${active.key}:${targetKey(active)}`} item={active} progress={progress} historyStatus={historyStatus} icon={<SessionIcon name="chart"/>} />
      </div>}
      <SessionReadinessDialog userId={profile?.id} open={!readinessChecked} readiness={readiness} busy={readinessBusy} error={errText} onChoose={updateReadiness} onDismiss={()=>setReadinessChecked(true)} />
      {swapItem&&<section className="mf-card session-swap-panel" aria-label="Exercise replacement"><div className="row between"><h3>Replace {swapItem.name}</h3><button type="button" className="btn btn-ghost" disabled={swapBusy} onClick={()=>setSwapItem(null)}>Cancel replacement</button></div><p className="subtle">Choose any exercise to replace it with. This session only; your base programme and previous records stay intact. Use the equipment filter for the kit available today.</p>{swapBusy?<p role="status">Saving replacement…</p>:<ExercisePicker mode="pick" pickLabel="Use instead" availableEquipment={availableEquipment} addedIds={plan.map(p=>p.exerciseId)} onPick={replaceExercise}/>}</section>}
      {pickerOpen && (
        <div style={{ marginBottom: 14 }}>
          {swapBusy?<p role="status">Saving exercise…</p>:<ExercisePicker mode="pick" onPick={addFreeExercise} addedIds={plan.map((p) => p.exerciseId)} />}
        </div>
      )}

      {!includedPlan.length && (
        <div className="mf-card">
          <h4>{plan.length ? 'All exercises removed' : isFree ? 'Empty workout' : 'Rest day'}</h4>
          <div className="subtle">{isFree ? 'Tap + above to add your first exercise.' : 'This program day has no exercises.'}</div>
        </div>
      )}

      {/* the ACTIVE exercise only — clean set table with tick-boxes */}
      {active && (() => {
        const item = active;
        const committed = workingRows(done[item.key]);
        const byNumber=numberedSets(done[item.key]);
        const uni = unilateral(item);
        const kgLabel = uni ? 'kg/Side' : 'kg';
        const repsLabel = uni ? 'Reps/Side' : 'Reps';
        const rirColor = (r) => (r == null ? 'var(--text-subtle)' : r <= 1 ? 'var(--danger)' : r <= 3 ? 'var(--warning)' : 'var(--success)');
        const previous = previousFor(progress,item);
        const totalRows = sessionSetRowCount(item.scheme.sets,extraRows[item.key],done[item.key]);
        const lastRowBusy=!!rowBusy[`${item.key}_${totalRows-1}`];
        const canRemoveRow=canRemoveLastSetRow(item.scheme.sets,extraRows[item.key],done[item.key],lastRowBusy||discardBusy||!!discard||showFinish||finishing);
        const idxs = [...Array(totalRows).keys()];
        const firstDraft = idxs.find((i) => !byNumber.has(i+1));
        const draftKg = firstDraft != null ? parseFloat(rowDraft(item, firstDraft).kg) || 0 : 0;
        const plates = plateBreakdown(draftKg, 20, barDenoms);
        const showPlates = (item.equipmentIds || []).includes('barbell') && plates.length > 0;
        const nextIdx = includedPlan.findIndex((p, i) => i > activeIdx && !targetMet(p));
        return (
          <>
          <div className="session-log">
            <div className="session-log-title"><h2>Working sets</h2>{restTimer}</div>
            {item.optional&&<span className="badge badge-neutral">Optional make-up · up to 2 sets</span>}
            {item.originalName&&<p className="subtle">Session replacement for {item.originalName}. Loads below belong to {item.name}.</p>}
            {timer.paused&&<p className="session-entry-status" role="status">Timer paused · entering and logging sets still works.</p>}
            {/* table header */}
            <div className="session-columns">
              <span>Set</span><span>{previous ? 'Last session' : 'Target'}</span>
              <span style={{ textAlign: 'center' }}>{kgLabel}</span>
              <span style={{ textAlign: 'center' }}>{repsLabel}</span><span>Done</span>
            </div>

            {idxs.map((idx) => {
              const c = byNumber.get(idx+1);
              const rowKey=`${item.key}_${idx}`,saving=!!rowBusy[rowKey];
              const isDone = !!c;
              const rd = rowDraft(item, idx);
              const canEditSaved=isDone&&!c._queued;
              const kg = isDone ? (c.weight ?? '') : rd.kg;
              const reps = isDone ? (c.reps ?? '') : rd.reps;
              const rir = isDone ? c.rir : rd.rir;
              const priorSet = previousFor(progress,item,idx);
              const reference = priorSet ? `${priorSet.weight} kg × ${priorSet.reps}` : `${item.scheme.repMin}–${item.scheme.repMax} reps`;
              const openSaved=()=>{if(canEditSaved)editSessionSet(c);else if(c?._queued)setRowErrors(e=>({...e,[rowKey]:'Saved on this device. Sync this set to edit or undo it. Other sets remain available.'}));};
              return <div key={idx}>
                <div className={`session-set-row${isDone?' is-done':idx===firstDraft?' is-next':''}`} aria-busy={saving}>
                  <span className="session-number">{idx+1}</span>
                  <span className="subtle" style={{fontSize:12.5,lineHeight:1.3,overflowWrap:'anywhere'}}>
                    {reference}
                    {isDone?<span style={{display:'block',color:rirColor(rir),fontSize:12}}>{rir??'–'} RIR</span>:<button type="button" disabled={saving||discardBusy||showFinish||finishing} aria-label={`Set ${idx+1} reps in reserve`} onClick={()=>setRowDraft(item,idx,{rir:((rd.rir??0)+1)%5})} style={{display:'block',minHeight:32,padding:'4px 0',border:0,background:'transparent',color:rirColor(rir),font:'inherit'}}>{rir??'–'} RIR</button>}
                    {c?._queued&&<small style={{display:'block'}}>Saved on device · sync pending</small>}
                    {canEditSaved&&<button type="button" className="set-inline-edit" disabled={saving||discardBusy} onClick={()=>editSessionSet(c)} aria-label={`Edit ${item.name} set ${idx+1}`}>Edit</button>}
                  </span>
                  <input aria-label={`Set ${idx+1} weight in kg`} type="text" inputMode="decimal" maxLength={8} value={kg} readOnly={isDone} disabled={saving||discardBusy||showFinish||finishing} onClick={isDone?openSaved:undefined} onKeyDown={e=>{if(isDone&&e.key==='Enter'){e.preventDefault();openSaved();}}} onChange={e=>setRowDraft(item,idx,{kg:e.target.value})}/>
                  <input aria-label={`Set ${idx+1} reps`} type="text" inputMode="numeric" maxLength={4} value={reps} readOnly={isDone} disabled={saving||discardBusy||showFinish||finishing} onClick={isDone?openSaved:undefined} onKeyDown={e=>{if(isDone&&e.key==='Enter'){e.preventDefault();openSaved();}}} onChange={e=>setRowDraft(item,idx,{reps:e.target.value})}/>
                  <button type="button" className="session-set-check" disabled={saving||discardBusy||showFinish||finishing||c?._queued} onClick={()=>isDone?removeSet(item,c,idx):logSet(item,idx)} aria-label={saving?`Saving set ${idx+1}`:isDone?`Uncheck set ${idx+1}`:`Complete set ${idx+1}`} aria-pressed={isDone}>{saving?'…':<SessionIcon name="check"/>}</button>
                </div>
                {rowErrors[rowKey]&&<p className="inline-error" role="alert" style={{fontSize:13,margin:'6px 0'}}>{rowErrors[rowKey]}</p>}
              </div>;
            })}

            <div className="session-set-actions">
              <button type="button" className="btn btn-secondary" disabled={discardBusy||showFinish||finishing||totalRows>=1000} onClick={()=>setExtraRows(e=>({...e,[item.key]:Math.max((e[item.key]||0)+1,totalRows-(item.scheme.sets||3)+1)}))} aria-label={`Add set for ${item.name}`}>+</button>
              <button type="button" className="btn btn-ghost" disabled={!canRemoveRow} onClick={()=>{if(coachEditBusyRef.current){setErrText('Wait for the coach to finish updating your workout.');return;}setExtraRows(e=>({...e,[item.key]:totalRows-(item.scheme.sets||3)-1}));}} aria-label={`Remove last set for ${item.name}`}>−</button>
            {activeIdx < includedPlan.length - 1 && (
              <button className="next-exercise" type="button"
                onClick={() => setActiveIdx(nextIdx >= 0 ? nextIdx : activeIdx + 1)}>
                Next exercise <SessionIcon name="arrow"/>
              </button>
            )}

            </div>
            {totalRows>1&&byNumber.has(totalRows)&&<p className="subtle session-set-hint">To remove the last saved set, uncheck it first.</p>}

            {showPlates && (
              <div className="subtle" style={{ fontSize: 11.5, marginTop: 8 }}>Per side: {plates.join(' + ')} kg</div>
            )}

          </div>
            <ProgressionCoach key={`coach:${targetKey(item)}`} item={item} progress={progress} feedback={coachFeedback} preferences={coachPreferences} readiness={readiness} defaultIncrement={(item.equipmentIds||[]).includes('barbell')?knownBarIncrement:null} userId={profile.id} logId={logId} hasLogged={committed.length>0} locked={readinessBusy||swapBusy||discardBusy||committed.some(s=>s._queued)} unavailable={coachUnavailable||!activeProgressReady} onApply={suggestion=>applyCoach(item,suggestion)} onFeedback={row=>setCoachFeedback(rows=>[row,...rows.filter(f=>!(f.log_id===row.log_id&&f.exercise_key===row.exercise_key))])} onPreference={row=>setCoachPreferences(rows=>[row,...rows.filter(p=>p.exercise_key!==row.exercise_key)])}/>
          </>
        );
      })()}

      {plan.some(item=>removedKeys.includes(item.key)) && <div className="mf-card"><h3>Removed from this session</h3><p className="subtle">These exercises and their sets won’t count when you finish.</p>{plan.filter(item=>removedKeys.includes(item.key)).map(item=><div className="prev-row" key={item.key}><span>{item.name}</span><button className="btn btn-ghost" disabled={discardBusy} onClick={()=>restoreExercise(item)}>Restore</button></div>)}</div>}
      {historyStatus!=='ready'&&!activeProgressReady&&!progressUnavailable&&<p className="subtle" role="status">Loading previous sets. You can enter your weights and reps now.</p>}
      {progressUnavailable && <p className="subtle" role="status">Previous exercise records are unavailable. Enter your weights and reps manually for this session.</p>}
      {historyStatus==='error'&&activeProgressReady&&<p className="subtle" role="status">Recent sets are available, but full records could not load. Personal-record badges may be unavailable.</p>}
      {weeklyUnavailable&&<p className="subtle" role="status">Optional make-up exercises could not load. Your planned workout is available.</p>}
      <button className="btn btn-ghost session-cancel-button" disabled={discardBusy || finishing} onClick={()=>requestDiscard({type:'workout'})}>Cancel workout</button>
      {targetsUnavailable&&<p className="subtle" role="status">Saved targets are unavailable. Your previous working sets are shown instead.</p>}
      <SetEditDialog row={editingSet} onClose={()=>setEditingSet(null)} onSaved={correctSessionSet}/>
      <ExerciseTargetDialog exercise={targetExercise} target={targetExercise?targets.find(t=>t.exercise_key===targetKey(targetExercise)):null} onClose={()=>setTargetExercise(null)} onSaved={savedTarget}/>
      <SessionDiscardDialog action={discard} busy={discardBusy} error={discardError} onClose={()=>setDiscard(null)} onConfirm={confirmDiscard}/>
      {/* sticky complete/finish */}
      {plan.length > 0 && (
        <div className="workout-sticky-action">
          <button className="btn btn-primary btn-lg btn-block" disabled={summary.sets === 0 || discardBusy} onClick={() => setShowFinish(true)}>
            <CanopyLight/>{allMet ? 'Complete workout' : 'Finish workout'}
          </button>
        </div>
      )}

      {/* finish sheet */}
      {showFinish && (
        <>
          <div className="sheet-backdrop" onClick={() => setShowFinish(false)} />
          <div className="sheet">
            <div className="sheet-grip" />
            <div className="sheet-head"><strong>Session summary</strong></div>
            <div className="prev-row"><b>{summary.sets}</b><span>hard sets</span></div>
            <div className="prev-row"><b>{summary.volume.toLocaleString()} kg</b><span>total volume</span></div>
            <div className="prev-row"><b><SessionDuration timer={timer.clock} /></b><span>duration</span></div>
            {summary.prs.length > 0 && (
              <div style={{ margin: '10px 0' }}>
                {summary.prs.map((p, i) => (
                  <div key={i} className="prev-row">
                    <b style={{ color: 'var(--energy)' }}>🏆 {p.type.toUpperCase()}</b>
                    <span>{p.exerciseName} · {Math.round(p.value)}</span>
                  </div>
                ))}
              </div>
            )}
            <button className="ob-next" disabled={finishing} onClick={finishWorkout}>
              {finishing ? 'Saving…' : 'Save & finish workout'}
            </button>
          </div>
        </>
      )}
    </TabShell>
  );
}
