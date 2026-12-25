// app.js: the pages (Home, Weekly Logbook, Training Summary, Print) and the start-up code. Loaded last.

// ---------- Home ----------
const inputs = (grp, o) => Object.entries(o).map(([k,v]) => `<dt>${esc(k)}</dt><dd>` + (k === "About"
  ? `<textarea class="in" rows="3" data-g="${grp}" data-k="${esc(k)}">${esc(v)}</textarea>`
  : `<input class="in" data-g="${grp}" data-k="${esc(k)}" value="${esc(v)}">`) + `</dd>`).join("");
function renderHome(){
  $("#hName").textContent = P["Full name"];
  $("#hMeta").innerHTML = [P.Programme, P["Matric no."], C.Name].map(t => `<span>${esc(t)}</span>`).join("");
  if(isStu()){
    $("#personal").innerHTML = inputs("personal", P);
    $("#company").innerHTML = inputs("company", C);
    $("#duration").innerHTML = `<div><label for="eStart">Start date</label><input class="in" type="date" id="eStart" value="${esc(DATA.start)}"></div>
      <div><label for="eEnd">End date</label><input class="in" type="date" id="eEnd" value="${esc(DATA.end)}"></div>
      <div id="calc1"></div>`;
    const upd = () => { const p = calcParts(spanInfo($("#eStart").value, $("#eEnd").value)); $("#calc1").innerHTML = p[0]; };
    $("#eStart").oninput = $("#eEnd").oninput = upd; upd();   // recalculates while the student changes the dates
  } else {
    $("#personal").innerHTML = rows(P);
    $("#company").innerHTML = rows(C);
    $("#duration").innerHTML = `<div><strong>${fmt(START)}</strong><span>Start date</span></div><div><strong>${fmt(END)}</strong><span>End date</span></div>`
      + calcParts(spanInfo(DATA.start, DATA.end)).map(p => `<div>${p}</div>`).join("");
  }
  $("#homeBar").hidden = !isStu(); say($("#homeMsg"), "");
}
$("#homeSave").onclick = async () => {
  const msg = $("#homeMsg"), d = {personal: {...P}, company: {...C}};
  document.querySelectorAll("#home .in[data-g]").forEach(el => { d[el.dataset.g][el.dataset.k] = el.value.trim(); });
  const st = $("#eStart").value, en = $("#eEnd").value, info = spanInfo(st, en);
  if(!st || !en) return say(msg, "Please choose the start and end dates.", "err");
  if(!info) return say(msg, "The end date must be on or after the start date.", "err");
  if(info.weeks > 59) return say(msg, "The training can be at most 59 weeks long.", "err");
  if(rec.length && Math.max(...rec) > info.weeks && !confirm(`These dates give ${info.weeks} weeks, but week ${Math.max(...rec)} already has a record. It will be hidden. Continue?`)) return;
  if(await persist({personal: d.personal, company: d.company, start: st, end: en}, "Home", msg)){ renderHome(); say($("#homeMsg"), "Saved successfully.", "ok"); }
};

// ---------- Pages ----------
let page = "home", cur = 1;
function show(p){
  page = p;
  document.querySelectorAll(".page").forEach(e => e.classList.toggle("on", e.id === p));
  document.querySelectorAll("header [data-page]").forEach(e => e.classList.toggle("on", e.dataset.page === p));
  if(p === "home") renderHome();
  if(p === "weekly") week(cur);
  if(p === "summary") summary();
  scrollTo(0,0);
}
document.querySelectorAll("header [data-page]").forEach(b => b.onclick = () => show(b.dataset.page));

// ---------- Weekly logbook ----------
// A week can have several images: weeks[n].photos = [{f: file name, v: version, caption?}]
// (a single image saved by an older version, weeks[n].photo, still works)
const photosOf = (n, w) => w.photos || (w.photo ? [{f: `week-${pad2(n)}.jpg`, v: w.photo, caption: w.caption || ""}] : []);
const photoUrl = p => `${IMG_BASE}images/photos/${p.f}?v=${p.v}`;
function buildList(){
  $("#railCount").textContent = TOTAL + " weeks";
  $("#list").innerHTML = Array.from({length:TOTAL}, (_, i) => {
    const n = i + 1, w = DATA.weeks[n];
    return `<button class="wi${n===cur?" on":""}${w?"":" none"}" data-w="${n}"><strong>Week ${n}</strong><small>${railRange(n)}</small></button>`;
  }).join("");
  document.querySelectorAll(".wi").forEach(b => b.onclick = () => week(+b.dataset.w));
}
const ICON = {
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  goal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>',
  img: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/></svg>'
};
const bh = (ic, t) => `<h3><span class="bi">${ICON[ic]}</span>${t}</h3>`;

