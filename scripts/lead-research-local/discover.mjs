import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { promisify } from "node:util";

const require=createRequire(new URL("../../firebase/functions/package.json",import.meta.url));
const {initializeApp}=require("firebase-admin/app");
const {FieldValue,getFirestore}=require("firebase-admin/firestore");
const exec=promisify(execFile);
const [dir,taskId]=process.argv.slice(2);
if(!dir || !/^[a-f0-9-]{36}$/i.test(taskId ?? "")) throw new Error("Provide an evidence folder and the Paperclip task UUID.");
const target=30;
const model="gemini-4-hydrogen-low";
const eu=new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
const domain=value=>{
  if(typeof value!=="string" || !value) return null;
  try {
    const host=new URL(value.includes("://") ? value : "https://"+value).hostname.toLowerCase().replace(/^www\./,"");
    return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && /[a-z]/.test(host.split(".").at(-1)) ? host : null;
  } catch { return null; }
};
const publicSameShop=(value,host)=>{
  try {
    const url=new URL(value);
    return url.protocol==="https:" && !url.username && !url.password && !url.port && domain(url.href)===host;
  } catch {return false;}
};
const put=(basename,data)=>writeFile(join(dir,basename),JSON.stringify(data,null,2),{mode:0o600});
const get=async basename=>{
  try{return JSON.parse(await readFile(join(dir,basename),"utf8"));}
  catch(error){if(error.code==="ENOENT") return null;throw error;}
};
initializeApp({projectId:"rapex-99a2c"});
const db=getFirestore();
const task=db.collection("rapex_lead_discovery_runs").doc(taskId);
const registry=db.collection("rapex_lead_discovery_domains");
const loadDate=Date.now();
let expected=await get("excluded.json");
if(!expected){
  const [leads,caches,merchants,discovered]=await Promise.all([
    db.collection("rapex_leads").select("domain").get(),
    db.collectionGroup("lead_cache").select("lead.domain","lead.shopifyDomain").get(),
    db.collection("merchants").select("shop").get(),
    registry.select("domain","shopifyDomain","taskId").get(),
  ]);
  const keys=[];
  for(const row of leads.docs) keys.push(row.get("domain"),row.id);
  for(const row of caches.docs){
    // Evidence from this task's own earlier round is recoverable on retry.
    if(row.ref.parent.parent.id.startsWith("discovery-"+taskId.slice(0,8)+"-")) continue;
    keys.push(row.get("lead.domain"),row.get("lead.shopifyDomain"),row.id);
  }
  for(const row of merchants.docs) keys.push(row.get("shop"),row.id);
  for(const row of discovered.docs) if(row.get("taskId")!==taskId) keys.push(row.get("domain"),row.get("shopifyDomain"),row.id);
  expected={domains:[...new Set(keys.map(domain).filter(Boolean))].sort(),
    counts:{leads:leads.size,caches:caches.size,merchants:merchants.size,registry:discovered.size}};
  await put("excluded.json",expected);
}
const excluded=new Set(expected.domains);
const seen=new Set(excluded);
const verified=new Map();
const allUsedScopes=[];
const previous=await get("final.json");
const previousLeads=new Map((previous?.leads ?? []).map(lead=>[lead.domain,lead]));
const indexedCounts=new Map();
const usage={discoveryTokens:0,assessmentTokens:0,discoveryCalls:0,assessmentCalls:0};
async function stage(round, data) {
  await task.set({taskId,model,target,stage:round,...data,updatedAt:FieldValue.serverTimestamp()},{merge:true});
}

const directory=new URL("directory.py",import.meta.url);
let pool=await get("directory.json");
if(!pool){
  const {stdout}=await exec("/usr/bin/python3",[directory.pathname],{timeout:80000,maxBuffer:3*1024*1024});
  pool=JSON.parse(stdout);
  await put("directory.json",pool);
}
const candidates=pool.filter(item=>!excluded.has(domain(item.home)) && eu.has(item.country));
if(!candidates.length) throw new Error("Public directory supplied no new candidate storefronts.");

