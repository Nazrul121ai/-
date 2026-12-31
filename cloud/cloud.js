// লগইন ও ক্লাউড ব্যাকআপ (Firebase Authentication + Firestore)
// অ্যাপ বা ফোন হারিয়ে গেলেও লগইন করলে সব তথ্য ফেরত আসে।
// ইন্টারনেট ছাড়া অ্যাপ আগের মতোই চলে। লগইন ও ব্যাকআপ শুধু ইন্টারনেট থাকলে হয়।
const SYNC_KEYS = ['cv', 'ledger', 'lbook', 'hist', 'circfav', 'ndq', 'hcard', 'fpdone', 'fgchk', 'nd', 'ndlay', 'remind', 'meds', 'dsg', 'sos', 'streak', 'best', 'daily', 'paperlinks', 'dark', 'lang', 'remoteJobs', 'ucolor', 'uzoom', 'notes', 'noresume', 'rmx', 'mess', 'rent', 'pad', 'p45star','arm','vis','thm','office','cr','htUser','htFav'];
const CLOUD_ON = () => !!(typeof FIREBASE_CONFIG !== 'undefined' && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
let _fb = null, _user = null, _pushT = null, _restoring = false;

async function fb() {
  if (_fb) return _fb;
  if (window.__FB_MOCK) { _fb = window.__FB_MOCK; }
  else {
    const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
    const [app, auth, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const a = app.initializeApp(FIREBASE_CONFIG);
    _fb = {auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs, app: a};
  }
  _fb.A.onAuthStateChanged(_fb.auth, u => { _user = u; });
  return _fb;
}
// ক্লাউডে আগে লগইন ছিল কি না, ইন্টারনেট ছাড়াই জানার জন্য
function cloudInfo() { try { return JSON.parse(localStorage.getItem('cloudInfo') || 'null'); } catch (e) { return null; } }
function setCloudInfo(o) { try { o ? localStorage.setItem('cloudInfo', JSON.stringify(o)) : localStorage.removeItem('cloudInfo'); } catch (e) {} }

// ফোন নম্বরকে লগইন আইডিতে রূপান্তর (ওটিপি ছাড়া)
function loginEmail(id) {
  id = String(id || '').trim();
  if (id.includes('@')) return id.toLowerCase();
  let d = id.replace(/[০-৯]/g, c => '০১২৩৪৫৬৭৮৯'.indexOf(c)).replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  if (!/^01\d{9}$/.test(d)) return '';
  return d + '@chalokbhai.app';
}
function cloudErr(e) {
  const c = (e && e.code) || '';
  const m = {
    'rec/none': 'এই নম্বরে কোনো জিমেইল জোড়া নেই। (আগে জিমেইল ছাড়া খোলা অ্যাকাউন্ট হলে অ্যাডমিনকে জানান।)', 'rec/gmail': 'মোবাইল নম্বর দিয়ে খুলতে একটা সঠিক জিমেইল দিতে হবে। (পাসওয়ার্ড ভুললে ওখানে লিংক যাবে)', 'rec/used': 'এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট খোলা আছে। লগইন করুন।',
    'auth/email-already-in-use': 'এই আইডি দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। লগইন করুন।',
    'auth/invalid-credential': 'আইডি বা পাসওয়ার্ড ভুল।', 'auth/wrong-password': 'আইডি বা পাসওয়ার্ড ভুল।', 'auth/user-not-found': 'আইডি বা পাসওয়ার্ড ভুল।',
    'auth/weak-password': 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।', 'auth/invalid-email': 'সঠিক মোবাইল নম্বর বা ইমেইল দিন।',
    'auth/network-request-failed': 'ইন্টারনেট সংযোগ নেই। সংযোগ চালু করে আবার চেষ্টা করুন।', 'auth/too-many-requests': 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    'auth/requires-recent-login': 'নিরাপত্তার জন্য পাসওয়ার্ড দিয়ে আবার নিশ্চিত করুন।'
  };
  return m[c] || ('কিছু একটা ভুল হয়েছে (' + (c || (e && e.message) || 'অজানা') + ')');
}

const CL_EX = k => k === 'books' || k === 'trip76' || k.indexOf('bk:') === 0;
function snapshotData() { const o = {}; SYNC_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; }); try { Object.keys(localStorage).filter(CL_EX).forEach(k => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; }); } catch (e) {} return o; }
// এই ফোনের সব স্থানীয় তথ্য সরানো (নতুন অ্যাপের মতো)
function cloudWipeLocal() {
  _restoring = true;
  try { SYNC_KEYS.concat(['scs', 'scCur', 'scsUid', 'mudiItems', 'messShare', 'pin']).forEach(k => localStorage.removeItem(k)); Object.keys(localStorage).filter(CL_EX).forEach(k => localStorage.removeItem(k)); } catch (e) {} finally { _restoring = false; }
}

