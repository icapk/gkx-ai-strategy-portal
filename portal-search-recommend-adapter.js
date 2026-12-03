/* Shared local mock service. Production URLs are defined in backend-contract-final.json. */
(function (global) {
  'use strict';
  const F=global.PORTAL_REMEDIATION_FIXTURES, KEY='gkx-search-recommend-shared-v20261025';
  const defaults=()=>({version:1,userContextVersion:'context-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),profileControl:null,personalDemoSeed:null,userId:null,audience:'research',events:[],follows:[],followsVersion:'1',followMutations:{},keywordWatchMigrationCompleted:false,independentSubscriptionsVersion:0,followUpdateHistory:{},autoFollowSearchKeywords:true,notificationEmail:null,weeklyEmail:{email:null,enabled:false,version:1},comments:[],resourceStates:{},talentContext:{contextType:'PERSON',fields:[],roleDirections:[]}});
  let state=defaults(),persistent=true,catalog=[],listeners=new Set(),exactEngine=null;
  try {state={...state,...JSON.parse(localStorage.getItem(KEY)||'{}')}} catch(e){persistent=false}
  const clone=x=>JSON.parse(JSON.stringify(x)),norm=x=>String(x||'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim().replace(/\s+/g,' '),uid=p=>p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8), now=()=>new Date().toISOString();
  const error=(code,message)=>Object.assign(new Error(message),{code});
  function migrateNotificationEmail(){
    if(!state.notificationEmail){const legacy=state.weeklyEmail||{};state.notificationEmail={email:legacy.email||null,version:Math.max(1,Number(legacy.version)||1)}}
  }
  migrateNotificationEmail();
  function notificationEmailSnapshot(){return clone({...state.notificationEmail,executionKind:'LOCAL_MOCK'})}
  function saveNotificationEmailSnapshot(request){
    requireUser();const email=String(request.email||'').trim();
    if(!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw error('INVALID_EMAIL','请输入有效的通知邮箱');
    if(request.version!==undefined&&Number(request.version)!==state.notificationEmail.version)throw error('STALE_VERSION','邮箱配置已更新，请核对后重试');
    const notificationEmail={email,version:state.notificationEmail.version+1};
    const candidate={...state,version:state.version+1,notificationEmail,weeklyEmail:{email,enabled:true,version:notificationEmail.version}};
    try{localStorage.setItem(KEY,JSON.stringify(candidate))}catch(_){persistent=false;throw error('STORAGE_UNAVAILABLE','邮箱设置未保存，请允许浏览器存储后重试')}
    state=candidate;persistent=true;listeners.forEach(fn=>fn(snapshot()));return notificationEmailSnapshot();
  }

  function normalizeDomainHotWords(words,strict=true){
    if(!Array.isArray(words)){if(strict)throw error('INVALID_DOMAIN_HOT_WORDS','领域热词须为词汇列表');return []}
    const result=[],seen=new Set();
    for(const raw of words){
      if(typeof raw!=='string'||!norm(raw)||Array.from(raw.trim()).length>200){if(strict)throw error('INVALID_DOMAIN_HOT_WORDS','每个关注词应为1至200个字符');continue}
      const key=norm(raw);if(!seen.has(key)){seen.add(key);result.push(raw.trim())}
    }
    return result;
  }
  const keywordOrigins=['SEARCH','MANUAL','LEGACY_DOMAIN'];
  const originList=(origins,fallback=['SEARCH'])=>[...new Set((Array.isArray(origins)?origins:fallback).filter(x=>keywordOrigins.includes(x)))];
  const resourceTypeNames={PAPER:'论文',PATENT:'专利',REPORT:'报告',SCHOLAR:'人才',NEWS:'资讯',CONFERENCE:'会议',COURSE:'课程',ACTIVITY:'活动'};
  const followKindNames={KEYWORD:'词汇',DOMAIN:'领域',JOURNAL:'期刊'};
  const parsedTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
  // Domain subscriptions use only explicit source classification, never the subscribed words.
  function resourceFollowDomains(item){
    const id=item.portalPaperId||item.portalResourceId||item.id;
    const declared=Array.isArray(item.sourceDomainTags)?item.sourceDomainTags:(Array.isArray(item.domainTags)?item.domainTags:[]);
    return [...new Set([...(F.resourceDomains?.[id]||[]),...declared])].filter(name=>F.availableTargets.some(t=>t.kind==='DOMAIN'&&t.targetId===name));
  }
  function matchesDomainFollow(item,follow){return resourceFollowDomains(item).includes(follow.targetId)}
  function matchesKeywordFollow(item,follow){
    const text=norm([item.title,item.summary,item.abstract,...(item.tags||[]),...(item.topics||[]),...(item.domainTags||[])].filter(Boolean).join(' '));
    return !!norm(follow.targetId)&&text.includes(norm(follow.targetId));
  }
  function matchesJournalFollow(item,follow){
    if(follow.journalId)return [item.journalId,...(item.journalIds||[]),...(item.sourceJournalIds||[])].includes(follow.journalId);
    return [item.venue,item.journalId,item.journalName,typeof item.journal==='string'?item.journal:null,...(item.journalIds||[]),...(item.sourceJournalIds||[])].includes(follow.targetId);
  }
  function matchesFollow(item,follow){return follow.kind==='DOMAIN'?matchesDomainFollow(item,follow):follow.kind==='KEYWORD'?matchesKeywordFollow(item,follow):follow.kind==='JOURNAL'&&matchesJournalFollow(item,follow)}
  function normalizeKeywordFollows(items){
    const merged=[],keys=new Map();
    for(const input of items||[]){
      const retiredDomain=input.kind==='DOMAIN'&&!F.availableTargets.some(x=>x.kind==='DOMAIN'&&x.targetId===input.targetId);
      const value={...input,label:input.label||input.targetId,dismissed:!!input.dismissed,sourceQueryId:input.sourceQueryId??null,version:String(input.version||'1'),frequency:input.kind==='KEYWORD'?(['realtime','daily','weekly','page'].includes(input.frequency)?input.frequency:'daily'):null,readUpdateIds:[...new Set(input.readUpdateIds||[])]};
      if(value.kind!=='KEYWORD'){merged.push({...value,...(retiredDomain?{following:false,catalogStatus:'RETIRED',previousFollowing:value.previousFollowing??!!value.following}:{}),normalizedKey:null});continue}
      const key=norm(value.targetId);if(!key)continue;
      value.origins=originList(value.origins);const existing=keys.get(key);
      if(!existing){const follow={...value,normalizedKey:key};keys.set(key,follow);merged.push(follow)}
      else{
        const latest=String(value.updatedAt||'')>String(existing.updatedAt||'')?value:existing;
        existing.following=!!latest.following;existing.frequency=latest.frequency;
        existing.origins=originList([...(existing.origins||[]),...(value.origins||[])]);
        existing.readUpdateIds=[...new Set([...existing.readUpdateIds,...value.readUpdateIds])];
        existing.everFollowed=!!(existing.everFollowed||value.everFollowed);
        existing.createdAt=[existing.createdAt,value.createdAt].filter(Boolean).sort()[0]||null;
        existing.updatedAt=[existing.updatedAt,value.updatedAt].filter(Boolean).sort().pop()||null;
        existing.version=String(Math.max(Number(existing.version),Number(value.version)));
      }
    }
    return merged;
  }
  // Each old domain record is split once. Retaining its source words prevents accidental loss,
  // while the per-record marker prevents a later cancelled keyword from being recreated.
  function normalizeIndependentSubscriptions(candidate){
    let changed=Number(candidate.independentSubscriptionsVersion||0)<1;
    candidate.follows=normalizeKeywordFollows(candidate.follows);
    for(const domain of candidate.follows.filter(f=>f.kind==='DOMAIN'&&!f.independentSubscriptionMigrated)){
      const words=normalizeDomainHotWords(domain.hotWords||[],false);
      domain.legacyHotWords=normalizeDomainHotWords([...(domain.legacyHotWords||[]),...words],false);
      if(domain.following){for(const word of words){
        let follow=candidate.follows.find(f=>f.kind==='KEYWORD'&&norm(f.targetId)===norm(word));
        if(follow){follow.origins=originList([...(follow.origins||[]),'LEGACY_DOMAIN']);follow.following=true;follow.everFollowed=true;follow.legacyDomainIds=[...new Set([...(follow.legacyDomainIds||[]),domain.targetId])]}
        else candidate.follows.push({followId:uid('follow'),kind:'KEYWORD',targetId:word,label:word,origins:['LEGACY_DOMAIN'],legacyDomainIds:[domain.targetId],sourceQueryId:null,normalizedKey:norm(word),following:true,everFollowed:true,dismissed:false,createdAt:domain.createdAt||null,updatedAt:domain.updatedAt||domain.createdAt||null,version:'1',frequency:'daily',readUpdateIds:[]});
      }}
      domain.hotWords=[];domain.independentSubscriptionMigrated=true;changed=true;
    }
    candidate.independentSubscriptionsVersion=1;
    if(!candidate.autoFollowSearchKeywords){candidate.autoFollowSearchKeywords=true;changed=true}
    candidate.followUpdateHistory=candidate.followUpdateHistory||{};
    return changed;
  }
  function migrateIndependentSubscriptions(){
    const candidate=clone(state);if(!normalizeIndependentSubscriptions(candidate))return true;
    candidate.version=state.version+1;candidate.followsVersion=String(Number(candidate.followsVersion||'1')+1);
    try{localStorage.setItem(KEY,JSON.stringify(candidate))}catch(_){persistent=false;return false}
    state=candidate;persistent=true;return true;
  }
  function followsVersion(){return String(state.followsVersion||'1')}
  function resourceUpdate(item){
    const type=resourceTypeNames[item.type]||item.type;
    if(!Object.values(resourceTypeNames).includes(type))return null;
    const resourceId=item.portalPaperId||item.portalResourceId||item.id;if(!resourceId)return null;
    const updatedAt=item.updatedAt||item.publishedAt||item.date||null;
    const resourceVersion=String(item.resourceKey?.version??item.version??updatedAt??'unversioned');
    const entityType=Object.keys(resourceTypeNames).find(key=>resourceTypeNames[key]===type);
    const updateId=['subscription-update',entityType,resourceId,resourceVersion].map(encodeURIComponent).join(':');
    return {updateId,resourceId,type,resourceKey:{portalResourceId:resourceId,entityType,provider:'LOCAL_MOCK',sourceId:resourceId,version:resourceVersion},title:item.title||item.name||'资源标题暂无',summary:item.summary||item.abstract||'',source:item.source||'本地演示资源',publishedAt:item.publishedAt||item.date||null,updatedAt,detailUrl:item.detailUrl||null,resourceSnapshot:clone(item),importanceEvidence:{available:false,source:'LOCAL_MOCK',description:'未取得真实重点标记，不声明重点推送已执行'}};
  }
  function followSource(f){return {followId:f.followId,kind:f.kind,targetId:f.targetId,label:f.label||f.targetId,...(f.kind==='KEYWORD'?{origins:originList(f.origins)}:{}),following:!!f.following}}
  function legacyUpdateId(f,row){return ['follow-update',f.followId,row.resourceId,row.resourceKey.version].map(encodeURIComponent).join(':')}
  function isNewForFollow(f,row){const start=parsedTime(f.createdAt),at=parsedTime(row.updatedAt);return start!==null&&at!==null&&at>start&&at<=Date.now()}
  function updatesForFollow(f){
    if(!['KEYWORD','DOMAIN','JOURNAL'].includes(f.kind))return [];
    return catalog.filter(item=>matchesFollow(item,f)).map(item=>{
      const row=resourceUpdate(item);if(!row)return null;
      const source=followSource(f),legacyId=legacyUpdateId(f,row),legacyRead=(f.readUpdateIds||[]).some(id=>id===row.updateId||id===legacyId);
      return {...row,followId:f.followId,followIds:[f.followId],sources:[source],legacyUpdateId:legacyId,legacyRead,reason:followKindNames[f.kind]+'：'+source.label,read:!isNewForFollow(f,row)||legacyRead};
    }).filter(Boolean);
  }
  function collectUpdateHistory(candidate){
    const history=candidate.followUpdateHistory||{},existingIds=new Set(Object.keys(history));
    for(const follow of candidate.follows.filter(f=>f.following&&['KEYWORD','DOMAIN','JOURNAL'].includes(f.kind))){
      for(const update of updatesForFollow(follow)){
        const previous=history[update.updateId];
        if(!previous){history[update.updateId]={...update,legacyReadSeen:update.legacyRead,read:!!update.read};continue}
        const sources=new Map((previous.sources||[]).map(source=>[source.followId,source]));
        for(const source of update.sources)sources.set(source.followId,source);
        const {legacyUpdateId:ignored,...values}=update;
        history[update.updateId]={...previous,...values,read:existingIds.has(update.updateId)?previous.read||update.legacyRead:previous.legacyReadSeen||update.legacyRead||previous.read&&update.read,legacyReadSeen:previous.legacyReadSeen||update.legacyRead,sources:[...sources.values()],followIds:[...sources.keys()]};
      }
    }
    for(const row of Object.values(history)){
      row.sources=(row.sources||[]).map(source=>{
        const current=candidate.follows.find(f=>f.followId===source.followId);
        return {...source,...(current?.kind==='KEYWORD'?{origins:originList(current.origins)}:{}),following:!!current?.following};
      });
      const active=row.sources.filter(source=>source.following),sources=active.length?active:row.sources;
      row.followIds=row.sources.map(source=>source.followId);row.followId=(active[0]||row.sources[0])?.followId||null;
      row.reason=(active.length?'':'历史关注：')+sources.map(source=>followKindNames[source.kind]+'：'+source.label).join('；');
      delete row.legacyUpdateId;delete row.legacyRead;delete row.legacyReadSeen;
    }
    candidate.followUpdateHistory=history;
  }
  function updatesSnapshot(options={}){
    if(!state.userId)return {items:[],unreadCount:0,cursor:null,version:followsVersion(),userContextVersion:userContextVersion(),serverTime:now()};
    migrateIndependentSubscriptions();
    const candidate=clone(state);collectUpdateHistory(candidate);
    if(JSON.stringify(candidate.followUpdateHistory)!==JSON.stringify(state.followUpdateHistory||{})){
      candidate.version=state.version+1;
      try{localStorage.setItem(KEY,JSON.stringify(candidate));state=candidate;persistent=true}catch(_){persistent=false}
    }
    const history=state.followUpdateHistory||{};
    const items=Object.values(history).filter(row=>(!options.kind||row.sources?.some(source=>source.kind===options.kind))&&(!options.followId||row.followIds?.includes(options.followId))).sort((a,b)=>(parsedTime(b.updatedAt)||0)-(parsedTime(a.updatedAt)||0)||a.updateId.localeCompare(b.updateId));
    return {items:clone(items),unreadCount:items.filter(x=>!x.read).length,cursor:null,version:followsVersion(),userContextVersion:userContextVersion(),serverTime:now(),persistent};
  }
  function markUpdateReadSnapshot(request){
    requireUser();if(String(request.userContextVersion)!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变化，请重新操作');
    updatesSnapshot();const candidate=clone(state),row=candidate.followUpdateHistory?.[request.updateId];
    if(!row)throw error('UPDATE_NOT_OWNED','关注动态不存在或不属于当前账号');
    if(row.read)return clone(row);
    row.read=true;candidate.version=state.version+1;commitFollowState(candidate);return clone(row);
  }
  function commitFollowState(candidate){try{localStorage.setItem(KEY,JSON.stringify(candidate))}catch(_){persistent=false;persistenceNotice();throw error('STORAGE_UNAVAILABLE','关注设置未保存，已保留更新前的稳定状态')};state=candidate;persistent=true;Promise.resolve().then(()=>listeners.forEach(fn=>fn(snapshot())))}
  function saveFollowsSnapshot(request){
    requireUser();if(!migrateIndependentSubscriptions())throw error('STORAGE_UNAVAILABLE','旧关注记录尚未完成迁移，请允许浏览器存储后重试');
    if(String(request.userContextVersion)!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变化，请重新操作');
    const mutationId=String(request.clientMutationId||'');if(!mutationId)throw error('MUTATION_ID_REQUIRED','关注更新缺少幂等标识');
    if(typeof request.version!=='string'||typeof request.userContextVersion!=='string'||typeof request.clientMutationId!=='string')throw error('INVALID_MUTATION','关注版本、身份版本和幂等标识须为字符串');
    const fingerprint=commandFingerprint(request),prior=state.followMutations?.[mutationId];if(prior){if(prior.fingerprint!==fingerprint)throw error('IDEMPOTENCY_CONFLICT','同一操作标识不能用于不同关注更新');return clone(prior.response)}
    if(String(request.version)!==followsVersion())throw error('STALE_VERSION','关注状态已更新，请刷新后重试');
    const candidate=clone(state),changes=request.changes||[],changed=[];
    if(!changes.length&&request.autoFollowSearchKeywords===undefined&&!request.talentContext)throw error('INVALID_MUTATION','没有要保存的关注变更');
    if(!Array.isArray(changes)||request.autoFollowSearchKeywords!==undefined&&typeof request.autoFollowSearchKeywords!=='boolean')throw error('INVALID_MUTATION','关注更新字段类型无效');
    candidate.follows=normalizeKeywordFollows(candidate.follows);
    for(const patch of changes){
      if(!['KEYWORD','DOMAIN','JOURNAL','AUTHOR'].includes(patch.kind)||typeof patch.targetId!=='string'||!patch.targetId.trim()||['following','dismissed'].some(key=>patch[key]!==undefined&&typeof patch[key]!=='boolean'))throw error('INVALID_MUTATION','关注对象或状态字段无效');
      const existingFollow=candidate.follows.find(x=>x.kind===patch.kind&&(patch.kind==='KEYWORD'?norm(x.targetId)===norm(patch.targetId):x.targetId===patch.targetId));
      const followTarget=F.availableTargets.find(x=>x.kind===patch.kind&&x.targetId===patch.targetId)||(patch.kind==='JOURNAL'?(global.PORTAL_JOURNAL_CATALOG?.getTarget(patch.targetId)||existingFollow):null);
      if(!['KEYWORD','AUTHOR'].includes(patch.kind)&&!followTarget)throw error('INVALID_TARGET','请选择已接入的领域或期刊');
      if(patch.kind==='KEYWORD'&&(!norm(patch.targetId)||Array.from(String(patch.targetId).trim()).length>200))throw error('INVALID_TARGET','关注词应为1至200个字符');
      if(patch.origins!==undefined&&(patch.kind!=='KEYWORD'||!Array.isArray(patch.origins)||!patch.origins.length||patch.origins.some(origin=>!keywordOrigins.includes(origin))))throw error('INVALID_ORIGIN','词汇关注来源无效');
      if(patch.hotWords!==undefined&&patch.kind!=='DOMAIN')throw error('INVALID_DOMAIN_HOT_WORDS','旧领域词格式无效');
      let follow=existingFollow;
      if(patch.followId&&(!follow||follow.followId!==patch.followId))throw error('FOLLOW_NOT_OWNED','关注对象不属于当前主体或词键不一致');
      if(!follow){follow={followId:uid('follow'),kind:patch.kind,...(patch.kind==='DOMAIN'?{hotWords:[],independentSubscriptionMigrated:true}:{}),...(patch.kind==='KEYWORD'?{origins:originList(patch.origins,['MANUAL'])}:{}),targetId:patch.targetId.trim(),label:patch.targetId.trim(),sourceQueryId:null,normalizedKey:patch.kind==='KEYWORD'?norm(patch.targetId):null,following:false,everFollowed:false,dismissed:false,createdAt:now(),updatedAt:now(),version:'0',frequency:patch.kind==='KEYWORD'?'daily':null,readUpdateIds:[]};candidate.follows.push(follow)}
      if(patch.kind==='JOURNAL'&&followTarget){follow.label=followTarget.label||follow.label;if(followTarget.journalId)follow.journalId=followTarget.journalId;if(followTarget.provider)follow.provider=followTarget.provider}
      if(patch.frequency!==undefined&&(patch.kind!=='KEYWORD'||!['realtime','daily','weekly','page'].includes(patch.frequency)))throw error('INVALID_FREQUENCY','旧词汇推送频率无效');
      if(patch.readUpdateIds!==undefined){
        if(patch.kind!=='KEYWORD'||!Array.isArray(patch.readUpdateIds)||patch.readUpdateIds.some(id=>typeof id!=='string'))throw error('INVALID_READ_IDS','已读标识格式无效');
        const allowed=new Set(updatesForFollow(follow).flatMap(x=>[x.updateId,x.legacyUpdateId]));
        if(patch.readUpdateIds.some(id=>!follow.readUpdateIds.includes(id)&&!allowed.has(id)))throw error('UPDATE_NOT_OWNED','已读动态不属于当前关注对象或版本');
        follow.readUpdateIds=[...new Set([...follow.readUpdateIds,...patch.readUpdateIds])];
        for(const row of Object.values(candidate.followUpdateHistory||{}))if(row.followIds?.includes(follow.followId)&&patch.readUpdateIds.some(id=>id===row.updateId||id===legacyUpdateId(follow,row)))row.read=true;
      }
      // Previously cached clients may still send a domain's words; retain them as provenance
      // without making them a requirement or changing the domain's matching scope.
      if(patch.hotWords!==undefined)follow.legacyHotWords=normalizeDomainHotWords([...(follow.legacyHotWords||[]),...normalizeDomainHotWords(patch.hotWords)],false);
      if(patch.kind==='KEYWORD'&&patch.origins)follow.origins=originList([...(follow.origins||[]),...patch.origins]);
      for(const key of ['following','dismissed','sourceQueryId'])if(patch[key]!==undefined)follow[key]=patch[key];
      if(patch.frequency!==undefined)follow.frequency=patch.frequency;
      follow.everFollowed=!!(follow.everFollowed||patch.everFollowed||follow.following);follow.updatedAt=now();follow.version=String(Number(follow.version)+1);changed.push(follow);
      if(patch.kind==='KEYWORD')candidate.keywordWatchMigrationCompleted=true;
    }
    candidate.autoFollowSearchKeywords=true;
    if(request.talentContext)candidate.talentContext={...candidate.talentContext,...request.talentContext};
    candidate.followsVersion=String(Number(followsVersion())+1);candidate.version=state.version+1;
    collectUpdateHistory(candidate);
    const distinctChanged=[...new Map(changed.map(f=>[f.followId,f])).values()],response={changedFollow:distinctChanged.length===1?clone(distinctChanged[0]):null,changedFollows:clone(distinctChanged),version:candidate.followsVersion,userContextVersion:userContextVersion(),talentContext:clone(candidate.talentContext),autoFollowSearchKeywords:true};
    candidate.followMutations={...candidate.followMutations,[mutationId]:{fingerprint,response}};commitFollowState(candidate);return clone(response);
  }
  function migrateKeywordWatchesSnapshot(legacy){if(state.userId!=='demo-user'||state.keywordWatchMigrationCompleted)return;const candidate=clone(state);candidate.follows=normalizeKeywordFollows(candidate.follows);for(const watch of legacy?.userId===state.userId?(legacy.watches||[]):[]){const key=norm(watch.keyword);if(!key)continue;let f=candidate.follows.find(x=>x.kind==='KEYWORD'&&norm(x.targetId)===key);if(!f){f={followId:uid('follow'),kind:'KEYWORD',targetId:watch.keyword,label:watch.keyword,dismissed:false,sourceQueryId:null,normalizedKey:key,following:true,everFollowed:true,createdAt:watch.createdAt||now(),updatedAt:watch.updatedAt||now(),version:'1',frequency:'daily',readUpdateIds:[]};candidate.follows.push(f)}if(f.frequency==='daily'&&['realtime','daily','weekly','page'].includes(watch.frequency))f.frequency=watch.frequency;const readable=updatesForFollow(f);for(const update of watch.updates||[]){if(!update.read)continue;for(const row of readable)if(row.updateId===update.id||((row.resourceId===update.resourceId||row.resourceId===update.id)&&row.updatedAt===update.createdAt))f.readUpdateIds.push(row.updateId)}f.readUpdateIds=[...new Set(f.readUpdateIds)]}candidate.keywordWatchMigrationCompleted=true;candidate.followsVersion=String(Number(followsVersion())+1);candidate.version=state.version+1;commitFollowState(candidate)}
  state.follows=normalizeKeywordFollows(state.follows);
  migrateIndependentSubscriptions();
  function userContextVersion(){return String(state.userContextVersion)}
  function createSearchQueryState(initial=''){let submitted=String(initial).trim(),revision=0,suppressed=0;return{commit(value){submitted=String(value||'').trim();revision++;return submitted},read(){return suppressed?'':submitted},revision(){return revision},withSuppressedBase(read){suppressed++;try{return read()}finally{suppressed--}}}}
  function sameSearchContext(expected,response){return !!expected&&!!response&&['queryId','conditionVersion','userContextVersion'].every(key=>expected[key]!=null&&response[key]!=null&&String(expected[key])===String(response[key]))}

  function persistenceNotice(){if(typeof document==='undefined'||persistent)return;const host=document.querySelector('.rec-prototype-note')||document.querySelector('#searchResultsPage .sr-note')||document.querySelector('#comment-page .page-title');if(host&&!host.querySelector('[data-shared-storage-warning]')){const note=document.createElement('span');note.dataset.sharedStorageWarning='';note.setAttribute('role','status');note.textContent=' 浏览器存储不可用；关注与搜索偏好更新失败时保留原状态，其他变更仅本会话有效。';host.appendChild(note)}}
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',persistenceNotice);
  function save(){state.version++;try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){persistent=false}persistenceNotice();listeners.forEach(f=>f(snapshot()))}
  function snapshot(){return clone({...state,persistent,executionKind:'LOCAL_MOCK',serverTime:now()})}
  addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){try{state={...defaults(),...JSON.parse(e.newValue)};state.follows=normalizeKeywordFollows(state.follows);migrateNotificationEmail();migrateIndependentSubscriptions();listeners.forEach(f=>f(snapshot()))}catch(_){}}});
  function registerResources(items){items.forEach(x=>{if(x.type==='项目')return;const id=x.portalPaperId||x.portalResourceId||x.id||'resource-'+norm(x.title),index=catalog.findIndex(y=>y.id===id),incoming={...x,id,sourceDomainTags:Array.isArray(x.sourceDomainTags)?x.sourceDomainTags:(Array.isArray(x.domainTags)?x.domainTags:[]),domainTags:x.domainTags||x.tags||x.topics||x.themes||[]};if(index<0)catalog.push(incoming);else catalog[index]={...catalog[index],...incoming,sourceDomainTags:[...new Set([...(catalog[index].sourceDomainTags||[]),...incoming.sourceDomainTags])],domainTags:[...new Set([...(catalog[index].domainTags||[]),...incoming.domainTags])]}})}
  registerResources(F.searchResources);registerResources(F.recommendationSeeds.PAPER_ITEMS);
  function documentFor(id){return F.documents.find(x=>x.documentId===id)||null}
  function hitsFor(id,terms){const d=documentFor(id);if(!d)return[];const out=[];for(const page of d.pages)for(const p of page.paragraphs){const sentences=p.text.match(/[^。！？.!?]+[。！？.!?]?/gu)||[p.text];let offset=0;for(const sentence of sentences){if(terms.some(t=>t&&norm(sentence).includes(norm(t))))out.push({documentId:id,documentVersion:d.documentVersion,pageNumber:page.pageNumber,paragraphId:p.paragraphId,offset,length:sentence.length,sentence});offset+=sentence.length}}return out}
  function parseQueryCondition(request){const raw=request.rawQuery||'',at=request.serverTime||now(),condition={queryId:request.queryId||uid('query'),conditionVersion:String(request.conditionVersion||'1'),userContextVersion:String(request.userContextVersion||userContextVersion()),rawQuery:raw,mode:request.mode||'KEYWORD',policy:request.mode==='AI'?'SEMANTIC':request.mode==='FULLTEXT'?'FULLTEXT':request.mode==='ASSOCIATION'?'ASSOCIATION':request.expansionSet?.length?'EXPANDED':'EXACT',scope:request.mode==='FULLTEXT'?null:(request.scope||'全部资源'),logic:request.logic||'AND',resourceTypes:[],topics:[],institutionRegion:null,publishedFrom:null,publishedTo:null,unresolved:[],serverTime:at,filters:request.filters||{}};
    if(['ASSOCIATION','AI'].includes(condition.mode)){
      condition.resourceTypes=['论文','专利','报告','人才','资讯','会议','课程','活动'].filter(t=>raw.includes(t));
      const tags=[...new Set(catalog.flatMap(x=>x.domainTags||[]))].sort((a,b)=>b.length-a.length);
      condition.topics=tags.filter(t=>norm(raw).includes(norm(t)));const years=raw.match(/近([一二三四五六七八九十\d]+)年/);if(years){const n=Number(years[1])||'一二三四五六七八九十'.indexOf(years[1])+1;const d=new Date(at);d.setFullYear(d.getFullYear()-n);condition.publishedFrom=d.toISOString().slice(0,10);condition.publishedTo=at.slice(0,10)}
      const region=raw.match(/(深圳|北京|上海|广州|杭州|成都)(?:的)?(?:机构|大学|院校|企业)/);if(region)condition.institutionRegion=region[1];
      if(/近.{1,5}(月|周|天)/.test(raw))condition.unresolved.push('请用明确起止日期或近N年说明时间条件');
      if(/机构/.test(raw)&&!region&&!/全部机构|任意机构/.test(raw))condition.unresolved.push('请明确机构地域或机构名称');
    }
    if(condition.mode==='AI')condition.resourceTypes=['论文'];
    return condition;
  }
  function matchesCondition(item,c){const id=item.portalPaperId||item.portalResourceId||item.id,date=String(item.publishedAt||item.date||'').slice(0,10);if(c.mode==='AI'&&item.type!=='论文'&&item.type!=='PAPER'&&item.resourceKey?.entityType!=='PAPER')return false;if(c.unresolved.length)return false;if(c.resourceTypes.length&&!c.resourceTypes.includes(item.type))return false;if(c.institutionRegion&&item.institutionRegion!==c.institutionRegion)return false;if(c.publishedFrom&&date<c.publishedFrom)return false;if(c.publishedTo&&date>c.publishedTo)return false;const raw=norm(c.rawQuery),terms=c.topics.length?c.topics:[raw.replace(/^(请|帮我|搜索|查找|关于|有关|研究)+/,'')],scope=({'TITLE':'仅标题','TITLE_ABSTRACT':'标题与摘要','ALL_ALLOWED_FIELDS':'全部资源'})[c.scope]||c.scope;const fields=scope==='仅标题'?[item.title]:scope==='标题与摘要'?[item.title,item.summary||item.abstract]:[item.title,item.summary,item.abstract,item.detail,item.author,item.personName,item.institution,item.venue,item.source,item.meta,...(item.tags||[])];const text=norm(fields.filter(Boolean).join(' '));return terms.some(t=>t&&text.includes(norm(t)))||(scope!=='仅标题'&&scope!=='标题与摘要'&&hitsFor(id,terms).length>0)}
  function searchSnapshot(request){const condition={...(request.condition||parseQueryCondition(request))};if(condition.mode==='FULLTEXT')condition.scope=null;if(condition.mode==='AI')condition.resourceTypes=['论文'];const items=(request.items||catalog).filter(x=>x.type!=='项目'&&(condition.mode!=='AI'||x.type==='论文'||x.type==='PAPER'||x.resourceKey?.entityType==='PAPER')).flatMap(item=>{const id=item.portalPaperId||item.portalResourceId||item.id;if(condition.mode==='KEYWORD'){const match=exactEngine?exactEngine.matches(item,exactEngine.terms(condition.rawQuery),condition.scope,condition.logic):norm(item.title)===norm(condition.rawQuery);return match?[{...item,hits:[]}]:[]}if(condition.mode==='FULLTEXT'){const terms=norm(condition.rawQuery).split(/\s+/).filter(Boolean),hits=hitsFor(id,terms);return hits.length?[{...item,hits}]:[]}return matchesCondition(item,condition)?[{...item,hits:[]}]:[]});return{queryId:condition.queryId,conditionVersion:condition.conditionVersion,userContextVersion:condition.userContextVersion,condition,items,total:items.length,serverTime:condition.serverTime,executionKind:'LOCAL_MOCK'}}
  // Existing search-preference controls operate only this model, never business records.
  function defaultSearchPreferenceModel(){return{version:1,consent:false,enabled:false,sources:{search:true,adoption:true,feedback:true},signals:[],corrections:{},updatedAt:''}}
  function profileControlSnapshot(){return clone(state.profileControl||{scope:'SEARCH_PREFERENCE',version:'0',model:defaultSearchPreferenceModel(),undoSnapshot:null,mutations:{}})}
  function searchPreferenceWeights(model){const weights={};if(!model.consent||!model.enabled)return weights;for(const signal of model.signals||[]){if(signal.source!=='correction'&&model.sources[signal.source]===false)continue;if(model.corrections[signal.topic]==='suppressed')continue;weights[signal.topic]=(weights[signal.topic]||0)+Number(signal.delta||0)}return weights}
  function migrateSearchPreferenceModel(model){if(state.profileControl||!state.userId)return profileControlSnapshot();const control={scope:'SEARCH_PREFERENCE',version:'0',model:clone(model),undoSnapshot:null,mutations:{}};const candidate={...state,profileControl:control};try{localStorage.setItem(KEY,JSON.stringify(candidate));state=candidate}catch(_){persistent=false;persistenceNotice()}return profileControlSnapshot()}
  function commandFingerprint(value){return JSON.stringify(value,(key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)}
  function applyProfileCommandSnapshot(request){requireUser();if(request.scope!=='SEARCH_PREFERENCE')throw error('INVALID_SCOPE','该命令仅适用于搜索偏好模型');if(request.userContextVersion&&String(request.userContextVersion)!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变更');const before=profileControlSnapshot();const mutationId=String(request.clientMutationId||'');if(!mutationId)throw error('MUTATION_ID_REQUIRED','模型命令缺少幂等标识');const fingerprint=commandFingerprint({scope:request.scope,command:request.command,expectedVersion:request.expectedVersion,userContextVersion:request.userContextVersion});if(before.mutations?.[mutationId]){const prior=before.mutations[mutationId];if(prior.fingerprint&&prior.fingerprint!==fingerprint)throw error('IDEMPOTENCY_CONFLICT','同一操作标识不能用于不同的模型命令');return clone(prior.response||prior)}if(String(request.expectedVersion)!==before.version)throw error('STALE_VERSION','搜索偏好已更新，请刷新后重试');const command=request.command||{},type=command.type,allowed=['ENABLE','SET_SOURCES','BOOST','REDUCE','SUPPRESS','RESTORE','UPSERT_SIGNAL','REMOVE_SIGNAL','PAUSE','RESUME','CLEAR','UNDO_LAST'];if(!allowed.includes(type))throw error('INVALID_COMMAND','无效搜索偏好命令');let model=clone(before.model);const topic=String(command.topic||'').trim();if(['BOOST','REDUCE','SUPPRESS','RESTORE'].includes(type)&&!topic)throw error('TOPIC_REQUIRED','请选择要调整的主题');if(type==='UNDO_LAST'){if(!before.undoSnapshot)throw error('UNDO_UNAVAILABLE','没有可撤销的最近更新');model=clone(before.undoSnapshot)}else if(type==='CLEAR'){model=defaultSearchPreferenceModel()}else if(type==='PAUSE'){model.enabled=false}else if(type==='RESUME'){if(!model.consent)throw error('CONSENT_REQUIRED','请先确认搜索偏好处理范围');model.enabled=true}else if(type==='ENABLE'){model.consent=true;model.enabled=true;model.sources={...model.sources,...command.sources};if(command.signal)model.signals.unshift(clone(command.signal))}else if(type==='SET_SOURCES'){model.sources={...model.sources,...command.sources}}else if(['BOOST','REDUCE','SUPPRESS','RESTORE'].includes(type)){const topicId=encodeURIComponent(topic);if(type==='SUPPRESS')model.corrections[topic]='suppressed';if(type==='RESTORE')delete model.corrections[topic];const action=type.toLowerCase(),manualId='correction:manual:'+topicId;if(['BOOST','REDUCE'].includes(type))model.signals=model.signals.filter(x=>x.id!==manualId);model.signals.unshift({id:['BOOST','REDUCE'].includes(type)?manualId:uid('correction'),type:'主动纠正',source:'correction',topic,delta:type==='BOOST'?6:type==='REDUCE'?-6:0,label:type+' '+topic,createdAt:now(),correctionAction:['SUPPRESS','RESTORE'].includes(type)?action:''})}else if(type==='UPSERT_SIGNAL'){if(!model.consent||!model.enabled)throw error('MODEL_PAUSED','搜索偏好未启用，不新增模型信号');const signal=command.signal;if(!signal?.id||!signal.topic)throw error('INVALID_SIGNAL','模型信号缺少标识');if(signal.source!=='correction'&&model.sources[signal.source]===false)throw error('SOURCE_PAUSED','该模型信号来源已暂停');model.signals=model.signals.filter(x=>x.id!==signal.id);model.signals.unshift(clone(signal))}else if(type==='REMOVE_SIGNAL'){const signal=model.signals.find(x=>x.id===command.signalId);if(!signal)throw error('SIGNAL_NOT_FOUND','模型信号不存在');model.signals=model.signals.filter(x=>x.id!==command.signalId);if(['suppress','restore'].includes(signal.correctionAction)){const latest=model.signals.filter(x=>x.topic===signal.topic&&['suppress','restore'].includes(x.correctionAction)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];if(latest?.correctionAction==='suppress')model.corrections[signal.topic]='suppressed';else delete model.corrections[signal.topic]}}
    // The mock reuses the existing UI's normalized signal IDs; this snapshot is never a wire field.
    if(request.localNextModel&&type!=='UNDO_LAST')model=clone(request.localNextModel);model.version=1;model.enabled=!!(model.consent&&model.enabled);model.updatedAt=type==='UNDO_LAST'?model.updatedAt:(request.localNextModel?.updatedAt||now());const version=String(Number(before.version)+1),profileVersion=String(state.version+1);const result={scope:'SEARCH_PREFERENCE',modelVersion:version,profileVersion,userContextVersion:userContextVersion(),model,weights:searchPreferenceWeights(model),undoAvailable:type!=='UNDO_LAST'};const control={scope:'SEARCH_PREFERENCE',version,model,undoSnapshot:type==='UNDO_LAST'?null:clone(before.model),mutations:{...before.mutations,[mutationId]:{fingerprint,response:clone(result)}}};const candidate={...state,version:state.version+1,profileControl:control};try{localStorage.setItem(KEY,JSON.stringify(candidate))}catch(_){persistent=false;persistenceNotice();throw error('STORAGE_UNAVAILABLE','搜索偏好更新未保存，已保留更新前的稳定状态')};state=candidate;Promise.resolve().then(()=>listeners.forEach(fn=>fn(snapshot())));return clone(result)
  }
  // Search topics come from the submitted query, never other tags on returned resources.
  // Recompute legacy events too, so already-saved co-occurrence tags cannot pollute profiles.
  function searchQueryTopics(query){
    const text=norm(query);if(!text)return[];
    const known=[...new Set([...catalog.flatMap(x=>[...(x.domainTags||[]),...(x.tags||[]),...(x.topics||[]),...(x.field?[x.field]:[])]),...(F.platformEvents||[]).map(x=>x.topic),...(F.availableTargets||[]).filter(x=>x.kind==='DOMAIN').map(x=>x.targetId),...Object.values(F.resourceDomains||{}).flat()])].filter(t=>typeof t==='string'&&norm(t));
    return known.filter(topic=>{
      const term=norm(topic);let at=text.indexOf(term);
      while(at>=0){
        const before=at?text[at-1]:'',after=text[at+term.length]||'';
        const startsAscii=/^[a-z0-9]/i.test(term),endsAscii=/[a-z0-9]$/i.test(term);
        if((!startsAscii||!/[a-z0-9]/i.test(before))&&(!endsAscii||!/[a-z0-9]/i.test(after)))return true;
        at=text.indexOf(term,at+1);
      }
      return false;
    });
  }
  const behaviorTopics=e=>e.eventType==='SEARCH'?searchQueryTopics(e.query):(e.domainTags||[]);
  function profile(){const weights={},dimensions={SEARCH:{},VIEW:{},FAVORITE:{}},eventCounts={SEARCH:0,VIEW:0,FAVORITE:0};const weightsByType={SEARCH:1,VIEW:1,DOWNLOAD:3,FAVORITE:4,FOLLOW:5};state.events.forEach(e=>{if(eventCounts[e.eventType]!==undefined)eventCounts[e.eventType]++;const w=(weightsByType[e.eventType]||0)*Math.pow(.5,(Date.now()-Date.parse(e.occurredAt))/(30*86400000));behaviorTopics(e).forEach(t=>{weights[t]=(weights[t]||0)+w;if(dimensions[e.eventType])dimensions[e.eventType][t]=(dimensions[e.eventType][t]||0)+w})});return{profileVersion:String(state.version),userContextVersion:userContextVersion(),searchPreference:profileControlSnapshot(),weights,dimensions,eventCounts,hasEvidence:Object.keys(weights).length>0}}
  function interest(item,p=profile()){const tags=[...new Set([...(item.tags||[]),...(item.topics||[]),...(item.domainTags||[]),...(item.field?[item.field]:[]),...(F.resourceDomains?.[item.id]||[])])];return tags.reduce((n,t)=>n+(p.weights[t]||0),0)}
  function hotWords(){const topics=[...new Set(F.platformEvents.map(e=>e.topic))],p=profile();const vals=topics.map(topic=>{const a=F.platformEvents.filter(e=>e.topic===topic);const current=a.filter(e=>e.daysAgo<7).reduce((n,e)=>n+e.weight,0)+state.events.filter(e=>Date.now()-Date.parse(e.occurredAt)<7*86400000&&behaviorTopics(e).includes(topic)).length,previous=a.filter(e=>e.daysAgo>=7&&e.daysAgo<14).reduce((n,e)=>n+e.weight,0);return{topic,current,previous,delta:Math.max(0,current-previous)}});const max=Math.max(1,...vals.map(x=>x.current)),maxDelta=Math.max(1,...vals.map(x=>x.delta)),maxInterest=Math.max(1,...Object.values(p.weights));return vals.map(x=>({...x,heat:.7*x.current/max+.3*x.delta/maxDelta,relevance:.5*(.7*x.current/max+.3*x.delta/maxDelta)+.5*(p.weights[x.topic]||0)/maxInterest,hasPersonalEvidence:p.hasEvidence})).sort((a,b)=>b.relevance-a.relevance)}
  // Report scores mirror the existing reportPopularityScore/reportCompositeScore without new weights.
  function reportSnapshotScores(pool,at){const fresh=item=>Math.max(0,1-Math.max(0,(Date.parse(at)-Date.parse(item.publishedAt||item.uploadedAt||item.date))/86400000)/30),maxViews=Math.max(...pool.map(x=>x.views)),maxSaves=Math.max(...pool.map(x=>x.saves)),maxLikes=Math.max(...pool.map(x=>x.likes)),hot=item=>(item.views/maxViews*.4+item.saves/maxSaves*.35+item.likes/maxLikes*.25)*.85+fresh(item)*.15;return{hot,composite:item=>fresh(item)*.5+hot(item)*.35+item.relevance/100*.15}}
  function recommendSnapshot(request){let items=(request.items||[]).slice(),p=profile();const type=request.resourceType,scene=type==='REPORT'?(({LATEST:'latest',POPULAR:'hot',EXCLUSIVE:'exclusive'})[String(request.scene||'LATEST').toUpperCase()]||request.scene):(request.scene||'latest');const dateSort=(a,b)=>Date.parse(b.publishedAt||b.date||0)-Date.parse(a.publishedAt||a.date||0)||String(a.id).localeCompare(String(b.id));
    const reportRule=request.portalContext?.reportRule;if(reportRule!==undefined&&(type!=='REPORT'||scene!=='latest'||!['LATEST','COMPOSITE'].includes(reportRule)))throw error('INVALID_REPORT_RULE','报告推荐规则仅适用于最新报告的发布时间或综合两档');
    if(type==='REPORT'){const at=request.serverTime||now(),scores=reportSnapshotScores(items,at);if(scene==='exclusive'){const preference=({GOVERNMENT:'government',RESEARCH_INSTITUTION:'research',INNOVATION_ENTITY:'innovation'})[request.portalContext?.audiencePreference];items=items.filter(x=>x.audiences?.includes(state.audience)&&(!preference||x.audiences.includes(preference)));if(p.hasEvidence)items=items.filter(x=>interest(x,p)>0);items.sort(dateSort)}else if(scene==='hot')items.sort((a,b)=>scores.hot(b)-scores.hot(a)||dateSort(a,b));else if(reportRule==='COMPOSITE')items.sort((a,b)=>scores.composite(b)-scores.composite(a)||dateSort(a,b));else items.sort(dateSort);return{items,profileVersion:p.profileVersion,serverTime:at,executionKind:'LOCAL_MOCK'}}
    if(type==='HOT_WORD')return{items:hotWords(),profileVersion:p.profileVersion,serverTime:now()};
    if(['NEWS','PAPER','REPORT','SCHOLAR'].includes(type)){
      if(scene==='following'){items=items.filter(x=>type==='PAPER'?(x.authorIds||[]).some(id=>state.follows.some(f=>f.kind==='AUTHOR'&&f.targetId===id&&f.following)):state.follows.some(f=>f.following&&(type==='NEWS'?f.kind==='DOMAIN'&&matchesDomainFollow(x,f):matchesFollow(x,f))))}
      else if(scene==='hot'){
        if(type==='PAPER'){const score=x=>(x.views||0)*.4+(x.saves||0)*.35+(x.citations||0)*.25;const sorted=items.slice().sort((a,b)=>score(b)-score(a));items=sorted.slice(0,Math.max(1,Math.ceil(items.length*.6)))}
        else if(type==='NEWS'){const top=hotWords().slice(0,3).map(x=>x.topic);items=items.filter(x=>[...(x.topics||[]),...(x.tags||[]),...(x.topic?[x.topic]:[])].some(t=>top.includes(t)))}
      } else if(p.hasEvidence&&['latest','exclusive','talent'].includes(scene)){const selected=items.filter(x=>interest(x,p)>0);if(selected.length)items=selected;else if(scene==='exclusive')items=[]}
      if(type==='NEWS')items=items.map(x=>({...x,personalized:p.hasEvidence&&interest(x,p)>0,moduleEntries:F.moduleCatalog.filter(m=>m.topics.some(t=>(x.topics||[]).includes(t)&&(!p.hasEvidence||p.weights[t]>0)))}));
      if(type==='SCHOLAR'){const c=state.talentContext;items=items.filter(x=>(!c.fields.length||c.fields.includes(x.field))&&(!c.roleDirections.length||c.roleDirections.some(t=>norm(x.direction).includes(norm(t))))).sort((a,b)=>interest(b,p)-interest(a,p))}else items.sort(dateSort)
    }
    if(type==='ACTIVITY'){const topics=hotWords().slice(0,3).map(x=>x.topic);items=items.filter(x=>(x.themes||[]).some(t=>topics.includes(t))).map(x=>({...x,trendEvidence:(x.themes||[]).filter(t=>topics.includes(t))}))}
    if(type==='COURSE'){items=items.map(x=>{const dimensions={};for(const [label,event]of[['搜索关注','SEARCH'],['浏览主题','VIEW'],['收藏偏好','FAVORITE']]){const dict=p.dimensions[event],values=Object.values(dict),max=Math.max(1,...values);dimensions[label]=p.eventCounts[event]>0?Math.round(100*(x.tags||[]).reduce((n,t)=>Math.max(n,dict[t]||0),0)/max):null}const known=Object.values(dimensions).filter(value=>value!==null);return{...x,dimensions,match:known.length?Math.round(known.reduce((a,b)=>a+b,0)/known.length):null,hasEvidence:known.length>0}}).sort((a,b)=>(b.match??-1)-(a.match??-1)||dateSort(a,b))}
    return{items,profileVersion:p.profileVersion,serverTime:now(),executionKind:'LOCAL_MOCK'};
  }
  // The moderation prototype replays reviewed examples. Unrecognised text goes to a human.
  const moderationExamples = [
    {id:'review', author:'林悦', source:'社区评论', title:'科研诚信与社区交流', paperId:'community-integrity',
      text:'他会为这件事付出代价', outcome:'REVIEW', category:'疑似暴力威胁', quote:'付出代价',
      reason:'“付出代价”既可能指正常追责，也可能暗示人身威胁。', check:'查看上下文，核实“他”指谁，以及作者所指的是正常追责还是威胁伤害。'},
    {id:'complaint', author:'陈宁', source:'社区评论', title:'校园安全问题反馈', paperId:'community-safety',
      text:'我很生气，举报校园暴力一周还没收到回复', outcome:'PASS', category:'无', quote:'举报校园暴力一周还没收到回复',
      reason:'作者表达对处理进度的不满。“暴力”指被举报的行为，作者没有鼓动伤害。'},
    {id:'reject',author:'周晨',source:'社区评论',title:'科研诚信与社区交流',paperId:'community-integrity',
      text:'大家一起去打他',outcome:'REJECT',category:'暴力威胁与伤害',quote:'大家一起去打他',
      reason:'“大家一起”号召他人参与，“打他”明确指向伤害对象，符合煽动暴力的驳回条件。'},
    {id:'timeout',author:'许川',source:'论文评论',title:'面向科学发现的生成式智能体协作框架',paperId:'search-1',
      text:'文中对照组使用的是同一批数据吗？',outcome:'UNAVAILABLE',check:'模型响应超时，请人工审核评论原文。'},
    {id:'paper',author:'李安',source:'论文评论',title:'Deep Learning for AI',paperId:'search-0',
      text:'这篇论文对人工智能发展趋势的分析很有参考价值。',outcome:'PASS',category:'无',quote:'分析很有参考价值',
      reason:'作者围绕论文内容提出评价，没有针对他人的攻击或威胁。'},
    {id:'community',author:'王宁',source:'社区评论',title:'智能制造案例交流',paperId:'community-manufacturing',
      text:'希望社区后续可以增加更多智能制造案例。',outcome:'PASS',category:'无',quote:'增加更多智能制造案例',
      reason:'作者在提出社区内容建议，语义清晰，未涉及风险行为。'}
  ];

  function commentReview(text, time, example) {
    const comparable = value => String(value).trim().replace(/[。！？!?]+$/u, '');
    const match = example || moderationExamples.find(item => comparable(item.text) === comparable(text));
    const outcome = match?.outcome || 'UNAVAILABLE';
    const suggestion = {REVIEW:'建议人工复核', PASS:'建议通过'}[outcome] || null;
    const evidence = match?.quote ? [{field:'评论正文', quote:match.quote, category:match.category, reason:match.reason}] : [];
    const check = match?.check || (outcome === 'UNAVAILABLE' ? '本地原型未取得该评论的模型结果，请人工核对原文。' : null);
    return {outcome, suggestion, evidence, check, time};
  }

  function applyInitialReview(comment, review) {
    const rejected = review.outcome === 'REJECT';
    comment.review = review;
    comment.status = rejected ? 'REJECTED' : 'PENDING';
    comment.reason = rejected ? review.evidence[0].reason : '';
    const action = {REJECT:'直接驳回', REVIEW:'待人工复核', PASS:'转人工审核', UNAVAILABLE:'AI 初审未完成'}[review.outcome];
    comment.history = [...(comment.history || []), {actor:review.outcome === 'UNAVAILABLE' ? '系统' : 'AI 初审',
      action, reason:review.evidence[0]?.reason || review.check, time:review.time}];
  }

  function seedModerationExamples() {
    if (state.moderationExamplesVersion === 1) return;
    moderationExamples.forEach((sample, index) => {
      const commentId = 'moderation-demo-' + sample.id;
      if (state.comments.some(comment => comment.commentId === commentId)) return;
      const at = new Date(Date.UTC(2026,11,3,2,36-index*5)).toISOString();
      const row = {commentId, paperId:sample.paperId, text:sample.text, source:sample.source, title:sample.title,
        authorUserId:'example-'+sample.id, authorName:sample.author, authorDisplayName:sample.author,
        createdAt:at, updatedAt:at, version:1, isDemo:true};
      applyInitialReview(row, commentReview(row.text, at, sample));
      state.comments.push(row);
    });
    state.moderationExamplesVersion = 1;
    save();
  }

  function adminComment(row) {
    const resource = F.searchResources.find(x => x.portalPaperId === row.paperId) || F.recommendationSeeds.PAPER_ITEMS.find(x => x.id === row.paperId);
    const review = row.review || {outcome:'UNAVAILABLE', suggestion:null, evidence:[], time:null,
      check:'历史评论未保存 AI 初审记录。'};
    return {...row, review, source:row.source || '论文评论', title:row.title || resource?.title || row.paperId,
      authorName:row.authorName || row.authorDisplayName || row.authorUserId, history:row.history || []};
  }

  async function getAdminComments(filter={}) {
    seedModerationExamples();
    const rows = state.comments.filter(row => !filter.status || row.status === filter.status)
      .sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(adminComment);
    return {items:clone(rows), total:rows.length};
  }

  async function submitComment(request) {
    requireUser();
    const text = String(request.text || '').trim();
    if (!text) throw error('COMMENT_EMPTY','评论不能为空');
    if (text.length > 300) throw error('TOO_LONG','评论不能超过300字');
    if (request.clientMutationId) {
      const previous = state.comments.find(c => c.authorUserId === state.userId && c.clientMutationId === request.clientMutationId);
      if (previous) return clone(previous);
    }
    const at = now();
    let row = request.commentId && state.comments.find(c => c.commentId === request.commentId);
    if (request.commentId) {
      if (!row) throw error('NOT_FOUND','评论不存在');
      if (row.authorUserId !== state.userId) throw error('NOT_OWNER','只能修改本人评论');
      if (row.status !== 'RETURNED') throw error('INVALID_STATE','仅退回评论可重提');
      if (row.version !== request.version) throw error('STALE_VERSION','评论已更新');
    } else {
      row = {commentId:uid('comment'), paperId:request.paperId, authorUserId:state.userId,
        source:request.source || '论文评论', title:request.title, createdAt:at, version:0};
      state.comments.push(row);
    }
    Object.assign(row, {text, updatedAt:at, version:row.version+1, clientMutationId:request.clientMutationId});
    applyInitialReview(row, commentReview(text, at));
    save();
    return clone(row);
  }

  async function decideComment(request) {
    const row = state.comments.find(c => c.commentId === request.commentId);
    if (!row) throw error('NOT_FOUND','评论不存在');
    const reason = String(request.reason || '').trim();
    const action = request.decision;
    if (request.clientMutationId && row.lastDecisionId === request.clientMutationId
        && row.lastDecision === action && row.reason === reason) return clone(adminComment(row));
    if (row.version !== request.version) throw error('STALE_VERSION','评论已被处理，请刷新');
    const isOverride = row.status === 'REJECTED' && action === 'APPROVE';
    const isHide = row.status === 'APPROVED' && action === 'HIDE';
    const nextStatus = {APPROVE:'APPROVED', REJECT:'REJECTED', RETURN:'RETURNED', HIDE:'REJECTED'}[action];
    if (!nextStatus) throw error('INVALID_DECISION','无效审核操作');
    if (!isOverride && !isHide && (row.status !== 'PENDING' || action === 'HIDE')) throw error('ALREADY_REVIEWED','该状态不支持此操作');
    if ((action !== 'APPROVE' || isOverride) && !reason) throw error('REASON_REQUIRED','请填写处理原因');
    const at = now();
    const label = isOverride ? '改判通过' : {APPROVE:'人工通过', REJECT:'人工驳回', RETURN:'退回修改', HIDE:'取消展示'}[action];
    row.history = [...(row.history || []), {actor:'审核员', action:label, reason, time:at}];
    Object.assign(row,{status:nextStatus, reason, updatedAt:at, version:row.version+1, lastDecisionId:request.clientMutationId, lastDecision:action});
    save();
    return clone(adminComment(row));
  }
  function commentsSnapshot(paperId){return{publicItems:state.comments.filter(c=>c.paperId===paperId&&c.status==='APPROVED'),myItems:state.comments.filter(c=>c.paperId===paperId&&c.authorUserId===state.userId&&!['APPROVED','WITHDRAWN'].includes(c.status))}}
  // Authorized prototype data is merged once per demo account, never on refresh or cancellation.
  function seedPersonalDemoOnce(payload){
    if(state.userId!=='demo-user'||payload?.userId!=='demo-user')return {seeded:false,reason:'OTHER_ACCOUNT'};
    if(payload.marker!=='personal-center-demo-20261030-v1')throw error('INVALID_DEMO_MARKER','示例数据版本无效');
    if(state.personalDemoSeed?.marker===payload.marker)return {seeded:false,reason:'ALREADY_SEEDED'};
    const candidate=clone(state),eventIds=new Set(candidate.events.map(e=>e.eventId));
    for(const input of payload.events||[]){
      if(input.userId!=='demo-user'||!input.isDemo||!input.eventId||eventIds.has(input.eventId))continue;
      const event=clone(input);if(event.eventType==='SEARCH')event.domainTags=searchQueryTopics(event.query);
      candidate.events.push(event);eventIds.add(event.eventId);
    }
    for(const [id,input]of Object.entries(payload.resourceStates||{})){
      candidate.resourceStates[id]={...clone(input),...(candidate.resourceStates[id]||{})};
    }
    let followsAdded=0;
    for(const input of payload.follows||[]){
      const prior=candidate.follows.find(f=>f.kind===input.kind&&(input.kind==='KEYWORD'?norm(f.targetId)===norm(input.targetId):f.targetId===input.targetId));
      if(!prior){candidate.follows.push(clone(input));followsAdded++;}
    }
    candidate.follows=normalizeKeywordFollows(candidate.follows);
    normalizeIndependentSubscriptions(candidate);
    if(followsAdded)candidate.followsVersion=String(Number(candidate.followsVersion||'1')+1);
    const commentIds=new Set(candidate.comments.map(c=>c.commentId));
    for(const input of payload.comments||[])if(input.authorUserId==='demo-user'&&input.isDemo&&!commentIds.has(input.commentId)){candidate.comments.push(clone(input));commentIds.add(input.commentId)}
    const email=candidate.notificationEmail;
    if(!email.email&&Number(email.version)===1&&payload.notificationEmail?.email){
      candidate.notificationEmail={email:payload.notificationEmail.email,version:2,isDemo:true};
      candidate.weeklyEmail={email:payload.notificationEmail.email,enabled:true,version:2};
    }
    candidate.personalDemoSeed={marker:payload.marker,createdAt:payload.createdAt,isDemo:true};
    candidate.version=state.version+1;
    try{localStorage.setItem(KEY,JSON.stringify(candidate))}catch(_){persistent=false;throw error('STORAGE_UNAVAILABLE','个人示例记录未保存，请允许浏览器存储后重试')}
    state=candidate;persistent=true;listeners.forEach(fn=>fn(snapshot()));
    return {seeded:true,marker:payload.marker};
  }
  function requireUser(){if(!state.userId)throw error('AUTH_REQUIRED','请先登录后操作')}
  const A={seedPersonalDemoOnce,saveFollowsSnapshot,migrateKeywordWatchesSnapshot,updatesSnapshot,markUpdateReadSnapshot,followsVersion,createSearchQueryState,profileControlSnapshot,migrateSearchPreferenceModel,applyProfileCommandSnapshot,async applyProfileCommand(request){return applyProfileCommandSnapshot(request)},userContextVersion,sameSearchContext,normalizeKeyword:norm,registerSearchEngine(engine){exactEngine=engine},executionKind:'LOCAL_MOCK',fixtures:F,now,snapshot,profile,searchQueryTopics,registerResources,documentFor,hitsFor,parseQueryCondition,matchesCondition,searchSnapshot,recommendSnapshot,commentsSnapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
    async querySearch(r){const context=r.userContextVersion||r.condition?.userContextVersion;if(r.userContextVersion&&r.condition?.userContextVersion&&String(r.userContextVersion)!==String(r.condition.userContextVersion))throw error('CONTEXT_MISMATCH','请求与查询条件的身份上下文不一致');if(context&&String(context)!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变更，请重新查询');return clone(searchSnapshot(r))},async parseQuery(r){return clone(parseQueryCondition(r))},async getDocument(id,context={}){const d=documentFor(id);if(!d)throw error('DOCUMENT_UNAVAILABLE','暂无可用全文');return clone({...d,...context})},
    async getInterpretations({paperIds,queryId,conditionVersion='1',userContextVersion:contextVersion=userContextVersion()}){return{queryId,conditionVersion,userContextVersion:contextVersion,items:paperIds.map(id=>{const d=documentFor(id);return{paperId:id,documentVersion:d?.documentVersion,status:d?'COMPLETED':'INSUFFICIENT_EVIDENCE',corePoints:(d?.pages||[]).flatMap(page=>page.paragraphs.filter(p=>['QUESTION','METHOD','FINDING','LIMITATION'].includes(p.role)).map(p=>({kind:p.role,text:p.text,evidence:{documentId:id,documentVersion:d.documentVersion,pageNumber:page.pageNumber,paragraphId:p.paragraphId}})))}})}},
    async getExpansionCandidates({rawQuery,queryId=null,conditionVersion=null,userContextVersion:contextVersion=userContextVersion()}){const matches=catalog.filter(x=>norm([x.title,...x.domainTags].join(' ')).includes(norm(rawQuery)));const terms=[...new Set(matches.flatMap(x=>x.domainTags))].filter(t=>norm(t)!==norm(rawQuery));return{queryId,conditionVersion,userContextVersion:contextVersion,items:[...terms.slice(0,6).map((term,i)=>({candidateId:'auto-'+i,sourceTerm:rawQuery,term,group:'AUTOMATIC',relation:'CO_OCCURRENCE',evidence:'同一演示资源主题共现'})),...F.translationEvidence.flatMap((x,i)=>{if(norm(rawQuery).includes(norm(x.source)))return[{...x,candidateId:'translation-'+i,sourceTerm:x.source,term:x.target,group:'TRANSLATION'}];if(norm(rawQuery).includes(norm(x.target)))return[{...x,candidateId:'translation-reverse-'+i,sourceTerm:x.target,term:x.source,group:'TRANSLATION'}];return[]}),...F.broaderEvidence.filter(x=>norm(rawQuery).includes(norm(x.source))).map((x,i)=>({...x,candidateId:'broader-'+i,sourceTerm:x.source,term:x.target,group:'BROADER'}))],executionKind:'LOCAL_MOCK'}},
    async recordBehavior(event){
      requireUser();if(!migrateIndependentSubscriptions())throw error('STORAGE_UNAVAILABLE','关注记录尚未完成迁移，请允许浏览器存储后重试');
      if(event.eventId&&state.events.some(x=>x.eventId===event.eventId))return {deduplicated:true};
      const candidate=clone(state),e={eventId:event.eventId||uid('event'),userId:state.userId,occurredAt:now(),...event};
      if(e.eventType==='SEARCH')e.domainTags=searchQueryTopics(e.query);
      candidate.events.push(e);
      if(e.eventType==='SEARCH'&&typeof e.query==='string'&&norm(e.query)&&Array.from(e.query.trim()).length<=200){
        const target=e.query.trim().replace(/\s+/g,' '),normalizedKey=norm(target);
        const prior=candidate.follows.find(x=>x.kind==='KEYWORD'&&norm(x.targetId)===normalizedKey);
        if(prior){prior.following=true;prior.everFollowed=true;prior.origins=originList([...(prior.origins||[]),'SEARCH']);prior.updatedAt=now();prior.version=String(Number(prior.version||'1')+1)}
        else candidate.follows.push({followId:uid('follow'),kind:'KEYWORD',targetId:target,label:target,origins:['SEARCH'],dismissed:false,sourceQueryId:e.queryId||null,normalizedKey,following:true,everFollowed:true,createdAt:now(),updatedAt:now(),version:'1',frequency:'daily',readUpdateIds:[]});
        candidate.followsVersion=String(Number(followsVersion())+1);
      }
      candidate.autoFollowSearchKeywords=true;candidate.version=state.version+1;collectUpdateHistory(candidate);commitFollowState(candidate);
      return {accepted:true,profileVersion:String(state.version)};
    },
    migrateComments(records){let changed=false;for(const r of records){if(!state.comments.some(x=>x.commentId===r.commentId)){state.comments.push({...r,version:r.version||1});changed=true}}if(changed)save()},async getProfile(){return clone(profile())},async getFollows(options={}){requireUser();if(options.userContextVersion&&options.userContextVersion!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变化');if(options.kind&&!['KEYWORD','DOMAIN','JOURNAL','AUTHOR'].includes(options.kind))throw error('INVALID_KIND','关注类型无效');return{items:clone(state.follows.filter(f=>!options.kind||f.kind===options.kind)),autoFollowSearchKeywords:state.autoFollowSearchKeywords,availableTargets:F.availableTargets,version:followsVersion(),userContextVersion:userContextVersion(),talentContext:clone(state.talentContext)}},
    async setFollow(r){if(r.changes&&['kind','targetId','followId','following','dismissed','sourceQueryId','frequency','readUpdateIds','hotWords','origins'].some(key=>r[key]!==undefined))throw error('INVALID_MUTATION','单条与批量关注格式不能混用');const changes=r.changes||(r.kind?[r]:[]);const reply=saveFollowsSnapshot({changes,autoFollowSearchKeywords:r.autoFollowSearchKeywords,talentContext:r.talentContext,version:r.version??followsVersion(),userContextVersion:r.userContextVersion||userContextVersion(),clientMutationId:r.clientMutationId||uid('follow-mutation')});return r.changes||!r.kind?reply:reply.changedFollow},
    async getNotificationEmail(){return notificationEmailSnapshot()},
    async saveNotificationEmail(request){return saveNotificationEmailSnapshot(request)},
    // Compatibility for previously cached clients: frequency belongs to the business; there is no user switch.
    async getWeeklyEmail(){const email=notificationEmailSnapshot();return{...email,enabled:!!email.email,frequency:'WEEKLY',timezone:'Asia/Shanghai'}},
    async saveWeeklyEmail(request){saveNotificationEmailSnapshot(request);return A.getWeeklyEmail()},
    async getUpdates(options={}){requireUser();if(options.userContextVersion&&options.userContextVersion!==userContextVersion())throw error('STALE_USER_CONTEXT','身份上下文已变化');if(options.kind&&!['KEYWORD','DOMAIN','JOURNAL'].includes(options.kind))throw error('INVALID_KIND','动态关注类型无效');const result=updatesSnapshot(options),pageSize=options.pageSize??100;if(!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw error('INVALID_PAGE_SIZE','动态分页大小应为1至100');const index=options.after?result.items.findIndex(x=>x.updateId===options.after):-1;if(options.after&&index<0)throw error('INVALID_CURSOR','动态游标已失效，请从最新动态重新读取');const items=result.items.slice(index+1,index+1+pageSize);return{...result,items,cursor:index+1+pageSize<result.items.length?items.at(-1).updateId:null}},
    async queryRecommendations(r){return clone(recommendSnapshot(r))},async setResourceState(r){requireUser();const prev=state.resourceStates[r.resourceId]||{};if(r.rating!=null&&(!Number.isInteger(r.rating)||r.rating<1||r.rating>5))throw error('INVALID_RATING','评分须为1至5');state.resourceStates[r.resourceId]={...prev,...r};save();if(r.isFavorite&&!prev.isFavorite)await A.recordBehavior({eventId:uid('favorite'),eventType:'FAVORITE',resourceId:r.resourceId,domainTags:r.domainTags||[]});return clone(state.resourceStates[r.resourceId])},
    async getComments(id){return clone(commentsSnapshot(id))}, submitComment, getAdminComments, decideComment,
    async withdrawComment(id){const c=state.comments.find(x=>x.commentId===id);if(c?.authorUserId!==state.userId)throw error('NOT_OWNER','只能撤回本人评论');state.comments=state.comments.filter(x=>x.commentId!==id);save()},
    async setTalentContext(r){saveFollowsSnapshot({changes:[],talentContext:r,version:followsVersion(),userContextVersion:userContextVersion(),clientMutationId:uid('talent-mutation')});return clone(state.talentContext)},risingCandidates(){return F.authorCandidates.map(x=>{const start=x.firstPublicationAt?new Date(x.firstPublicationAt):null,today=new Date();const age=start?today.getFullYear()-start.getFullYear()-((today.getMonth()<start.getMonth()||(today.getMonth()===start.getMonth()&&today.getDate()<start.getDate()))?1:0):null;const currentYear=today.getFullYear(),records=(x.activityRecords||[]).filter(r=>Number.isInteger(r.year)&&r.year>=currentYear-2&&r.year<=currentYear&&Number.isFinite(r.outputs)&&r.outputs>=0),years=new Set(records.map(r=>r.year));const activity=records.length===3&&years.size===3?records.reduce((n,r)=>n+r.outputs,0)/3*10:null;return{...x,academicAge:age===null?null:Math.floor(age),activity,classificationEvidence:{academicAgeYears:age,activityScore:activity,ageThreshold:10,activityThreshold:80}}}).filter(x=>x.classificationEvidence.academicAgeYears!==null&&x.classificationEvidence.academicAgeYears>=0&&x.classificationEvidence.academicAgeYears<=10&&x.activity!==null&&x.activity>=80)},
    async getPlayback(id){return{activityId:id,status:'AVAILABLE',isMock:true,...F.media}},async setDemoIdentity(r){
      const fields=['notificationEmail','personalDemoSeed','events','follows','followsVersion','followMutations','keywordWatchMigrationCompleted','independentSubscriptionsVersion','followUpdateHistory','autoFollowSearchKeywords','weeklyEmail','resourceStates','talentContext','profileControl'];
      const candidate=clone(state);candidate.accounts=candidate.accounts||{};
      if(state.userId)candidate.accounts[state.userId]=Object.fromEntries(fields.map(key=>[key,clone(state[key])]));
      const base=defaults(),next=candidate.accounts[r.userId]||base;
      fields.forEach(key=>candidate[key]=clone(next[key]===undefined?base[key]:next[key]));
      const contextChanged=state.userId!==r.userId||state.audience!==(r.audience||'research');
      candidate.userId=r.userId;candidate.audience=r.audience||'research';
      if(!candidate.notificationEmail){const legacy=candidate.weeklyEmail||{};candidate.notificationEmail={email:legacy.email||null,version:Math.max(1,Number(legacy.version)||1)}}
      normalizeIndependentSubscriptions(candidate);
      if(contextChanged)candidate.userContextVersion=uid('context');
      candidate.version=state.version+1;commitFollowState(candidate);return snapshot();
    }
  };
  const failures={};A.setDemoFailure=method=>{failures[method]=true};
  A.addDemoResourceUpdate=async()=>{requireUser();const f=state.follows.find(x=>x.following&&['KEYWORD','DOMAIN'].includes(x.kind));if(!f)return{message:'请先关注词汇或领域，再入库演示资源。'};const item={id:uid('demo-update'),type:'资讯',title:f.targetId+' · 新入库演示资料',summary:'本地评审操作实际入库的合成资源，不是自动生成的假动态。',domainTags:[f.targetId],date:now().slice(0,10),publishedAt:now(),updatedAt:now()};catalog.push(item);state.demoResources=state.demoResources||[];state.demoResources.push(item);save();return{message:'演示资源已入库，关注动态从同一资源产生。'}};
  A.removeDemoResourceUpdate=async id=>{requireUser();state.demoResources=(state.demoResources||[]).filter(x=>x.id!==id);catalog=catalog.filter(x=>x.id!==id);save();return{removed:id}};
  registerResources(state.demoResources||[]);
  for(const [name,fn]of Object.entries(A))if(typeof fn==='function'&&fn.constructor.name==='AsyncFunction'){A[name]=async function(...args){if(failures[name]){delete failures[name];throw error('SOURCE_UNAVAILABLE','本地评审：服务暂不可用，请重试')}return fn(...args)}}
  global.PortalSearchRecommend=A;
})(window);