for(let round=1;round<=5 && verified.size<target;round++){
  const proposal=candidates.slice((round-1)*76,round*76);
  const shops=[];
  for(const item of proposal){
    const host=domain(item.home);
    if(!host || seen.has(host) || !publicSameShop(item.home,host)) continue;
    seen.add(host);
    const home=new URL(item.home);home.pathname="/";home.search="";home.hash="";
    shops.push({name:item.name,home:home.href,country:item.country,category:item.category || "Spotrebný tovar",
      countryUrl:new URL("/policies/legal-notice",home).href,countryCue:null,priorContact:null});
  }
  if(!shops.length) continue;
  const scope=`discovery-${taskId.slice(0,8)}-${round}`;
  allUsedScopes.push(scope);
  await stage("verification-"+round,{verified:verified.size,candidateCount:seen.size-excluded.size,scope});
  const roundDir=join(dir,"round-"+round);
  await mkdir(roundDir,{recursive:true,mode:0o700});
  const input=join(roundDir,"shops.json");
  await writeFile(input,JSON.stringify(shops,null,2),{mode:0o600});
  let result;
  try{result=JSON.parse(await readFile(join(roundDir,"optimized.json"),"utf8"));}
  catch(error){
    if(error.code!=="ENOENT") throw error;
    const workflow=new URL("workflow.mjs",import.meta.url);
    await exec(process.execPath,[workflow.pathname,"optimized",input,roundDir,scope],
      {env:process.env,timeout:340000,maxBuffer:5*1024*1024})
      .catch(error=>{throw new Error("Local verification failed: "+String(error.stderr||error.code||"unknown").slice(0,700));});
    result=JSON.parse(await readFile(join(roundDir,"optimized.json"),"utf8"));
  }
  usage.assessmentTokens+=result.receipt.usage.total_tokens;
  usage.assessmentCalls+=result.receipt.geminiCalls;
  for(const lead of result.leads){
    if(!lead.verified || !lead.countryEvidence || lead.excludedSector || excluded.has(lead.domain) || excluded.has(lead.shopifyDomain) ||
      (lead.shopifyDomain && [...verified.values()].some(old=>old.shopifyDomain===lead.shopifyDomain))) continue;
    verified.set(lead.domain,lead);
  }
  console.log(`Round ${round}: ${shops.length} new candidates, ${verified.size} eligible.`);
}