async function cloudPush() {
  if (!CLOUD_ON() || _restoring) return false;
  const f = await fb(); const u = f.auth.currentUser; if (!u) return false;
  await f.F.setDoc(f.F.doc(f.db, 'users', u.uid), {name: (cloudInfo() || {}).name || '', data: snapshotData(), updatedAt: f.F.serverTimestamp()}, {merge: true});
  const ci = cloudInfo() || {}; ci.last = Date.now(); setCloudInfo(ci);
  return true;
}
function schedulePush() {
  if (!cloudInfo() || !CLOUD_ON()) return;
  clearTimeout(_pushT); _pushT = setTimeout(() => { cloudPush().catch(() => {}); }, 4000);
}
// স্থানীয় ডেটা বদলালেই (লগইন থাকলে) নিজে থেকে ব্যাকআপ হবে
(function () {
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { orig.call(this, k, v); if (this === window.localStorage && SYNC_KEYS.includes(k) && !_restoring) schedulePush(); };
})();

async function cloudRestore() {
  const f = await fb(); const u = f.auth.currentUser; if (!u) throw {code: 'auth/user-not-found'};
  const snap = await f.F.getDoc(f.F.doc(f.db, 'users', u.uid));
  if (!snap.exists()) { await cloudPush(); return 'new'; }
  const data = (snap.data() || {}).data || {}; _restoring = true;
  try { Object.keys(data).forEach(k => { if ((SYNC_KEYS.includes(k) || CL_EX(k)) && typeof data[k] === 'string') localStorage.setItem(k, data[k]); }); } finally { _restoring = false; }
  const nm = (snap.data() || {}).name; if (nm) { const ci = cloudInfo() || {}; ci.name = nm; setCloudInfo(ci); }
  return 'restored';
}

