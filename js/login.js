// login.js: supervisor and student login (passphrase checked by decrypting the saved token).

let role = "", token = "";   // role: "supervisor" or "student" once logged in
const isSup = () => role === "supervisor", isStu = () => role === "student";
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
// ---------- Login popup (supervisor and student) ----------
const dlg = $("#loginDlg");
let want = "supervisor";
function updateBtns(){
  $("#supBtn").classList.toggle("on", isSup()); $("#supBtn span").textContent = isSup() ? "Supervisor: log out" : "Supervisor login";
  $("#stuBtn").classList.toggle("on", isStu()); $("#stuBtn span").textContent = isStu() ? "Student: log out" : "Student login";
}
function logout(){ role = ""; token = ""; resign.clear(); updateBtns(); renderHome(); rerender(); }
function openLogin(r){
  if(role) logout();
  want = r; $("#lTitle").textContent = r === "student" ? "Student login" : "Supervisor login";
  say($("#lMsg"), ""); $("#lPass").value = ""; dlg.showModal(); $("#lPass").focus();
}
$("#supBtn").onclick = () => isSup() ? logout() : openLogin("supervisor");
$("#stuBtn").onclick = () => isStu() ? logout() : openLogin("student");
$("#lCancel").onclick = () => dlg.close();
$("#loginForm").onsubmit = async e => {
  e.preventDefault();
  if(!window.crypto || !crypto.subtle) return say($("#lMsg"), "Login needs a secure page (https).", "err");
  const auth = want === "student" ? STUDENT : AUTH;
  if(!auth) return say($("#lMsg"), (want === "student" ? "Student" : "Supervisor") + " login is not set up yet. Open setup.html first.", "err");
  say($("#lMsg"), "Checking…");
  try { token = await unlock(auth, $("#lPass").value); }
  catch { return say($("#lMsg"), "Wrong passphrase.", "err"); }
  role = want; $("#lPass").value = ""; dlg.close(); updateBtns();
  if(isSup()){
    await probe();
    const todo = Array.from({length: TOTAL}, (_, i) => i + 1).find(n => DATA.weeks[n] && !isSigned(n));
    if(todo) cur = todo;
    show("weekly");     // the supervisor signs in the signature area of each week (and writes the comment under Training Summary)
  } else show("home");  // the student edits Home, Weekly Logbook and Training Summary
};