const indexed=await get("indexed-evidence.json");
if(indexed?.length && verified.size<target){
  const directoryByDomain=new Map(pool.map(row=>[domain(row.home),row.directory]));
  const evidence=[];
  for(const item of indexed){
    const host=domain(item.home);
    if(!host || excluded.has(host) || verified.has(host) || !eu.has(item.country) || !item.countryCue ||
      ![item.home,item.countryUrl,item.priorContact,item.catalogUrl].every(url=>publicSameShop(url,host))) continue;
    const platform=publicSameShop(item.shopifyUrl,host);
    const directoryUrl=directoryByDomain.get(host);
    if(!platform && !directoryUrl) continue;
    const urls=[...new Map((item.productUrls ?? []).filter(url=>publicSameShop(url,host))
      .map(url=>[new URL(url).pathname.split("/products/")[1],url]).filter(([handle])=>handle)).values()];
    const listedCount=Number.isSafeInteger(item.listedCount) && item.listedCount>0 ? item.listedCount : null;
    const productLinks=Math.max(urls.length,Number(item.productLinks>0));
    if(!listedCount && !productLinks) continue;
    const pages=[
      {url:item.countryUrl,countryProof:item.countryCue},
      {url:item.priorContact,contact:{emails:item.emails ?? [],contactForm:item.contactForm===true,phoneLinks:[]}},
      {url:item.catalogUrl,productLinks,listedCount},
      {url:platform?item.shopifyUrl:item.catalogUrl,shopifySignal:platform?
        "Shopify na oficiálnej stránke":`Verejný Shopify adresár ${directoryUrl} a aktívny oficiálny katalóg`},
    ].map(page=>({status:"public_snapshot",...page}));
    seen.add(host);
    evidence.push({name:item.name,home:item.home,country:item.country,category:item.category,pages});
    indexedCounts.set(host,{domain:host,count:listedCount ?? productLinks,
      method:listedCount?"listed":"indexed-product-links",url:item.catalogUrl,productUrls:urls,
      directoryUrl:directoryUrl ?? null});
  }
  if(evidence.length){
    const scope=`discovery-${taskId.slice(0,8)}-indexed`;
    const roundDir=join(dir,"round-indexed");
    const input=join(roundDir,"shops.json");
    const snapshot=join(roundDir,"corpus.json");
    await mkdir(roundDir,{recursive:true,mode:0o700});
    await writeFile(input,JSON.stringify(evidence),{mode:0o600});
    await writeFile(snapshot,JSON.stringify(evidence),{mode:0o600});
    await stage("indexed-verification",{verified:verified.size,candidateCount:seen.size-excluded.size,scope});
    let result=await get("round-indexed/optimized.json");
    const savedSnapshot=await get("round-indexed/verified-corpus.json");
    if(!result || JSON.stringify(savedSnapshot)!==JSON.stringify(evidence)){
      const workflow=new URL("workflow.mjs",import.meta.url);
      await exec(process.execPath,[workflow.pathname,"optimized",input,roundDir,scope,snapshot],
        {env:process.env,timeout:180000,maxBuffer:5*1024*1024})
        .catch(error=>{throw new Error("Indexed verification failed: "+String(error.stderr||error.code||"unknown").slice(0,700));});
      result=await get("round-indexed/optimized.json");
      await put("round-indexed/verified-corpus.json",evidence);
    }
    allUsedScopes.push(scope);
    usage.assessmentTokens+=result.receipt.usage.total_tokens;
    usage.assessmentCalls+=result.receipt.geminiCalls;
    for(const lead of result.leads){
      if(lead.verified && lead.countryEvidence && !lead.excludedSector) verified.set(lead.domain,lead);
    }
  }
}

const qualified=[...verified.values()].sort((a,b)=>b.fitScore-a.fitScore || a.domain.localeCompare(b.domain));
await stage("catalog-counts",{verified:qualified.length,candidateCount:seen.size-excluded.size});
const counter=new URL("catalog-count.py",import.meta.url);
const pendingCounts=qualified.filter(lead=>!previousLeads.has(lead.domain) && !indexedCounts.has(lead.domain)).slice(0,target+12);
const countResult=pendingCounts.length ? await new Promise((resolve,reject)=>{
  const child=execFile("/usr/bin/python3",[counter.pathname],{timeout:420000,maxBuffer:4*1024*1024},(error,stdout,stderr)=>{
    if(error) reject(new Error("Catalog counting failed: "+stderr.slice(0,500))); else resolve(JSON.parse(stdout));
  });
  child.stdin.on("error",reject);
  child.stdin.end(JSON.stringify(pendingCounts));
}) : [];
const counts=new Map(indexedCounts);
for(const lead of previousLeads.values()) counts.set(lead.domain,lead.catalog);
for(const count of countResult) counts.set(count.domain,count);
for(const count of (await get("catalog-snapshots.json")) ?? []){
  if(verified.has(count.domain) && publicSameShop(count.url,count.domain) &&
    Number.isSafeInteger(count.count) && count.count>0 && ["listed","indexed-product-links"].includes(count.method)) {
    counts.set(count.domain,count);
  }
}
const rounded=n=>Math.round(n*100)/100;
const leads=qualified.filter(lead=>counts.has(lead.domain)).map(lead=>{
  const catalog=counts.get(lead.domain);
  const cost=catalog.count===null ? null : {min:rounded(catalog.count*.004),max:rounded(catalog.count*.006),
    lowerBound:!["enumerated","listed"].includes(catalog.method)};
  return {...lead,catalog,cost};
}).sort((a,b)=>Number(previousLeads.has(b.domain))-Number(previousLeads.has(a.domain)) ||
  Number(b.cost&&!b.cost.lowerBound)-Number(a.cost&&!a.cost.lowerBound) ||
  b.fitScore-a.fitScore || a.domain.localeCompare(b.domain));