// Read both the new activity format and older text-based records.
function actsOf(w) {
  if (!w || !w.activities) return [];

  // New format: activities are stored as an array of objects.
  if (Array.isArray(w.activities)) {
    return w.activities;
  }

  // Older format: convert paragraphs into separate activities.
  return w.activities
    .trim()
    .split(/\n\s*\n/)
    .filter(activity => activity.trim())
    .map((activity, index) => ({
      title: `Activity ${String(index + 1).padStart(2, "0")}`,
      detail: activity.trim()
    }));
}

const weekBody = (w, n) => {
  if(!w) return `<p class="empty">No record for this week yet.</p>`;

  const ph = photosOf(n, w);
  const acts = actsOf(w);

  return `
    <div class="block">
      ${bh("list", "Weekly activities")}

      ${
        acts.length
          ? `<ol class="activity-list">
              ${acts.map((t, i) => `
                <li class="activity-card">
                  <div class="activity-heading">
                    <span class="activity-number">
                      ${String(i + 1).padStart(2, "0")}
                    </span>

                    <h4 class="activity-title">
                      ${esc(t.title || "Activity")}
                    </h4>
                  </div>

                  ${
                    t.detail
                      ? `<p class="activity-detail">${esc(t.detail)}</p>`
                      : ""
                  }
                </li>
              `).join("")}
            </ol>`
          : `<p class="empty">No activities added.</p>`
      }
    </div>

    ${
      ph.length
        ? `
          <div class="block">
            ${bh("img", ph.length > 1 ? "Images" : "Image")}

            ${ph.map((p, i) => `
              <figure class="pfig">
                <img
                  class="wphoto"
                  src="${photoUrl(p)}"
                  alt="Week ${n} image ${i + 1}"
                  onerror="this.closest('.pfig').remove()"
                >

                ${
                  p.caption
                    ? `<figcaption class="figcap">${esc(p.caption)}</figcaption>`
                    : ""
                }
              </figure>
            `).join("")}
          </div>
        `
        : ""
    }

    <div class="block">
      ${bh("goal", "Learning outcomes")}
      <p class="text">${esc(w.outcomes)}</p>
    </div>
  `;
};

  const weekForm = (n, w) => `<div class="block">

    ${bh("list", "Weekly activities")}

    <div id="wActivities"></div>

    <div class="tools" style="margin-top:12px;margin-bottom:12px">
      <button class="btn sm" id="wAddActivity" type="button">
        + Add activity
      </button>
    </div>

    <div class="block">
      ${bh("img", "Images")}

      <div id="wPhotos"></div>

      <div class="tools" style="margin-top:12px">
        <label class="btn sm" for="wFile">+ Add images</label>
        <input type="file" id="wFile" accept="image/*" multiple hidden>
      </div>

      <p class="note" style="margin-top:8px">
        JPG or PNG. Each image is resized automatically.
        The text under an image is optional.
      </p>
    </div>

    <div class="block">
      ${bh("goal", "Learning outcomes")}

      <div class="field">
        <textarea class="in" id="wOut" rows="5">${esc(w ? w.outcomes : "")}</textarea>
      </div>
    </div>

    <div class="tools">
      <button class="btn sm" id="wSave" type="button">
        Save week ${n}
      </button>

      ${w ? `<button class="btn sm danger" id="wDel" type="button">
        Delete this week
      </button>` : ""}

      <p class="msg wmsg" role="status"></p>
    </div>

  </div>`;

