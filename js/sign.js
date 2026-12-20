// Supervisor signatures: the signature area, the drawing pad and the saved image.
// ---------- Signatures ----------
// Only one file is ever stored: images/image-NN.png, with the "for industrial training use only" line across it.
// Everybody sees (and prints) that same image. No clean copy of the signature is saved anywhere.
// Opened from a local file, images are read from the public repo instead of the local folder.
const IMG_BASE = location.protocol === "file:" && window.LOGBOOK_CONFIG && window.LOGBOOK_CONFIG.GH && window.LOGBOOK_CONFIG.GH.owner
  ? `https://raw.githubusercontent.com/${window.LOGBOOK_CONFIG.GH.owner}/${window.LOGBOOK_CONFIG.GH.repo}/${window.LOGBOOK_CONFIG.GH.branch}/` : "";
const pad2 = n => String(n).padStart(2, "0");
let ver = {};                 // image number -> time, so a new signature replaces the cached one
let role = "", token = "";   // role: "supervisor" or "student" once logged in
const isSup = () => role === "supervisor", isStu = () => role === "student";
const local = {};             // n -> signature image just saved in this browser (shown before the site rebuilds)
const resign = new Set(), notice = {};
const sigFile = n => n === FINAL ? "image-final.png" : `image-${pad2(n)}.png`;  
const isSigned = n => !!(local[n] || ver[n]);
const sigSrc = n => {
  if(local[n]) return local[n];                 // just signed in this browser
  // time bucket: a new signature shows within about a minute for every visitor, never a stale cached "missing" file
  return `${IMG_BASE}${imgPath(n)}?v=${Math.floor(Date.now() / 60000)}`;
};
const entryLabel = n => n === FINAL ? "Final supervisor approval" : `Week ${n}`;
const contact = () => `<p class="sigmeta">${esc(C.Supervisor)}</p><p class="contact"><b>Hand-phone:</b> ${esc(C["Supervisor phone"])}<br><b>Email:</b> ${esc(C["Supervisor email"])}</p>`;
const canPublish = () => !!(token && GH.owner && GH.repo);
function sigBlock(heading, n, printing){
  const edit = isSup() && !printing, pad = edit && (!isSigned(n) || resign.has(n));
  const area = pad ? `<canvas class="pad" aria-label="Signature pad"></canvas><span class="padhint">Sign here with mouse, finger or stylus</span>`
                   : `<div class="sigwrap"><img src="${sigSrc(n)}" alt="Supervisor signature" draggable="false"></div>`;
  let tools = "";
  if(edit){
    const n1 = notice[n] ? `<p class="msg ok" role="status">${esc(notice[n])}</p>` : `<p class="msg" role="status"></p>`;
    tools = `<div class="tools">` + (pad
      ? `<button class="btn sm b-save" type="button">Save signature</button><button class="btn sm ghost b-clear" type="button">Clear</button>` + (isSigned(n) ? `<button class="btn sm ghost b-cancel" type="button">Cancel</button>` : "")
      : `<button class="btn sm ghost b-resign" type="button">Sign again</button><button class="btn sm danger b-remove" type="button">Remove signature</button>`) + n1 + `</div>`
;
  }
  return `<div class="sig" data-n="${n}"><h3>${heading}</h3>
  <div class="sigarea${pad ? " editing" : ""}"><span class="sigtag">Signature area</span>${area}
    <i class="sigline"></i><span class="sigcap">Supervisor signature</span></div>${tools}
  ${contact()}</div>`;
}
function arm(root){
  root.querySelectorAll(".sigwrap img").forEach(im => {
    im.oncontextmenu = e => e.preventDefault();
    im.onerror = () => {
      const w = im.closest(".sigwrap");
      if(im.closest("#printArea")) { w.remove(); return; }   // printed copy: leave the area blank to sign by hand
      const p = document.createElement("p"); p.className = "empty"; p.textContent = "Awaiting supervisor signature."; w.replaceWith(p);
    };
    if(im.complete && !im.naturalWidth) im.onerror();
  });
  if(isSup()) armPads(root);
}