const posted=[];
for (const lead of leads) {
  if(posted.length===target) break;
  const keys=[...new Set([lead.domain,lead.shopifyDomain].filter(Boolean))];
  const refs=keys.map(key=>registry.doc(key));
  const created=await db.runTransaction(async tx=>{
    const candidates=await tx.getAll(...refs,...keys.map(key=>db.collection("rapex_leads").doc(key)));
    const claimed=candidates.slice(0,refs.length), previouslyKnown=candidates.slice(refs.length).some(doc=>doc.exists);
    if(previouslyKnown || claimed.some(doc=>doc.exists && doc.get("taskId")!==taskId)) return false;
    for(const ref of refs) tx.set(ref,{domain:lead.domain,shopifyDomain:lead.shopifyDomain,taskId,
      country:lead.country,addedAt:FieldValue.serverTimestamp()});
    const resultRef=task.collection("leads").doc(lead.domain);
    tx.set(resultRef,{...lead,addedAt:FieldValue.serverTimestamp()});
    return true;
  });
  if(created) posted.push(lead);
}
const stats={target,verified:posted.length,candidateCount:seen.size-excluded.size,excludedKnownDomains:excluded.size,
  completeCatalogCounts:posted.filter(item=>item.cost && !item.cost.lowerBound).length,usage,cacheScopes:allUsedScopes,
  durationMs:Date.now()-loadDate,rateEurPer1000:[4,6]};
await stage(posted.length>=target?"complete":"partial",stats);
const summary={firestorePath:task.path,leads:posted,...stats};
await put("final.json",summary);
const euro=n=>new Intl.NumberFormat("sk-SK",{style:"currency",currency:"EUR"}).format(n);
const body=[
  `Overené nové leady: **${posted.length}/${target}**. Známe domény vo Firebase: **${excluded.size}**. Odhad je **4–6 € za 1 000 produktov** podľa predchádzajúceho merania, pred úsporou z cache.`,
  `Celkový počet verejných produktov sa podarilo zistiť pri **${stats.completeCatalogCounts}** obchodoch. Pri ostatných je symbol ≥ dolná hranica a cenový interval sa vzťahuje na tento počet položiek. Počty uvedené obchodom sú z verejných stránok katalógu a môžu sa meniť.`,
  "",
  "| Shopify obchod | Krajina | Sortiment | Verejný kontakt | Počet produktov | Odhad prvého skenu |",
  "|---|---|---|---|---:|---:|",
  ...posted.map(item=>{
    const p=item.catalog;
    const amount=p.count===null?"Neoverené":`[${item.cost.lowerBound?"≥ ":""}${p.count}](${p.url})${p.method==="listed"?" (uvádza obchod)":""}`;
    const cost=item.cost?`${item.cost.lowerBound?"Dolná hranica ":""}${euro(item.cost.min)} – ${euro(item.cost.max)}`:"Neoverený";
    return `| [${item.name}](${item.home}) | [${item.country}](${item.countryEvidence.url}) | ${item.category.replaceAll("|","/")} | [Verejný kontakt](${item.contactEvidence.url}) | ${amount} | ${cost} |`;
  }),
  "",
  `Firestore: \`${task.path}\`. Gemini: ${usage.discoveryTokens+usage.assessmentTokens} tokenov. Žiadny obchod nebol kontaktovaný.`,
].join("\n")+"\n";
await writeFile(join(dir,"final.md"),body,{mode:0o600});
console.log(JSON.stringify({firestorePath:task.path,...stats}));