// অন্য অ্যাকাউন্টে ঢুকলে আগের অ্যাকাউন্টের তথ্য যেন মিশে না যায়
function cloudSwitchGuard(uid) {
  try {
    const prev = localStorage.getItem('cloudLastUid');
    if (prev && prev !== uid) {
      try { if (typeof snCollect === 'function') snPutNow(snCollect(), '👤 অ্যাকাউন্ট বদলের আগের কপি'); } catch (e) {}
      cloudWipeLocal();
    }
    localStorage.setItem('cloudLastUid', uid);
  } catch (e) {}
}
// মোবাইল নম্বর -> (জোড়া জিমেইল) খোঁজা; phoneIdx/{নম্বর} = {email, uid}
const phKey = id => { const e = loginEmail(id); return e && e.endsWith('@chalokbhai.app') ? e.split('@')[0] : ''; };
async function phIdx(id) { const k = phKey(id); if (!k) return null; const f = await fb(); try { const d = await f.F.getDoc(f.F.doc(f.db, 'phoneIdx', k)); return d.exists() ? d.data() : null; } catch (e) { return null; } }
const maskEm = e => { const [a, b] = String(e || '').split('@'); return (a || '').slice(0, 2) + '****@' + (b || ''); };
async function cloudSignup(name, id, pw, gmail) {
  let email = loginEmail(id); if (!email) throw {code: 'auth/invalid-email'};
  const k = phKey(id), f = await fb();
  if (k) { gmail = String(gmail || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(gmail)) throw {code: 'rec/gmail'}; if (await phIdx(id)) throw {code: 'rec/used'}; email = gmail; }
  const cred = await f.A.createUserWithEmailAndPassword(f.auth, email, pw); cloudSwitchGuard(cred.user.uid);
  if (k) { try { await f.F.setDoc(f.F.doc(f.db, 'phoneIdx', k), {email, uid: cred.user.uid}); } catch (e) { console.error('phoneIdx', e); } try { await f.A.sendEmailVerification(cred.user); } catch (e) { } }
  setCloudInfo({id: String(id).trim(), name: name || '', uid: cred.user.uid, last: 0}); await cloudPush(); return cred.user;
}
async function cloudLogin(id, pw) {
  const email = loginEmail(id); if (!email) throw {code: 'auth/invalid-email'};
  const f = await fb(); let cred; const ix = await phIdx(id);
  if (ix && ix.email) { try { cred = await f.A.signInWithEmailAndPassword(f.auth, ix.email, pw); } catch (e) { try { cred = await f.A.signInWithEmailAndPassword(f.auth, email, pw); } catch (e2) { throw e; } } }
  else cred = await f.A.signInWithEmailAndPassword(f.auth, email, pw); cloudSwitchGuard(cred.user.uid);
  setCloudInfo({id: String(id).trim(), name: '', uid: cred.user.uid, last: 0});
  const r = await cloudRestore(); const ci = cloudInfo() || {}; ci.last = Date.now(); setCloudInfo(ci); return r;
}
async function cloudLogout() {
  const f = await fb();
  if (CLOUD_ON() && f.auth.currentUser) { try { await cloudPush(); } catch (e) { throw {code: 'auth/network-request-failed'}; } } // আগে ক্লাউডে তুলে রাখা
  try { if (typeof snCollect === 'function') await snPutNow(snCollect(), '🚪 লগআউটের আগের কপি'); } catch (e) {}
  await f.A.signOut(f.auth); setCloudInfo(null); cloudWipeLocal(); try { localStorage.removeItem('cloudLastUid'); } catch (e) {}
  setTimeout(() => location.reload(), 300);
}
async function cloudReset(id) {
  let email = loginEmail(id); if (!email) throw {code: 'auth/invalid-email'}; const f = await fb();
  if (!String(id).includes('@')) { const ix = await phIdx(id); if (!ix || !ix.email) throw {code: 'rec/none'}; email = ix.email; }
  await f.A.sendPasswordResetEmail(f.auth, email); return email;
}
async function cloudDelete(pw) {
  const f = await fb(); const u = f.auth.currentUser; if (!u) return;
  const cred = f.A.EmailAuthProvider.credential(u.email, pw); await f.A.reauthenticateWithCredential(u, cred);
  const D = (...a) => f.F.deleteDoc(f.F.doc(f.db, ...a)).catch(() => {}); // নিজের অন্য সব তথ্যও মোছা
  { const pk = phKey((cloudInfo() || {}).id); if (pk) await D('phoneIdx', pk); } await D('makers', u.uid, 'priv', 'c'); await D('makers', u.uid); await D('seekers', u.uid); await D('profiles', u.uid);
  await f.F.deleteDoc(f.F.doc(f.db, 'users', u.uid)); await f.A.deleteUser(u); setCloudInfo(null);
}

