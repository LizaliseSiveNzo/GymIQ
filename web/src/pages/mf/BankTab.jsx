/*
 * Copyright © 2026 Lizalise Nzo. All rights reserved.
 * GymIQ — proprietary and confidential. See LICENSE.
 */

import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {foodScene} from '../../lib/scenes.js';
import {localDay} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import TabShell from '../../shell/TabShell.jsx';
import NutritionHub from '../../components/NutritionHub.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import useMembership from '../../hooks/useMembership.js';
import PremiumPaywall from '../../components/ui/PremiumPaywall.jsx';
import {PREMIUM_BANK_SECTIONS} from '../../lib/premium.js';
import BankMenu from '../../components/ui/BankMenu.jsx';
import {resolveBankSection,rememberBankSection} from '../../lib/bankSection.js';

// Food planning and actual intake share one dated calorie guide.
export default function BankTab() {
  const { session, profile } = useAuth();
  const access=useMembership(profile?.id);
  const [search,setSearch]=useSearchParams();
  const section=resolveBankSection(search);
  const [sceneDay,setSceneDay]=useState(()=>localDay());
  const [dateSlot,setDateSlot]=useState(null);
  useEffect(()=>{window.scrollTo({top:0});rememberBankSection(section==='plan'?'home':section);},[section]);
  const navigateSection=next=>{if(next!==section)setSearch({section:next});};
  const insightRecipeId=search.get('insight');
  const clearInsight=()=>{const next=new URLSearchParams(search);next.delete('insight');setSearch(next,{replace:true});};
  if (session?.demo || !profile) {
    return <TabShell active="bank" title="Calorie Bank"><div className="mf-card">Loading…</div></TabShell>;
  }
  return (
    <TabShell active="bank" title="Calorie Bank" scene={foodScene(section,sceneDay)} dateSlot={section==='home'?setDateSlot:null} headerAction={<BankMenu section={section}/>}>
      {section!=='home'&&<button className="btn btn-ghost bank-section-back" onClick={()=>navigateSection('home')}>← Calorie overview</button>}
      {PREMIUM_BANK_SECTIONS.includes(section)&&!access.premium?(access.checking?<p role="status">Checking premium access…</p>:<PremiumPaywall feature="meal planning and food insights"/>):<NutritionHub onSceneDay={setSceneDay} dateSlot={dateSlot} key={profile.id} userId={profile.id} section={section} onSectionChange={navigateSection} insightRecipeId={insightRecipeId} onInsightConsumed={clearInsight}/>}
    </TabShell>
  );
}
