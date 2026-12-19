// ---------- Supervisor login and signing (static, works on GitHub Pages) ----------
// Settings come from config.js, which is made by setup.html (passphrase + GitHub token, encrypted).
const CFG = window.LOGBOOK_CONFIG || {};
const GH = CFG.GH || { owner: "", repo: "", branch: "main" };
const AUTH = CFG.AUTH || null;            // supervisor passphrase + token
const STUDENT = CFG.STUDENT || null;      // student passphrase + token

const b64d = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
async function unlock(AUTH, pass){      // wrong passphrase makes AES-GCM decryption fail
  if(!AUTH) throw new Error("setup");
  const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({name:"PBKDF2", salt:b64d(AUTH.salt), iterations:AUTH.iter, hash:"SHA-256"}, km, {name:"AES-GCM", length:256}, false, ["decrypt"]);
  const open = async o => new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:b64d(o.iv)}, key, b64d(o.data)));
  if(await open(AUTH.check) !== "ok") throw new Error("bad");
  return AUTH.token ? await open(AUTH.token) : "";
}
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
// ---------- Where the logbook text is stored ----------
// data/main.json      : personal, company, dates, summary, and the list of week numbers that have a record
// data/week-NN.json   : one file per week (activities, outcomes, images)
// A save only rewrites the file it changed, so two people editing different weeks never overwrite each other.
const MAIN = "data/main.json", weekPath = n => `data/week-${pad2(n)}.json`;
const MAIN_KEYS = ["personal", "company", "start", "end", "summary"];
const idxOf = m => Array.isArray(m.weeks) ? m.weeks.map(Number) : Object.keys(m.weeks || {}).map(Number);
const mainOf = d => Object.fromEntries(MAIN_KEYS.map(k => [k, d[k]]));
let usingNew = false;     // true once the data/ files exist

async function ghReadJson(path){      // straight from GitHub (not the cached live site), so an old open page never overwrites newer changes
  try {
    const r = await fetch(ghUrl(path) + "?ref=" + encodeURIComponent(GH.branch), {headers: ghHead(), cache: "no-store"});
    if(!r.ok) return null;
    const j = await r.json();
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, "")), c => c.charCodeAt(0))));
  } catch { return null; }
}
const latestMain = () => ghReadJson(MAIN);
const putJson = (path, obj, message) => ghPutText(path, JSON.stringify(obj, null, 2), message);

// First save after the older single data.json layout: copy every week into its own file, then remove data.json
async function migrateIfNeeded(){
  if(usingNew) return;
  if(await latestMain()){ usingNew = true; return; }     // the page was just stale; the files already exist
  for(const n of Object.keys(DATA.weeks)) await putJson(weekPath(+n), DATA.weeks[n], `Move week ${n} to its own file`);
  await putJson(MAIN, {...mainOf(DATA), weeks: Object.keys(DATA.weeks).map(Number).sort((a, b) => a - b)}, "Move logbook data into data/ files");
  try { await ghDel("data.json", "Remove old data.json"); } catch {}
  usingNew = true;
}
async function persistMain(patch, label, msgEl){
  if(!canPublish()){ say(msgEl, "Saving is not set up yet. Create config.js with setup.html and upload it next to index.html.", "err"); return false; }
  say(msgEl, "Saving…");
  try {
    await migrateIfNeeded();
    const base = (await latestMain()) || {...mainOf(DATA), weeks: Object.keys(DATA.weeks).map(Number)};
    await putJson(MAIN, {...mainOf(base), ...patch, weeks: idxOf(base).sort((a, b) => a - b)}, `Update logbook: ${label}`);
  } catch(err){ say(msgEl, "Could not save: " + err.message + ". Check the token, repository name and branch.", "err"); return false; }
  Object.assign(DATA, patch); derive(); buildPrintOpts();
  return true;
}
async function persistWeek(n, w, label, msgEl){     // w = the week's record, or null to delete it
  if(!canPublish()){ say(msgEl, "Saving is not set up yet. Create config.js with setup.html and upload it next to index.html.", "err"); return false; }
  say(msgEl, "Saving…");
  const setIndex = async add => {
    const base = (await latestMain()) || {...mainOf(DATA), weeks: Object.keys(DATA.weeks).map(Number)};
    const idx = new Set(idxOf(base)), had = idx.has(n);
    if(add === had) return;                                   // list already right
    add ? idx.add(n) : idx.delete(n);
    await putJson(MAIN, {...mainOf(base), weeks: [...idx].sort((a, b) => a - b)}, `Update logbook: ${label}`);
  };
  try {
    await migrateIfNeeded();
    if(w){ await putJson(weekPath(n), w, `Update logbook: ${label}`); await setIndex(true); }
    else { await setIndex(false); try { await ghDel(weekPath(n), `Remove ${label}`); } catch {} }
  } catch(err){ say(msgEl, "Could not save: " + err.message + ". Check the token, repository name and branch.", "err"); return false; }
  if(w) DATA.weeks[n] = w; else delete DATA.weeks[n];
  derive(); buildPrintOpts();
  return true;
}
async function loadData(){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  const get = async p => { const r = await fetch(`${IMG_BASE}${p}?v=${Math.floor(Date.now() / 60000)}`, {signal: ctl.signal}); return r.ok ? r.json() : null; };
  try {
    const m = await get(MAIN).catch(() => null);
    if(m){
      usingNew = true;
      MAIN_KEYS.forEach(k => { if(m[k] != null) DATA[k] = m[k]; });
      const weeks = {};
      await Promise.all(idxOf(m).map(async n => { const w = await get(weekPath(n)).catch(() => null); if(w) weeks[n] = w; }));
      DATA.weeks = weeks;
    } else {                                   // older layout: one data.json with everything
      const d = await get("data.json").catch(() => null);
      if(d) [...MAIN_KEYS, "weeks"].forEach(k => { if(d[k] != null) DATA[k] = d[k]; });
    }
  } catch {} finally { clearTimeout(t); }
}
async function ghDel(path, message){
  const sha = await ghSha(path); if(!sha) return;
  const r = await fetch(ghUrl(path), {method:"DELETE", headers:{...ghHead(), "Content-Type":"application/json"},
    body: JSON.stringify({message, sha, branch: GH.branch})});
  if(!r.ok) throw new Error("GitHub error " + r.status);
}
const imgPath = (n, old) => `images/${old ? "clean/" : ""}image-${pad2(n)}.png`;
async function probe(){   // which entries already have a signature on the live site
  const res = await Promise.all(Array.from({length: FINAL}, (_, i) =>
    fetch(IMG_BASE + imgPath(i + 1), {method:"HEAD", cache:"no-store"}).then(r => r.ok).catch(() => false)));
  ver = {}; res.forEach((ok, i) => { if(ok) ver[i + 1] = Date.now(); });
}