// ---------- পেজ ----------
function cloudBusy(msg) { const b = document.getElementById('cmsg'); if (b) { b.style.display = 'block'; b.innerHTML = esc(msg); } }
function accountPage() {
  tab = 'profile';
  const ci = cloudInfo(); const on = CLOUD_ON();
  let body;
  if (!on) body = `<div class="warn" style="margin:0 0 10px">লগইন ও ক্লাউড ব্যাকআপ এখনো চালু করা হয়নি। অ্যাপের নির্মাতাকে SETUP.md অনুযায়ী Firebase সেটআপ করতে হবে। এর মধ্যে আপনার সব তথ্য এই ফোনেই সংরক্ষিত থাকছে।</div>`;
  else if (ci) body = `<div class="cvcard" style="margin:0 0 12px"><b>👤 ${esc(ci.name || ci.id)}</b><div>আইডি: ${esc(ci.id)}</div><div>শেষ ব্যাকআপ: ${ci.last ? new Date(ci.last).toLocaleString() : 'এখনো হয়নি'}</div></div>
    <div class="warn" style="margin:0 0 10px;background:#ecfdf5;border-color:#6ee7b7;color:#065f46">✅ লগইন করা আছে। আপনার সিভি, আয়-খরচ, রিমাইন্ডার ও অন্য তথ্য নিজে থেকে ব্যাকআপ হয়। নতুন ফোনে একই আইডি দিয়ে লগইন করলে সব ফিরে পাবেন।</div>
    <div id="cmsg" class="warn" style="display:none;margin:0 0 10px"></div>
    <div class="cx"><button class="btn sm" onclick="doBackup()">এখনই ব্যাকআপ নিন</button> <button class="btn sm" style="background:#475569" onclick="doRestore()">ব্যাকআপ থেকে ফিরিয়ে আনুন</button>
      <div style="margin-top:10px"><button class="btn sm" style="background:#dc2626" onclick="doLogout()">লগআউট</button></div></div>
    <div class="cx"><b>অ্যাকাউন্ট মুছে ফেলুন</b><div style="font-size:13px;color:#666">আপনার ক্লাউডের সব তথ্য মুছে যাবে। এই ফোনের তথ্য থাকবে।</div>
      <input class="inp" id="dpw" type="password" placeholder="পাসওয়ার্ড"><button class="btn sm" style="background:#dc2626" onclick="doDelete()">অ্যাকাউন্ট মুছে ফেলুন</button></div>`;
  else body = `<div class="warn" style="margin:0 0 10px">লগইন করে রাখলে অ্যাপ মুছে গেলে বা ফোন হারালেও নতুন ফোনে লগইন করে সব তথ্য ফিরে পাবেন।</div>
    <div id="cmsg" class="warn" style="display:none;margin:0 0 10px"></div>
    <div class="cx"><b>লগইন</b>
      <input class="inp" id="cid" placeholder="মোবাইল নম্বর বা ইমেইল" autocomplete="username"><input class="inp" id="cpw" type="password" placeholder="পাসওয়ার্ড" autocomplete="current-password">
      <button class="btn sm" onclick="doLogin()">লগইন</button> <a href="#" style="font-size:13px" onclick="doReset();return false">পাসওয়ার্ড ভুলে গেছেন?</a></div>
    <div class="cx"><b>নতুন অ্যাকাউন্ট</b>
      <input class="inp" id="sname" placeholder="আপনার নাম (সাইন আপের জন্য)"><input class="inp" id="sid" placeholder="মোবাইল নম্বর বা ইমেইল"><input class="inp" id="sgm" type="email" placeholder="জিমেইল (মোবাইল নম্বর দিলে বাধ্যতামূলক)" autocomplete="email"><input class="inp" id="spw" type="password" placeholder="পাসওয়ার্ড" autocomplete="new-password">
      <button class="btn sm" onclick="doSignup()">নতুন অ্যাকাউন্ট</button>
      <div style="font-size:12px;color:#777;margin-top:6px">⚠️ সঠিক জিমেইল দিন। পাসওয়ার্ড ভুলে গেলে ওই জিমেইলেই রিসেটের লিংক যাবে। ভুল জিমেইল দিলে পাসওয়ার্ড ফেরত পাবেন না। পাসওয়ার্ডও লিখে রাখুন।</div></div>`;
  render(pageHead('লগইন ও ব্যাকআপ') + hero('☁️', ci ? 'আপনার অ্যাকাউন্ট' : 'লগইন ও ব্যাকআপ', ci ? 'আপনার তথ্য নিরাপদে জমা হচ্ছে' : 'ফোন হারালেও সব তথ্য ফিরে পাবেন') + '<div class="pad">' + body + '</div>');
}
async function guard(fn, busy) {
  try { cloudBusy(busy || '⏳ অপেক্ষা করুন...'); await fn(); } catch (e) { cloudBusy('⚠️ ' + cloudErr(e)); }
}
function afterAuth(r) {
  if (r === 'restored') { try { alert('ব্যাকআপ থেকে আপনার তথ্য ফিরে এসেছে।'); } catch (e) {} }
  try { stack.length = 0; home(); } catch (e) { accountPage(); }
}
function doLogin() { const id = document.getElementById('cid').value, pw = document.getElementById('cpw').value; if (!id || !pw) return cloudBusy('⚠️ আইডি ও পাসওয়ার্ড দিন।'); guard(async () => { afterAuth(await cloudLogin(id, pw)); }, '⏳ লগইন হচ্ছে...'); }
function doSignup() {
  const n = document.getElementById('sname').value.trim(), id = document.getElementById('sid').value, pw = document.getElementById('spw').value;
  if (!n || !id || !pw) return cloudBusy('⚠️ নাম, আইডি ও পাসওয়ার্ড দিন।');
  if (pw.length < 6) return cloudBusy('⚠️ পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।');
  const gm = (document.getElementById('sgm') || {}).value || ''; if (!String(id).includes('@') && !gm.trim()) return cloudBusy('⚠️ জিমেইল দিন — পাসওয়ার্ড ভুললে ওখানে লিংক যাবে।');
  guard(async () => { await cloudSignup(n, id, pw, gm); try { alert('অ্যাকাউন্ট তৈরি হয়েছে। আপনার তথ্য এখন থেকে নিজে থেকে ব্যাকআপ হবে।'); } catch (e) {} try { stack.length = 0; home(); } catch (e) { accountPage(); } }, '⏳ অ্যাকাউন্ট তৈরি হচ্ছে...');
}
function doReset() { const id = document.getElementById('cid').value; if (!String(id).trim()) return cloudBusy('⚠️ উপরের ঘরে মোবাইল নম্বর বা ইমেইল লিখুন, তারপর এটা চাপুন।'); guard(async () => { const em = await cloudReset(id); cloudBusy('✅ পাসওয়ার্ড রিসেটের লিংক ' + maskEm(em) + ' ঠিকানায় পাঠানো হয়েছে। জিমেইল খুলে (স্প্যাম ফোল্ডারও দেখুন) লিংকে চাপুন।'); }); }
function doBackup() { guard(async () => { await cloudPush(); accountPage(); cloudBusy('✅ ব্যাকআপ হয়েছে।'); }, '⏳ ব্যাকআপ হচ্ছে...'); }
function doRestore() { if (!confirm('ক্লাউডের তথ্য দিয়ে এই ফোনের তথ্য বদলে যাবে। চালিয়ে যাবেন?')) return; guard(async () => { await cloudRestore(); accountPage(); cloudBusy('✅ তথ্য ফিরিয়ে আনা হয়েছে।'); }, '⏳ ফিরিয়ে আনা হচ্ছে...'); }
function doLogout() { guard(async () => { await cloudLogout(); accountPage(); }); }
function doDelete() { const pw = document.getElementById('dpw').value; if (!pw) return cloudBusy('⚠️ পাসওয়ার্ড দিন।'); if (!confirm('অ্যাকাউন্ট ও ক্লাউডের সব তথ্য স্থায়ীভাবে মুছে যাবে। নিশ্চিত?')) return; guard(async () => { await cloudDelete(pw); accountPage(); alert('অ্যাকাউন্ট মুছে ফেলা হয়েছে।'); }); }

