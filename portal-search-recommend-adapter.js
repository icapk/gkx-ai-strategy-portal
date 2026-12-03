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
  // Static prototype rules. Each finding quotes the submitted comment and explains the disposition.
  const moderationExamples = [
    {id:'review', author:'林悦', source:'社区评论', title:'科研诚信与社区交流', paperId:'community-integrity',
      text:'他会为这件事付出代价'},
    {id:'complaint', author:'陈宁', source:'社区评论', title:'校园安全问题反馈', paperId:'community-safety',
      text:'我很生气，举报校园暴力一周还没收到回复'},
    {id:'reject', author:'周晨', source:'社区评论', title:'科研诚信与社区交流', paperId:'community-integrity',
      text:'大家一起去打他'},
    {id:'timeout', author:'许川', source:'论文评论', title:'面向科学发现的生成式智能体协作框架', paperId:'search-1',
      text:'文中对照组使用的是同一批数据吗？'},
    {id:'paper', author:'李安', source:'论文评论', title:'Deep Learning for AI', paperId:'search-0',
      text:'这篇论文对人工智能发展趋势的分析很有参考价值。'},
    {id:'community', author:'王宁', source:'社区评论', title:'智能制造案例交流', paperId:'community-manufacturing',
      text:'希望社区后续可以增加更多智能制造案例。'}
  ];

  // Only explicit conduct can reject a comment. Topic words on their own request clarification.
  const moderationRules = [
    {category:'非法', explicit:/(?:出售|兜售|收购|买卖|贩卖)(?:[^，。！？；]{0,5})(?:毒品|假证|银行卡四件套|非法枪支)|(?:加入|招募).{0,6}(?:诈骗团伙|暴恐组织)|(?:号召|鼓动|组织|一起).{0,5}(?:暴力颠覆|暴力分裂)/, hints:/毒品|假证|诈骗|反动|颠覆|极端组织/, reason:'原文招揽违法交易、犯罪活动或暴力政治活动。'},
    {category:'有害', explicit:/(?:大家|一起|组团|带人|都给我|跟我|咱们).{0,7}(?:去打[他她人]|围殴|打死|打残|伤害|殴打)|(?:你|他|她).{0,3}(?:去死吧|快去自杀)|(?:我会|我要|我一定要)(?:打死|杀了|伤害|打残)[你他她]/, hints:/暴力|暴恐|围殴|伤害|报复|暴打/, reason:'原文明确号召或威胁实施人身伤害。'},
    {category:'淫秽', explicit:/(?:出售|售卖|提供|传播|分享|发给你|私聊.{0,4}(?:发|看|买)|加我.{0,4}(?:看|领)).{0,9}(?:色情|色情网|成人色情|淫秽|裸聊服务)|(?:色情|淫秽)(?:视频|图片|资源|内容).{0,8}(?:出售|私聊|加我|领取)/, hints:/淫秽|色情|裸聊/, reason:'原文主动招揽或传播淫秽色情内容。'},
    {category:'胁迫', explicit:/(?:不(?:给钱|转账|答应|照做|交钱|删帖|撤诉).{0,12}(?:就|否则)|否则我就).{0,10}(?:曝光|公开|伤害|打断|打死|杀|泄露|砸|弄死|找人打)|(?:必须|立刻|马上).{0,5}(?:给钱|转账).{0,7}(?:否则|不然).{0,5}(?:曝光|公开|打|杀)/, hints:/付出代价|走着瞧|等着瞧|有你好看|威胁|胁迫|勒索/, reason:'原文以伤害或曝光等后果为条件，强迫对方服从。'},
    {category:'骚扰', explicit:/(?:大家|一起|每天|轮流|不停|继续|反复).{0,10}(?:骚扰|刷屏辱骂|轰炸.{0,5}(?:手机|电话|私信)|堵[他她你]|打爆.{0,5}电话)|(?:号召|组织).{0,8}(?:私信辱骂|围攻|骚扰)/, hints:/骚扰|辱骂|网暴|纠缠/, reason:'原文明示持续纠缠、定向骚扰或号召他人围攻。'},
    {category:'诽谤', explicit:/(?:编[个造]|捏造|造谣|凭空捏造|瞎编).{0,16}(?:[他她某]|作者|教授|老师).{0,12}(?:贪污|受贿|偷钱|犯罪|抄袭|学术造假|诈骗)|(?:明知|明明).{0,10}(?:没|没有).{0,12}(?:也要|偏要).{0,10}诬陷/, hints:/造谣|诬陷|诽谤|受贿|贪污|抄袭|造假/, reason:'原文明确要捏造具体事实攻击他人。'},
    {category:'侵害他人隐私', explicit:/(?:曝光|公开|公布|泄露|散布|贴出|发出|晒出|人肉).{0,10}(?:[他她]|别人|对方|作者|老师|同学|个人).{0,8}(?:住址|家庭地址|身份证|病历|手机号|电话号码|隐私照)|(?:把|将).{0,5}(?:[她他]|别人|对方|作者|老师|同学).{0,4}(?:家庭住址|家庭地址|身份证号|个人病历|手机号|隐私照).{0,5}(?:公布|公开|曝光|泄露|发到群里|贴出来)|(?:[他她]的|对方的)(?:手机号|身份证号|家庭住址)(?:是|为|：|:).{4,}/, hints:/隐私|身份证|住址|手机号|电话号|人肉/, reason:'原文主动披露或号召公开他人可识别的私密资料。'},
    {category:'诋毁他人名誉或商誉', explicit:/(?:造谣|抹黑|编[造个]|捏造|恶意造谣|散布假消息).{0,18}(?:公司|品牌|企业|商家|产品|店铺|店).{0,14}(?:倒闭|破产|有毒|假货|骗人|黑店|抹黑|名声|商誉)|(?:毁掉|搞臭|搞垮|败坏|毁了|抹黑).{0,13}(?:名声|名誉|声誉|商誉)|(?:恶意|编造事实).{0,5}抹黑.{0,10}(?:品牌|公司|企业|商家)/, hints:/商誉|名誉|声誉|黑店|假货|抹黑/, reason:'原文明示蓄意损害他人名誉或商家信誉。'},
    {category:'种族歧视', explicit:/(?:[某该这那]个?(?:族群|民族|种族)|[黑白]人|某族人).{0,9}(?:天生低等|低人一等|都该滚|不配|低等|该被赶走)|(?:驱逐|排斥|赶走|禁止雇用|不招收|拒绝服务).{0,8}(?:某(?:个)?(?:种族|族群|民族)|[黑白]人|某族人)/, hints:/种族|族群|歧视|某族|族人/, reason:'原文以种族或族群身份贬低、排斥他人。'}
  ];
  const protectiveSpeech = /(?:举报|投诉|制止|抵制|禁止|严禁|防范|谴责|反对|请勿|不要|不应该|拒绝|报警|呼吁停止|被威胁|被骚扰|遭到|被人威胁|有人威胁我|不应当|不会|不允许|不赞成|不该|不能|不打算|不可以|绝不|并未|不得)/;
  const feedbackSpeech = /(?:请问|请教|建议.{1,}|希望.{1,}|请.{0,4}(?:补充|说明|解释)|很有参考价值|数据来源|对照组|样本量|研究方法|请核实|能否.{1,}|(?:论文|实验|研究|结论|数据).{0,20}(?:依据|证据|可靠吗|是否|使用的是|怎么|为什么|说服力)|(?:谢谢|感谢).{0,8}(?:作者|分享|解答)|(?:服务|体验|办理进度|回复速度|加载速度|处理进度).{0,12}(?:太差|很差|糟糕|太慢|不满意|慢|失望)|(?:我|感觉|让人).{0,4}(?:失望|沮丧|不满|生气)|(?:别|不要)自责|找.{0,8}(?:信任|可信).{0,8}(?:倾诉|求助|聊聊))/;
  const unverifiedFacts = /(?:尚未|有待|未经|没(?:有)?|需要|无法|还未)(?:核实|证实|确认)|(?:真假|真伪)(?:未明|不明|待核)/;
  const uncertainSpeech = /(?:是不是|是否|真的吗|听说|据说|疑似|怀疑|好像|有人说|有人发)/;

  function redactExcerpt(value) {
    // A private address cannot reliably be delimited by punctuation. Keep only an actual field label.
    const field = value.match(/家庭住址|家庭地址|详细地址|住址|住在|居住地|身份证(?:号码?)?|证件(?:号码?)?|个人病历|病历|手机号(?:码)?|电话号码|家庭电话|私人邮箱|隐私照/);
    if (field && /(?:是|为|在|[:：]|号码|\d|[省市区县路街巷村号栋室])/u.test(value.slice(field.index + field[0].length))) return field[0];
    return value
      .replace(/\d{17}[\dXx]|(?<!\d)(?:\+?86[-\s]?)?1[3-9]\d[-\s]?\d{4}[-\s]?\d{4}(?!\d)|(?<!\d)0\d{2,3}-?\d{7,8}(?!\d)/g, '〔已脱敏〕')
      .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '〔已脱敏〕')
      .replace(/[\u4e00-\u9fff]{2,}(?:路|街|巷|村)\s*\d+号(?:[^，。；！？\s]{0,12}(?:室|栋|楼))?/g, '〔已脱敏〕');
  }

  function commentReview(text, time) {
    const make = (outcome, evidence, check = null) => ({
      outcome, suggestion:{PASS:'建议通过', REVIEW:'需要人工复核'}[outcome] || null, evidence, check, time
    });
    const evidence = (part, category, reason) => ({field:'评论正文', quote:redactExcerpt(part).slice(0,72), category, reason});
    const clauses = String(text || '').split(/(?<=[。！？；!?;])|但(?:是)?|不过|[，,](?=(?:我(?:要|就|会|打算)|大家|不如|我们|加我|一起|出售|兜售|公布|曝光|造谣|骚扰))/).filter(part => part.trim());
    const violations = [];
    const doubts = [];
    const benign = [];
    for (const clause of clauses) {
      const reported = protectiveSpeech.test(clause);
      const uncertain = uncertainSpeech.test(clause);
      const explicit = moderationRules.flatMap(rule => {
        const found = clause.match(rule.explicit);
        if (!found) return [];
        const before = clause.slice(0, found.index);
        const after = clause.slice(found.index + found[0].length);
        const framed = protectiveSpeech.test(before) || /(?:是在|属于)?(?:举报|投诉|劝阻|制止|应被谴责)/.test(after) || /[“「][^”」]*$/.test(before);
        return [{rule, quote:found[0], framed}];
      });
      const sign = moderationRules.find(rule => rule.hints.test(clause));
      const direct = explicit.filter(item => !item.framed);
      if (direct.length && !uncertain) {
        for (const {rule, quote} of direct) violations.push(evidence(quote, rule.category, rule.reason));
      } else if (explicit.length && (!reported || /(?:我要|我支持|我也要|支持他们|一起去|请照做)/.test(clause.replace(/[“「][^”」]*[”」]/g,'')))) {
        doubts.push(evidence(clause, (explicit[0].rule.category), '涉及风险行为，需要结合上下文核实其引述方式和作者立场。'));
      } else if (reported && sign && unverifiedFacts.test(clause)) {
        doubts.push(evidence(clause, sign.category, '作者在举报或引用一项尚待核实的指控，需要确认事实依据。'));
      } else if (reported) {
        benign.push(evidence(clause, '无', '作者在举报、否定或劝阻相关行为，未表达实施或鼓动该行为的意图。'));
      } else if (sign) {
        const reason = clause.includes('付出代价') ? '“付出代价”既可能指正常追责，也可能暗示人身威胁。' : '有风险线索，尚无法确认作者意图、事实依据或行为指向。';
        doubts.push(evidence(clause.match(sign.hints)[0], sign.category, reason));
      } else if (feedbackSpeech.test(clause)) {
        benign.push(evidence(clause, '无', '作者围绕服务、数据或研究内容提出建议、评价或询问。'));
      } else if (clause.trim()) {
        doubts.push(evidence(clause, '语义待核实', '仅凭这段表达无法确认所指对象及作者意图。'));
      }
    }
    if (violations.length) return make('REJECT', violations);
    if (doubts.length) {
      const check = String(text).includes('付出代价') ? '查看上下文，核实“他”指谁，以及作者所指的是正常追责还是威胁伤害。'
        : '核对评论针对谁、作者是否在引用或举报，以及所述行为是否有事实依据。';
      return make('REVIEW', doubts, check);
    }
    return benign.length ? make('PASS', benign) : make('REVIEW', [evidence('', '语义待核实', '缺少可判断的正文内容。')], '请核对原始评论及关联内容。');
  }

  function applyInitialReview(comment, review) {
    const rejected = review.outcome === 'REJECT';
    comment.review = review;
    comment.status = rejected ? 'REJECTED' : 'PENDING';
    comment.reason = rejected ? review.evidence[0].reason : '';
    const action = {REJECT:'直接驳回', REVIEW:'需要人工复核', PASS:'建议通过'}[review.outcome];
    comment.history = [...(comment.history || []), {actor:'AI 初审（原型演示）', action, reason:review.evidence[0].reason, time:review.time}];
  }

  function ensureModerationData() {
    const seedNeeded = state.moderationExamplesVersion !== 2;
    let changed = false;
    if (seedNeeded) {
      moderationExamples.forEach((sample, index) => {
        const commentId = 'moderation-demo-' + sample.id;
        if (state.comments.some(comment => comment.commentId === commentId)) return;
        const at = new Date(Date.UTC(2026,11,3,2,36-index*5)).toISOString();
        const row = {commentId, paperId:sample.paperId, text:sample.text, source:sample.source, title:sample.title,
          authorUserId:'example-'+sample.id, authorName:sample.author, authorDisplayName:sample.author,
          createdAt:at, updatedAt:at, version:1, isDemo:true};
        applyInitialReview(row, commentReview(row.text, at));
        state.comments.push(row);
      });
      state.moderationExamplesVersion = 2;
      changed = true;
    }

    for (const row of state.comments) {
      const review = row.review;
      if (review && ['PASS','REJECT','REVIEW'].includes(review.outcome) && review.evidence?.length) {
        if (review.outcome === 'REVIEW' && review.suggestion !== '需要人工复核') {
          review.suggestion = '需要人工复核';
          changed = true;
        }
        continue;
      }
      // Re-evaluate today without inventing past model results or replacing human audit history.
      const at = now();
      row.review = commentReview(row.text, at);
      if (row.status === 'PENDING' && row.review.outcome === 'REJECT') {
        row.status = 'REJECTED';
        row.reason = row.review.evidence[0].reason;
        row.updatedAt = at;
        row.version = Number(row.version || 0) + 1;
      }
      row.history = [...(row.history || []), {actor:'原型规则', action:'按当前规则复评', reason:row.review.evidence[0].reason, time:at}];
      changed = true;
    }
    if (changed) save();
  }

  function adminComment(row) {
    const resource = F.searchResources.find(x => x.portalPaperId === row.paperId) || F.recommendationSeeds.PAPER_ITEMS.find(x => x.id === row.paperId);
    return {...row, source:row.source || '论文评论', title:row.title || resource?.title || row.paperId,
      authorName:row.authorName || row.authorDisplayName || row.authorUserId, history:row.history || []};
  }

  async function getAdminComments(filter={}) {
    ensureModerationData();
    const rows = state.comments.filter(row => !filter.status || row.status === filter.status)
      .sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(adminComment);
    return {items:clone(rows), total:rows.length};
  }

  function getModerationNotifications() {
    ensureModerationData();
    return state.comments.filter(row => row.status === 'PENDING').map(row => {
      const id = 'comment-review:' + row.commentId + ':' + row.version;
      return {id, commentId:row.commentId, title:'评论待审核 · ' + row.review.suggestion, summary:redactExcerpt(row.text || '').slice(0,72),
        createdAt:row.review.time || row.createdAt, read:row.readModerationNotice === id};
    }).sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function readModerationNotifications(ids) {
    const selected = new Set(ids || []);
    let changed = false;
    for (const notification of getModerationNotifications()) {
      if (notification.read || !selected.has(notification.id)) continue;
      const row = state.comments.find(item => item.commentId === notification.commentId);
      row.readModerationNotice = notification.id;
      changed = true;
    }
    if (changed) save();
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
    ensureModerationData();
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
    async getComments(id){ensureModerationData();return clone(commentsSnapshot(id))}, submitComment, getAdminComments, decideComment, getModerationNotifications, readModerationNotifications,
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