function makeImages(cv){
  const k = window.devicePixelRatio || 1, W = cv.width, H = cv.height;
  const d = cv.getContext("2d").getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(d[(y*W + x)*4 + 3] > 10){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
  const m = Math.round(14 * k), w = x1 - x0 + 1 + m*2, h = y1 - y0 + 1 + m*2;
  const clean = document.createElement("canvas"); clean.width = w; clean.height = h;
  clean.getContext("2d").drawImage(cv, x0 - m, y0 - m, w, h, 0, 0, w, h);

  const cw = Math.max(w, 520 * k), ch = Math.max(h, 150 * k);
  const mk = document.createElement("canvas"); mk.width = cw; mk.height = ch;
  const c = mk.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, cw, ch);
  c.drawImage(clean, (cw - w) / 2, (ch - h) / 2);
  c.save(); c.translate(cw / 2, ch / 2); c.rotate(-0.17);
  const fs = Math.round(15 * k), text = "FOR INDUSTRIAL TRAINING USE ONLY";
  c.font = `700 ${fs}px "Public Sans", Arial, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  const unit = text + "     •     ", reps = Math.ceil(cw * 1.4 / c.measureText(unit).width) + 1;
  const line = unit.repeat(reps);
  c.strokeStyle = "rgba(214,58,47,.85)"; c.lineWidth = Math.max(1.5, k * 1.5);
  c.beginPath(); c.moveTo(-cw, 0); c.lineTo(cw, 0); c.stroke();           // the line that crosses the signature
  c.fillStyle = "rgba(214,58,47,.85)"; c.fillText(line, 0, -fs * 0.95);   // wording along the line
  c.restore();
  return {clean: clean.toDataURL("image/png"), marked: mk.toDataURL("image/png")};
}

function armPads(root){
  root.querySelectorAll("canvas.pad").forEach(cv => {
    const box = cv.closest(".sig"), n = +box.dataset.n, ctx = cv.getContext("2d"), hint = box.querySelector(".padhint"), msg = box.querySelector(".msg");
    let drawing = false, drawn = false, last = null;
    const size = () => {
      const r = cv.getBoundingClientRect(), k = window.devicePixelRatio || 1; if(!r.width) return;
      cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k);
      ctx.setTransform(k,0,0,k,0,0); ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = 2.6; ctx.strokeStyle = "#0b1f3a";
      drawn = false; hint.style.display = "";
    };
    const pt = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
    size();
    cv.addEventListener("pointerdown", e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); drawing = true; last = pt(e);
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, 7); ctx.fillStyle = "#0b1f3a"; ctx.fill(); drawn = true; hint.style.display = "none"; });
    cv.addEventListener("pointermove", e => { if(!drawing) return; const p = pt(e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
    ["pointerup","pointercancel"].forEach(t => cv.addEventListener(t, () => drawing = false));
    box.querySelector(".b-clear").onclick = size;
    const cancel = box.querySelector(".b-cancel"); if(cancel) cancel.onclick = () => { resign.delete(n); rerender(); };
    const save = box.querySelector(".b-save");
    save.onclick = async () => {
      if(!drawn) return say(msg, "Please draw the signature first.", "err");
      const img = makeImages(cv), label = entryLabel(n);
      save.disabled = true; say(msg, "Saving…");
      try {
        if(canPublish()){
          await ghPut(imgPath(n), img.marked, `Add supervisor signature: ${label}`);
          try { await ghDel(imgPath(n, true), `Remove old clean copy: ${label}`); } catch {}   // from earlier versions
          notice[n] = "Signed successfully.";
        } else {
          const e = new Error("Signing is not set up yet. Create config.js with setup.html and upload it next to index.html."); e.setup = true; throw e;
        }
        local[n] = img.marked; ver[n] = Date.now(); resign.delete(n); rerender();
      } catch(err) { save.disabled = false; say(msg, err.setup ? err.message : "Could not save: " + err.message + ". Check the token, repository name and branch.", "err"); }
    };
  });
  root.querySelectorAll(".b-resign").forEach(b => b.onclick = () => { resign.add(+b.closest(".sig").dataset.n); delete notice[+b.closest(".sig").dataset.n]; rerender(); });
  root.querySelectorAll(".b-remove").forEach(b => b.onclick = async () => {
    const box = b.closest(".sig"), n = +box.dataset.n, msg = box.querySelector(".msg");
    if(!confirm(`Remove the saved signature for "${entryLabel(n)}"?`)) return;
    if(!canPublish()) return say(msg, `Delete ${imgPath(n)} from your repository.`, "err");
    try {
      await ghDel(imgPath(n), `Remove supervisor signature: ${entryLabel(n)}`);
      try { await ghDel(imgPath(n, true), `Remove old clean copy: ${entryLabel(n)}`); } catch {}
      delete local[n]; delete ver[n]; delete notice[n]; rerender();
    } catch(err) { say(msg, "Could not remove it: " + err.message, "err"); }
  });
}