// প্রথমবার অ্যাপ খুললে একবার লগইনের কথা মনে করানো (শুধু Firebase চালু থাকলে)
function loginNudge() {
  if (!CLOUD_ON() || cloudInfo() || location.hash === '#admin') return;
  let seen = false; try { seen = localStorage.getItem('nudged') === '1'; } catch (e) {}
  if (seen) return;
  try { localStorage.setItem('nudged', '1'); } catch (e) {}
  showModal(`<div style="text-align:center"><div style="font-size:48px">☁️</div><h3>লগইন করে ডেটা সুরক্ষিত রাখুন</h3><p>ফোন হারালে বা অ্যাপ মুছে গেলেও লগইন করে সব তথ্য ফিরে পাবেন।</p>
    <button class="btn" onclick="closeModal();open_('account')">লগইন করুন</button> <button class="btn" style="background:#64748b" onclick="closeModal()">পরে</button></div>`);
}

// প্রতিদিন অ্যাপ খুললে (১২ ঘণ্টার বেশি আগের ব্যাকআপ হলে) নিজে থেকে ব্যাকআপ
(function () {
  const dayPush = () => { if (window.__SAFE) return; try { const ci = cloudInfo(); if (ci && CLOUD_ON() && Date.now() - (ci.last || 0) > 12 * 3600 * 1000) cloudPush().catch(() => {}); } catch (e) {} };
  setTimeout(dayPush, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(dayPush, 1500); });
})();