// Shrink a picked image to at most 1600 px and re-encode as JPEG, so uploads stay small
function shrinkImage(file){
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.85));
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
    im.src = url;
  });
}
function armWeekForm(n){
  const old = DATA.weeks[n];
  const oldPh = old ? photosOf(n, old) : [];

  let items = oldPh.map(p => ({...p}));

  // Load previously saved activities.
  let activities = old ? actsOf(old).map(a => ({
    title: a.title || "",
    detail: a.detail || a.description || ""
  })) : [];

  const msgEl = () => $("#weekView .wmsg");

  // Display activity title and description fields.
  const paintActivities = () => {
    $("#wActivities").innerHTML = activities.length
      ? activities.map((a, i) => `
          <div class="activity-editor">
            <div class="activity-editor-heading">
              <strong>Activity ${String(i + 1).padStart(2, "0")}</strong>
              <button class="btn sm danger remove-activity"
                data-i="${i}" type="button">
                Remove
              </button>
            </div>

            <div class="field">
              <label>Activity title</label>
              <input class="in activity-title-input"
                data-i="${i}"
                maxlength="120"
                placeholder="e.g. Company Orientation"
                value="${esc(a.title)}">
            </div>

            <div class="field">
              <label>Description</label>
              <textarea class="in activity-detail-input"
                data-i="${i}"
                rows="3"
                placeholder="Describe what you did...">${esc(a.detail)}</textarea>
            </div>
          </div>
        `).join("")
      : `<div class="photobox">No activities added yet.</div>`;

    // Update activity titles.
    document.querySelectorAll(".activity-title-input").forEach(el => {
      el.oninput = () => {
        activities[+el.dataset.i].title = el.value;
      };
    });

    // Update activity descriptions.
    document.querySelectorAll(".activity-detail-input").forEach(el => {
      el.oninput = () => {
        activities[+el.dataset.i].detail = el.value;
      };
    });

    // Remove an activity.
    document.querySelectorAll(".remove-activity").forEach(el => {
      el.onclick = () => {
        activities.splice(+el.dataset.i, 1);
        paintActivities();
      };
    });
  };

  // Add a new activity.
  $("#wAddActivity").onclick = () => {
    activities.push({
      title: "",
      detail: ""
    });

    paintActivities();
  };

  // Display existing activities.
  paintActivities();

  const paint = () => {
    $("#wPhotos").innerHTML = items.length ? items.map((p, i) => `<div class="pitem"><img src="${p.data || photoUrl(p)}" alt="Image ${i+1}"><div>
      <input class="in cap" data-i="${i}" maxlength="160" placeholder="Text under the image (optional)" value="${esc(p.caption || "")}">
      <button class="btn sm ghost rm" data-i="${i}" type="button">Remove image</button></div></div>`).join("")
      : `<div class="photobox">No images added.</div>`;
    document.querySelectorAll("#wPhotos .cap").forEach(el => el.oninput = () => { items[+el.dataset.i].caption = el.value; });
    document.querySelectorAll("#wPhotos .rm").forEach(el => el.onclick = () => { items.splice(+el.dataset.i, 1); paint(); });
  };
  paint();
  $("#wFile").onchange = async e => {
    const files = [...e.target.files]; e.target.value = "";
    if(items.length + files.length > 10) return say(msgEl(), "You can add up to 10 images for one week.", "err");
    try {
      for(const f of files){ const data = await shrinkImage(f), v = Date.now();
        items.push({f: `week-${pad2(n)}-${v.toString(36)}${items.length}.jpg`, v, caption: "", data}); }
      paint(); say(msgEl(), "");
    } catch { say(msgEl(), "Could not read that image. Please choose a JPG or PNG.", "err"); }
  };
  const done = async (patch, text) => {
    if(await persist(patch, `Week ${n}`, msgEl())){ week(n); say(msgEl(), text, "ok"); }
    else if($("#wSave")) $("#wSave").disabled = false;
  };
  $("#wSave").onclick = async () => {
    const msg = msgEl();
    const out = $("#wOut").value.trim();

    // Read the latest values from the activity fields.
    const savedActivities = activities.map(a => ({
      title: a.title.trim(),
      detail: a.detail.trim()
    }));

    // Remove completely empty activities.
    const validActivities = savedActivities.filter(a =>
      a.title || a.detail
    );

    // Check that every activity has both a title and description.
    const incomplete = validActivities.some(a =>
      !a.title || !a.detail
    );

    if (incomplete) {
      return say(msg, "Please complete both the title and description for every activity.", "err");
    }

    if (!validActivities.length && !out && !items.length) {
      return say(msg, "Please add at least one activity.", "err");
    }

    if (!canPublish()) {
      return say(msg, "Saving is not set up yet. Create config.js with setup.html and upload it next to index.html.", "err");
    }

    $("#wSave").disabled = true;
    say(msg, "Saving…");

    try {
      for (const p of items) {
        if (p.data) {
          await ghPut(
            `images/photos/${p.f}`,
            p.data,
            `Add image: Week ${n}`
          );
        }
      }

      for (const p of oldPh) {
        if (!items.some(x => x.f === p.f)) {
          await ghDel(
            `images/photos/${p.f}`,
            `Remove image: Week ${n}`
          );
        }
      }
    } catch(err) {
      $("#wSave").disabled = false;
      return say(msg, "Could not save the images: " + err.message, "err");
    }

    const photos = items.map(p => ({
      f: p.f,
      v: p.v,
      ...((p.caption || "").trim()
        ? {caption: p.caption.trim()}
        : {})
    }));

    done({
      weeks: {
        ...DATA.weeks,
        [n]: {
          activities: validActivities,
          outcomes: out,
          ...(photos.length ? {photos} : {})
        }
      }
    }, "Saved successfully.");
  };
  const del = $("#wDel");
  if(del) del.onclick = async () => {
    if(!confirm(`Delete the record for week ${n}?`)) return;
    if(canPublish()) for(const p of oldPh){ try { await ghDel(`images/photos/${p.f}`, `Remove image: Week ${n}`); } catch {} }
    const wk = {...DATA.weeks}; delete wk[n]; done({weeks: wk}, "Week deleted.");
  };
}
function week(n){
  cur = n; buildList();
  const w = DATA.weeks[n];
  $("#weekView").innerHTML = `
  <div class="card">
    <div class="wbanner"><div class="wnum">${n}</div>
      <div class="wtitle"><h2>Week ${n}</h2><p class="wd">${ICON.cal}${range(n)}</p></div>
      <span class="wof">Week ${n} of ${TOTAL}</span>
      <button class="btn alt noprint" onclick="printDoc(${n},${n},false)">Print this week</button>
      <div class="wprog"><i style="width:${n / TOTAL * 100}%"></i></div></div>
    ${isStu() ? weekForm(n, w) : weekBody(w, n)}
  </div>
  <div class="card">${sigBlock("Supervisor signature", n)}</div>
  <div class="nav2"><button ${n===1?"disabled":""} onclick="week(${n-1})">← Week ${n-1}</button><span class="nvc">Week ${n} of ${TOTAL}</span>
  <button ${n===TOTAL?"disabled":""} onclick="week(${n+1})">Week ${n+1} →</button></div>`;
  arm($("#weekView")); if(isStu()) armWeekForm(n);
  const a = document.querySelector(".wi.on"); if(a) a.scrollIntoView({block:"nearest", inline:"nearest"});
}

