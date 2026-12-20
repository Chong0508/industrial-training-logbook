// data.js: your content (DATA), date calculations and small helpers shared by every file.
// Edit the DATA block below. Loaded first.

/* ===== EDIT YOUR CONTENT HERE ===== */
const DATA = {
  personal: {
    "Full name": "Your full name",
    "Matric no.": "Your matric number",
    "Programme": "Bachelor of Information Technology",
    "University": "Universiti Utara Malaysia",
    "Faculty supervisor": "Name of lecturer",
    "Hand-phone": "Your hand-phone number",
    "Email": "Your email address"
  },
  company: {
    "Name": "Coherent Malaysia Sdn. Bhd.",
    "Location": "Chemor, Perak, Malaysia",
    "Department": "Test and Development Team",
    "Section": "Driver Development",
    "Supervisor": "Name of company supervisor",
    "Supervisor phone": "Supervisor hand-phone number",
    "Supervisor email": "Supervisor email address",
    "About": "Add a short description of the company"
  },
  start: "2026-09-21", end: "2027-03-22",
  weeks: {
    1: { activities: "Write what you did this week here.",
         outcomes: "Introduction to the company, department and workplace, and initial exposure to software testing activities." },
    2: { activities: "Write what you did this week here.",
         outcomes: "Learning the MPI Tester, ParTest and MultiUploaderV5, with initial troubleshooting experience." }
  },
  summary: {
    overview: "Write a short overview of your whole training here.",
    skills: ["Software testing", "Technical troubleshooting", "Professional communication"],
    challenges: ["Describe a challenge you faced and how you handled it"],
    conclusion: "Write your conclusion here.",
    comment: "" // written by the supervisor after logging in
  }
};
/* The supervisor signs in each signature area. Week n is saved automatically as images/image-NN.png
   (week 1 = image-01 ...) and the final approval as images/image-final.png. */
/* ================================== */

const $ = s => document.querySelector(s);
const DAY = 864e5;
const fmt = d => d.toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric", timeZone:"UTC"});
const short = d => d.toLocaleDateString("en-GB", {day:"numeric", month:"short", timeZone:"UTC"});
const wkStart = n => new Date(START.getTime() + (n-1)*7*DAY);
// Week n runs Monday to Friday, but the last week stops on the end date (so a Monday end date is week 27 on its own)
const wkEnd = n => new Date(Math.min(wkStart(n).getTime() + 4*DAY, END.getTime()));
const range = n => { const a = wkStart(n), b = wkEnd(n); return +a === +b ? fmt(a) : fmt(a) + " – " + fmt(b); };
const railRange = n => { const a = wkStart(n), b = wkEnd(n);
  return +a === +b ? fmt(a) : a.getUTCFullYear() === b.getUTCFullYear() ? short(a) + " – " + fmt(b) : fmt(a) + " – " + fmt(b); };
// Start date to end date (both days count): total days, weeks (a part week counts as a week) and working days
function spanInfo(st, en){
  const a = new Date(st), b = new Date(en); if(isNaN(a) || isNaN(b)) return null;
  const days = Math.round((b - a) / DAY) + 1; if(days < 1) return null;
  let work = 0; for(let i = 0; i < days; i++){ const d = new Date(a.getTime() + i*DAY).getUTCDay(); if(d > 0 && d < 6) work++; }
  return {days, weeks: Math.ceil(days / 7), full: Math.floor(days / 7), rem: days % 7, work};
}
function calcParts(i){
  if(!i) return [`<strong>—</strong><span>The end date must be on or after the start date</span>`, `<strong>—</strong><span>Working days</span>`];
  const part = `${i.full} week${i.full === 1 ? "" : "s"}` + (i.rem ? ` and ${i.rem} day${i.rem === 1 ? "" : "s"}` : "");
  return [`<strong>${i.weeks} weeks</strong><span>Total duration: ${part} (${i.days} days)</span>`, `<strong>${i.work} days</strong><span>Working days, Monday to Friday</span>`];
}
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const rows = o => Object.entries(o).map(([k,v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
let START, END, TOTAL, P, C, S, rec;
const FINAL = 9999;   // fixed id of the final approval, so it never moves when the training dates (and week count) change
function derive(){   // recompute everything that depends on DATA (it changes when the student edits or data.json loads)
  START = new Date(DATA.start); END = new Date(DATA.end);
  TOTAL = Math.max(1, (spanInfo(DATA.start, DATA.end) || {weeks: 1}).weeks);
  P = DATA.personal; C = DATA.company; S = DATA.summary; rec = Object.keys(DATA.weeks).map(Number);
}
derive();

const pad2 = n => String(n).padStart(2, "0");
const say = (el, text, kind) => { if(el){ el.textContent = text; el.classList.remove("ok", "err"); el.classList.add("msg"); if(kind) el.classList.add(kind); } };