// লগইন পাতা: সহজ কার্ড (লগইন / নতুন অ্যাকাউন্ট ট্যাব)
(function () {
  if (window.__SAFE || typeof accountPage !== 'function') return;
  const ap = accountPage;
  window.accountPage = accountPage = function () {
    const r = ap.apply(this, arguments);
    try {
      const li = document.getElementById('cid'), si = document.getElementById('sid');
      if (!li || !si) return r;
      const lc = li.closest('.cx'), sc = si.closest('.cx'); if (!lc || !sc || document.getElementById('lgTabs')) return r;
      const st = document.createElement('style'); st.textContent = '#lgTabs{display:flex;background:#eef2f7;border-radius:14px;padding:4px;margin:0 0 12px}#lgTabs b{flex:1;text-align:center;padding:11px 6px;border-radius:11px;font-size:16px;color:#64748b;cursor:pointer}#lgTabs b.on{background:#fff;color:#0f766e;box-shadow:0 1px 5px #0002}.lgx{border-radius:20px!important;padding:16px!important;box-shadow:0 3px 14px #0001!important}.lgx .inp{height:50px;border-radius:14px;font-size:16px}.lgx .btn{width:100%;height:50px;border-radius:14px;font-size:17px;margin-top:6px}.lgx>b{display:none}';
      document.head.appendChild(st);
      lc.classList.add('lgx'); sc.classList.add('lgx');
      const t = document.createElement('div'); t.id = 'lgTabs'; t.innerHTML = '<b class="on" data-t="l">🔑 লগইন</b><b data-t="s">✨ নতুন অ্যাকাউন্ট</b>';
      lc.parentNode.insertBefore(t, lc); sc.style.display = 'none';
      t.onclick = e => { const k = e.target.dataset && e.target.dataset.t; if (!k) return; t.querySelectorAll('b').forEach(x => x.classList.toggle('on', x.dataset.t === k)); lc.style.display = k === 'l' ? '' : 'none'; sc.style.display = k === 's' ? '' : 'none'; };
    } catch (e) { console.error(e); }
    return r;
  };
})();
