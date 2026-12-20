// github.js: talks to GitHub. Reads and saves data.json, signatures and week images.
// Settings come from config.js, which is made by setup.html (passphrase + GitHub token, encrypted).

// Opened from a local file, images are read from the public repo instead of the local folder.
const IMG_BASE = location.protocol === "file:" && window.LOGBOOK_CONFIG && window.LOGBOOK_CONFIG.GH && window.LOGBOOK_CONFIG.GH.owner
  ? `https://raw.githubusercontent.com/${window.LOGBOOK_CONFIG.GH.owner}/${window.LOGBOOK_CONFIG.GH.repo}/${window.LOGBOOK_CONFIG.GH.branch}/` : "";
const canPublish = () => !!(token && GH.owner && GH.repo);
const CFG = window.LOGBOOK_CONFIG || {};
const GH = CFG.GH || { owner: "", repo: "", branch: "main" };
const ghUrl = p => `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/${p}`;
const ghHead = () => ({Authorization: "Bearer " + token, Accept: "application/vnd.github+json"});
async function ghSha(path){
  const r = await fetch(ghUrl(path) + "?ref=" + encodeURIComponent(GH.branch), {headers: ghHead(), cache: "no-store"});
  if(r.status === 404) return null;
  if(!r.ok) throw new Error("GitHub error " + r.status);
  return (await r.json()).sha;
}
async function ghPutB64(path, b64, message){
  const sha = await ghSha(path);
  const r = await fetch(ghUrl(path), {method:"PUT", headers:{...ghHead(), "Content-Type":"application/json"},
    body: JSON.stringify({message, content: b64, branch: GH.branch, ...(sha ? {sha} : {})})});
  if(!r.ok) throw new Error("GitHub error " + r.status);
}
const ghPut = (path, dataUrl, message) => ghPutB64(path, dataUrl.split(",")[1], message);
const ghPutText = (path, text, message) => {
  const bytes = new TextEncoder().encode(text); let bin = "";
  for(let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return ghPutB64(path, btoa(bin), message);
};
// ---- Where things are saved ----------------------------------------------------------------
//   data.json            brief info only: personal, company, start and end dates
//   summary.json         the training summary (overview, skills, challenges, conclusion, supervisor comment)
//   weeks/week1.json ... one file per week (activities, learning outcomes, image list)
//   images/              signatures and week images
const weekPath = n => `weeks/week${n}.json`;
// Read a JSON file straight from GitHub (so an old open page never overwrites newer changes)
async function ghReadJson(path){
  try {
    const r = await fetch(ghUrl(path) + "?ref=" + encodeURIComponent(GH.branch), {headers: ghHead(), cache: "no-store"});
    if(!r.ok) return null;
    const j = await r.json();
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, "")), c => c.charCodeAt(0))));
  } catch { return null; }
}
const latestData = () => ghReadJson("data.json"), latestSummary = () => ghReadJson("summary.json");
// Older versions kept everything in data.json. Move weeks and summary into their own files once.
async function migrateLegacy(){
  const d = await latestData(); if(!d || (!d.weeks && !d.summary)) return;
  for(const [n, w] of Object.entries(d.weeks || {})) if(!(await ghSha(weekPath(n)))) await ghPutText(weekPath(n), JSON.stringify(w, null, 2), `Move week ${n} to its own file`);
  if(d.summary && !(await ghSha("summary.json"))) await ghPutText("summary.json", JSON.stringify(d.summary, null, 2), "Move training summary to summary.json");
  await ghPutText("data.json", JSON.stringify({personal: d.personal, company: d.company, start: d.start, end: d.end}, null, 2), "Keep only brief info in data.json");
}
const BRIEF = ["personal", "company", "start", "end"];
// Save only what changed, into the right file
async function persist(patch, label, msgEl){
  if(!canPublish()){ say(msgEl, "Saving is not set up yet. Create config.js with setup.html and upload it next to index.html.", "err"); return false; }
  say(msgEl, "Saving…");
  try {
    await migrateLegacy();
    if(BRIEF.some(k => k in patch)){
      const base = (await latestData()) || DATA, brief = {};
      BRIEF.forEach(k => { brief[k] = k in patch ? patch[k] : base[k]; });
      await ghPutText("data.json", JSON.stringify(brief, null, 2), `Update info: ${label}`);
    }
    if(patch.summary) await ghPutText("summary.json", JSON.stringify(patch.summary, null, 2), `Update summary: ${label}`);
    if(patch.weeks){
      for(const [n, w] of Object.entries(patch.weeks))
        if(JSON.stringify(w) !== JSON.stringify(DATA.weeks[n])) await ghPutText(weekPath(n), JSON.stringify(w, null, 2), `Update week ${n}`);
      for(const n of Object.keys(DATA.weeks)) if(!(n in patch.weeks)) await ghDel(weekPath(n), `Delete week ${n}`);
    }
  } catch(err){ say(msgEl, "Could not save: " + err.message + ". Check the token, repository name and branch.", "err"); return false; }
  Object.assign(DATA, patch); derive(); buildPrintOpts();
  return true;
}
// Public read (what every visitor's page does on load)
async function getJson(path){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(`${IMG_BASE}${path}?v=${Math.floor(Date.now() / 60000)}`, {signal: ctl.signal});
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}
async function loadData(){
  const d = await getJson("data.json");
  if(d) BRIEF.forEach(k => { if(d[k] != null) DATA[k] = d[k]; });
  derive();                                            // the number of weeks depends on the dates
  const [sum, ...wk] = await Promise.all([getJson("summary.json"), ...Array.from({length: TOTAL}, (_, i) => getJson(weekPath(i + 1)))]);
  if(d || sum || wk.some(Boolean)){                    // the logbook has been used: saved files replace the sample content
    const weeks = {...(d && d.weeks || {})};           // (an old data.json that still holds the weeks)
    wk.forEach((w, i) => { if(w) weeks[i + 1] = w; });
    DATA.weeks = weeks;
    DATA.summary = sum || (d && d.summary) || DATA.summary;
  }
}
async function ghDel(path, message){
  const sha = await ghSha(path); if(!sha) return;
  const r = await fetch(ghUrl(path), {method:"DELETE", headers:{...ghHead(), "Content-Type":"application/json"},
    body: JSON.stringify({message, sha, branch: GH.branch})});
  if(!r.ok) throw new Error("GitHub error " + r.status);
}
// Weeks are image-01.png, image-02.png ...; the final approval is always image-final.png