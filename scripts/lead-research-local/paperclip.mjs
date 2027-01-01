import { execFile } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const company = "1381afa0-c5bd-4376-b78c-f8fb97b4d464";
const project = "08d7170d-be32-4634-b865-98b3955c944e";
const agent = "900cbd5f-3321-43f8-823a-6d10829407ab";
const { PAPERCLIP_RUN_ID: runId, PAPERCLIP_API_KEY: token } = process.env;

async function api(path, method="GET", data, optional=false) {
  const response = await fetch("http://127.0.0.1:3100/api"+path,{
    method, redirect:"error", signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Bearer "+token,"X-Paperclip-Run-Id":runId,"Content-Type":"application/json"},
    body:data===undefined ? undefined : JSON.stringify(data),
  });
  if(optional && response.status===404) return null;
  if(!response.ok) throw new Error(`Paperclip ${method} failed (${response.status}): ${(await response.text()).slice(0,350)}`);
  return response.json();
}

if(!token || !runId) throw new Error("Missing Paperclip run context.");
const inbox=await api("/agents/me/inbox-lite");
const issueId=process.env.PAPERCLIP_TASK_ID ?? inbox.find(row=>row.projectId===project && row.activeRun?.id===runId)?.id;
if(!issueId) process.exit(0);
if(!/^[a-f0-9-]{36}$/i.test(issueId)) throw new Error("Invalid Paperclip task ID.");
const issuePath="/issues/"+issueId;
const issue=await api(issuePath);
if(issue.companyId!==company || issue.projectId!==project || issue.assigneeAgentId!==agent) throw new Error("Unexpected Paperclip task scope.");
if(!["todo","in_progress"].includes(issue.status)) process.exit(0);
const needsDiscovery = /\[lead-workflow:v1\]/.test(issue.description ?? "") ||
  /(?:nájsť|vyhľadať|find|discover).*(?:shopify|e-shop|obchod|lead)/i.test(issue.title);
if(!needsDiscovery){
  const legacy=join(homedir(),".paperclip","zerorecall","gemini-research.mjs");
  const {stdout}=await exec(process.execPath,[legacy,"gemini-4-hydrogen-low"],{env:process.env,timeout:650000,maxBuffer:2*1024*1024});
  console.log(stdout.trim());
  process.exit(0);
}
const document=issuePath+"/documents/verified-shopify-leads";
const existing=await api(document,"GET",undefined,true);
const resumeId=issue.description?.match(/\[lead-workflow-resume:([a-f0-9-]{36})\]/i)?.[1];
const sourceIssue=resumeId ? await api("/issues/"+resumeId) : issue;
if(sourceIssue.companyId!==company || sourceIssue.projectId!==project || sourceIssue.assigneeAgentId!==agent ||
  !/^ZER-\d+$/.test(sourceIssue.identifier)) throw new Error("Unexpected Paperclip discovery scope.");
const taskDir=join(homedir(),".paperclip","zerorecall","lead-discovery",sourceIssue.identifier+"-"+sourceIssue.id.slice(0,8));
const previous=await readFile(join(taskDir,"final.json"),"utf8").then(JSON.parse,error=>{
  if(error.code==="ENOENT") return null;
  throw error;
});
const hasIndexedEvidence=await access(join(taskDir,"indexed-evidence.json")).then(()=>true,error=>{
  if(error.code==="ENOENT") return false;
  throw error;
});
if(!existing || (previous?.verified<30 && hasIndexedEvidence)){
  if(issue.checkoutRunId!==runId && issue.executionRunId!==runId) {
    await api(issuePath+"/checkout","POST",{agentId:agent,expectedStatuses:["todo","in_progress"]});
  }
  await mkdir(taskDir,{recursive:true,mode:0o700});
  console.log(`Starting local discovery for ${issue.identifier}; evidence in ${taskDir}.`);
  const env={...process.env};
  for(const name of Object.keys(env)) if(name.startsWith("PAPERCLIP_")) delete env[name];
  const discovery=new URL("discover.mjs",import.meta.url);
  await exec(process.execPath,[discovery.pathname,taskDir,sourceIssue.id],{env,timeout:1450000,maxBuffer:5*1024*1024});
  const result=JSON.parse(await readFile(join(taskDir,"final.json"),"utf8"));
  const body=await readFile(join(taskDir,"final.md"),"utf8");
  await api(document,"PUT",{title:"Overené Shopify leady, katalógy a odhad skenu",format:"markdown",body,
    ...(existing?{baseRevisionId:existing.latestRevisionId}:{})});
  await writeFile(join(taskDir,"paperclip.json"),JSON.stringify({issue:issue.identifier,runId,verified:result.leads.length}));
  if(result.leads.length!==30){
    await api(issuePath,"PATCH",{status:"blocked",comment:`Podarilo sa overiť ${result.leads.length}/30 nových obchodov. Čiastkový výsledok je uložený v dokumente.`});
    process.exit(0);
  }
}
if(!existing || previous?.verified===30 || hasIndexedEvidence){
  await api(issuePath,"PATCH",{status:"done",comment:"Výsledok lokálneho výskumu, zdroje, počty produktov a odhady ceny sú uložené v dokumente úlohy."});
  console.log(`${issue.identifier}: verified lead document saved.`);
}
