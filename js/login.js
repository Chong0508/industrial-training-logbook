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

// ---------- Start ----------
document.body.classList.add("booting");
loadData().finally(() => {
  derive(); renderHome(); buildPrintOpts();
  cur = rec.length ? Math.max(...rec) : 1; buildList();
  document.body.classList.remove("booting");
});