// ---------- Training summary ----------
function summary(){
  if(isStu()){
    const ta = (id, v, rows) => `<textarea class="in" id="${id}" rows="${rows}">${esc(v)}</textarea>`;
    $("#oSummary").innerHTML = ta("sOv", S.overview, 6);
    $("#oSkills").innerHTML = ta("sSk", S.skills.join("\n"), 4) + `<p class="note">One skill per line.</p>`;
    $("#oChallenges").innerHTML = ta("sCh", S.challenges.join("\n"), 5) + `<p class="note">One challenge per line.</p>`;
    $("#oConclusion").innerHTML = ta("sCo", S.conclusion, 5);
  } else {
    $("#oSummary").innerHTML = `<p class="lede">${esc(S.overview)}</p>`;
    $("#oSkills").innerHTML = `<ul class="chips">${S.skills.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    $("#oChallenges").innerHTML = `<ul class="items">${S.challenges.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    $("#oConclusion").innerHTML = `<p class="text">${esc(S.conclusion)}</p>`;
  }
  // The comment is written by the supervisor only; everyone else (including the student) just reads it
  $("#oComment").innerHTML = isSup()
    ? `<textarea class="in" id="cmt" rows="5" placeholder="Write your comment about the student's training…">${esc(S.comment || "")}</textarea>
       <div class="tools"><button class="btn sm" id="cmtSave" type="button">Save comment</button><p class="msg" id="cmtMsg" role="status"></p></div>`
    : (S.comment && S.comment.trim() ? `<p class="text">${esc(S.comment)}</p>` : `<p class="empty">No comment from the supervisor yet.</p>`);
  if(isSup()) $("#cmtSave").onclick = saveComment;
  $("#sumBar").hidden = !isStu(); say($("#sumMsg"), "");
  $("#finalSig").innerHTML = sigBlock("Final supervisor approval", FINAL);
  arm($("#finalSig"));
}
$("#sumSave").onclick = async () => {
  const lines = id => $(id).value.split("\n").map(x => x.trim()).filter(Boolean);
  const summary_ = {overview: $("#sOv").value.trim(), skills: lines("#sSk"), challenges: lines("#sCh"), conclusion: $("#sCo").value.trim(), comment: S.comment || ""};
  const fresh = await latestSummary(); if(fresh) summary_.comment = fresh.comment || "";   // never overwrite the supervisor's comment
  if(await persist({summary: summary_}, "Training summary", $("#sumMsg"))){ summary(); say($("#sumMsg"), "Saved successfully.", "ok"); }
};
async function saveComment(){
  const text = $("#cmt").value.trim(), base = (await latestSummary()) || DATA.summary;
  if(await persist({summary: {...base, comment: text}}, "Supervisor comment", $("#cmtMsg"))){ summary(); say($("#cmtMsg"), "Comment saved.", "ok"); }
}

// ---------- Print ----------
function buildPrintOpts(){
  const opts = Array.from({length:TOTAL}, (_, i) => `<option value="${i+1}">Week ${i+1}${DATA.weeks[i+1] ? "" : " (not written yet)"}</option>`).join("");
  $("#pFrom").innerHTML = opts; $("#pTo").innerHTML = opts;
  $("#pFrom").value = 1; $("#pTo").value = rec.length ? Math.max(...rec) : 1;
}
$("#pGo").onclick = () => { let a = +$("#pFrom").value, b = +$("#pTo").value; if(a > b) [a,b] = [b,a]; printDoc(a, b, $("#pExtra").checked); };

function printDoc(from, to, extras){
  let h = `<div class="pdoc">`;
  if(extras) h += `<section class="pcover"><h1>Industrial Training Logbook</h1><p class="sub">Industrial Training 2026/2027</p><br>
    <h2>Personal information</h2><dl>${rows(P)}</dl><br><h2>Company</h2><dl>${rows(C)}</dl><br>
    <h2>Training duration</h2><dl>${rows({"Start":fmt(START),"End":fmt(END),"Total":TOTAL+" weeks"})}</dl></section>`;
  for(let n = from; n <= to; n++){
    if(!DATA.weeks[n]) continue;
    h += `<section class="pweek"><h2>Week ${n}</h2><p class="dates">${range(n)}</p>${weekBody(DATA.weeks[n], n)}<br>${sigBlock("Supervisor signature", n, true)}</section>`;
  }
  if(extras) h += `<section class="pweek"><h2>Training summary</h2><br><div class="block"><h3>Overview</h3><p class="lede">${esc(S.overview)}</p></div>
    <div class="block"><h3>Skills gained</h3><p class="text">${S.skills.map(esc).join(", ")}</p></div>
    <div class="block"><h3>Challenges</h3><p class="text">${S.challenges.map(esc).join("\n")}</p></div>
    <div class="block"><h3>Conclusion</h3><p class="text">${esc(S.conclusion)}</p></div>
    <div class="block"><h3>Supervisor comment</h3><p class="text">${esc(S.comment) || "—"}</p></div><br>${sigBlock("Final supervisor approval", FINAL, true)}</section>`;
  h += `</div>`;
  const pa = $("#printArea"); pa.innerHTML = h; arm(pa);
  document.body.classList.add("pr");
  const imgs = [...pa.querySelectorAll("img")];
  Promise.all(imgs.map(im => im.complete ? 1 : new Promise(r => { im.addEventListener("load", r); im.addEventListener("error", r); })))
    .then(() => setTimeout(() => print(), 700));
}
window.onafterprint = () => { document.body.classList.remove("pr"); $("#printArea").innerHTML = ""; };
function rerender(){ if(page === "home") renderHome(); else if(page === "weekly") week(cur); else if(page === "summary") summary(); }
// ---------- Start ----------
document.body.classList.add("booting");
loadData().finally(() => {
  derive(); renderHome(); buildPrintOpts();
  cur = rec.length ? Math.max(...rec) : 1; buildList();
  document.body.classList.remove("booting");
});