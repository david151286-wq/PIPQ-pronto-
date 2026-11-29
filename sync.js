/* Eleva — sincronização com o Firebase da igreja.
 *
 * Modelo:
 *   config/setup                       trava: a igreja só é criada uma vez
 *   admins/<email>                     administradores da igreja (criam ministérios)
 *   memberships/<email>/ministries/<id> em quais ministérios a pessoa entra
 *   ministries/<id>/...                dados de cada ministério (acessos, escalas, músicas...)
 *
 * O app abre um ministério por vez (eleva.active). Trocar de ministério recarrega a página.
 */
(function () {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';
  const APP = window.APP_CONFIG || {};

  /* ---------- armazenamento local seguro ---------- */
  function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* ignore */ } }
  function lsDel(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
  function lsJSON(key) { try { return JSON.parse(lsGet(key) || 'null'); } catch (e) { return null; } }

  const MINISTRY = lsGet('eleva.active') || APP.ministryId || '';
  const PROFILE_KEY = 'eleva.profile';
  const CLOUD_KEY = 'eleva.cloud.' + MINISTRY;
  const ACCESS_KEY = 'eleva.access';
  const DEVICE_KEY = 'eleva.device';
  const CONFIG_KEY = 'eleva.firebase';

  /* ---------- configuração do Firebase (colada no app ou em firebase-config.js) ---------- */
  function parseFirebaseConfig(text) {
    const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
    const out = {};
    keys.forEach((key) => {
      const m = String(text || '').match(new RegExp('[\'"]?' + key + '[\'"]?\\s*:\\s*[\'"]([^\'"]+)[\'"]'));
      if (m) out[key] = m[1].trim();
    });
    if (!out.apiKey || !out.projectId || !out.appId) return null;
    if (!out.authDomain) out.authDomain = out.projectId + '.firebaseapp.com';
    return out;
  }

  const CONFIG = Object.assign({}, window.FIREBASE_CONFIG || {}, lsJSON(CONFIG_KEY) || {});
  function configured() {
    return !!(CONFIG.apiKey && CONFIG.projectId && String(CONFIG.apiKey).indexOf('COLE') !== 0);
  }

  /* ---------- utilidades ---------- */
  function bridge() { return window.ElevaApp; }
  function data() { return window.DATA; }
  function state() { const app = bridge(); return app ? app.state : null; }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function todayISO() {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function slug(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'ministerio';
  }
  function b64encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64decode(text) {
    const pad = text.length % 4 ? '='.repeat(4 - (text.length % 4)) : '';
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  const ALL_PERMS = ['escalas', 'avisos', 'repertorio', 'membros'];
  const ROLE_PRESETS = {
    admin: { admin: true, perms: { escalas: true, avisos: true, repertorio: true, membros: true } },
    lider: { admin: false, perms: { escalas: true, avisos: true, repertorio: true, membros: true } },
    membro: { admin: false, perms: { escalas: false, avisos: false, repertorio: false, membros: false } }
  };
  function permsOf(entry, admin) {
    const out = {};
    ALL_PERMS.forEach((p) => { out[p] = !!admin || !!(entry && entry.perms && entry.perms[p] === true); });
    return out;
  }

  const STATUS_TEXT = {
    unconfigured: 'Ainda não conectado ao Firebase.',
    checking: 'Verificando...',
    signedout: 'Entre com sua conta Google para sincronizar.',
    setup: 'Falta criar a conta da sua igreja.',
    pending: 'Conta ainda não liberada em nenhum ministério.',
    nomin: 'A igreja ainda não tem ministérios.',
    online: 'Sincronizado com a equipe.',
    offline: 'Sem internet — vai sincronizar quando voltar.',
    error: 'Não consegui sincronizar agora.'
  };

  let F = null;
  let firebaseApp = null;
  let auth = null;
  let firestore = null;
  let listening = false;
  let unsubs = [];
  let watching = {};
  let allowedUnsub = null;
  let adminsUnsub = null;
  let memUnsub = null;
  let refreshQueued = false;

  /* ---------- cache de acesso (abrir offline sem perder o papel) ---------- */
  const cachedAccess = lsJSON(ACCESS_KEY);

  const api = {
    enabled: false,
    status: configured() ? 'checking' : 'unconfigured',
    error: '',
    uid: null,
    email: '',
    displayName: '',
    profile: lsJSON(PROFILE_KEY),
    churchExists: false,
    churchName: '',
    churchAdmin: false,
    ministries: (cachedAccess && cachedAccess.ministries) || [],
    allowed: false,
    isAdmin: false,
    perms: {},
    allowedList: [],
    adminsList: [],
    fonte: 'app',
    ministryId: MINISTRY,
    config: CONFIG
  };

  api.can = function (perm) { return !!(api.isAdmin || (api.perms && api.perms[perm])); };
  api.hasAdminArea = function () {
    return !!(api.allowed && (api.isAdmin || api.churchAdmin || ALL_PERMS.some((p) => api.perms && api.perms[p])));
  };
  api.parseFirebaseConfig = parseFirebaseConfig;
  api._util = { b64encode: b64encode, b64decode: b64decode, slug: slug, ROLE_PRESETS: ROLE_PRESETS, ALL_PERMS: ALL_PERMS };

  /* ---------- atualização de tela ---------- */
  function refreshAll() {
    if (!bridge() || refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
      refreshQueued = false;
      const app = bridge();
      if (app) app.refresh();
    });
  }

  function refreshPanel() {
    if (!document.querySelector('[data-sync-panel]')) return;
    const active = document.activeElement;
    const sheet = document.getElementById('sheet');
    if (active && sheet && sheet.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) return;
    showPanel();
  }

  function setStatus(status) {
    api.status = status;
    refreshAll();
    refreshPanel();
  }

  function fail(where, err) {
    const code = (err && err.code) || '';
    api.error = where + ': ' + (code || (err && err.message) || 'erro');
    if (window.console) console.warn('[sync]', where, err);
    if (code === 'permission-denied') api.error += ' (as regras do Firestore não foram publicadas ou não permitem esta ação)';
  }

  /* ---------- carregar o Firebase ---------- */
  async function load() {
    const [appMod, authMod, dbMod] = await Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js')
    ]);
    F = { app: appMod, auth: authMod, db: dbMod };
    firebaseApp = F.app.initializeApp(CONFIG);
    auth = F.auth.getAuth(firebaseApp);
    try {
      firestore = F.db.initializeFirestore(firebaseApp, {
        localCache: F.db.persistentLocalCache({ tabManager: F.db.persistentMultipleTabManager() })
      });
    } catch (e) {
      firestore = F.db.getFirestore(firebaseApp);
    }
  }

  async function main() {
    if (!configured()) { api.status = 'unconfigured'; refreshAll(); return; }
    api.enabled = true;
    try {
      await load();
    } catch (err) {
      fail('carregar o Firebase', err);
      setStatus(navigator.onLine ? 'error' : 'offline');
      return;
    }
    try { await F.auth.getRedirectResult(auth); } catch (err) { fail('login', err); }
    F.auth.onAuthStateChanged(auth, (user) => {
      detachAll();
      api.allowed = false; api.isAdmin = false; api.perms = {}; api.allowedList = []; api.adminsList = [];
      if (!user) {
        api.uid = null; api.email = ''; api.displayName = '';
        setStatus('signedout');
        return;
      }
      api.uid = user.uid;
      api.email = String(user.email || '').toLowerCase();
      api.displayName = user.displayName || api.email.split('@')[0];
      if (api.profile && api.profile.uid && api.profile.uid !== user.uid) {
        api.profile = null;
        lsDel(PROFILE_KEY);
      }
      afterSignIn();
    });
  }

  /* ---------- entrar na conta ---------- */
  async function afterSignIn() {
    setStatus('checking');
    const { doc, getDoc } = F.db;
    let failed = false;
    try {
      const setup = await getDoc(doc(firestore, 'config', 'setup'));
      api.churchExists = setup.exists();
      api.churchName = api.churchExists ? ((setup.data() || {}).churchName || '') : '';
      if (!api.churchExists) {
        api.churchAdmin = false; api.ministries = [];
        setStatus('setup');
        return;
      }
      const adm = await getDoc(doc(firestore, 'admins', api.email));
      api.churchAdmin = adm.exists();
      await loadMinistries();
      saveAccessCache();
    } catch (err) {
      failed = true;
      fail('verificar a igreja', err);
    }
    if (failed) {
      const cached = lsJSON(ACCESS_KEY);
      if (cached && cached.email === api.email) {
        api.churchExists = true;
        api.churchAdmin = !!cached.churchAdmin;
        api.ministries = cached.ministries || [];
      } else {
        setStatus(navigator.onLine ? 'error' : 'offline');
        return;
      }
    }
    chooseMinistry();
  }

  function ministryInfo(id, value) {
    const v = value || {};
    return { id: id, name: v.name || id, logoTitle: v.logoTitle || '', logoSub: v.logoSub || 'Louvor' };
  }

  async function loadMinistries() {
    const { collection, getDocs, getDoc, doc } = F.db;
    const out = [];
    if (api.churchAdmin) {
      const snap = await getDocs(collection(firestore, 'ministries'));
      snap.forEach((item) => out.push(ministryInfo(item.id, item.data())));
    } else {
      const mem = await getDocs(collection(firestore, 'memberships', api.email, 'ministries'));
      await Promise.all(mem.docs.map(async (item) => {
        try {
          const d = await getDoc(doc(firestore, 'ministries', item.id));
          if (d.exists()) out.push(ministryInfo(d.id, d.data()));
        } catch (e) { /* sem acesso a este */ }
      }));
    }
    out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    api.ministries = out;
  }

  function saveAccessCache(entry) {
    const cur = lsJSON(ACCESS_KEY);
    const entries = (cur && cur.email === api.email && cur.entries) || {};
    if (entry && MINISTRY) entries[MINISTRY] = entry;
    lsSet(ACCESS_KEY, JSON.stringify({ email: api.email, churchAdmin: api.churchAdmin, ministries: api.ministries, entries: entries }));
  }

  function chooseMinistry() {
    const list = api.ministries;
    if (MINISTRY && list.some((m) => m.id === MINISTRY)) { activate(); return; }
    if (list.length) { api.setActive(list[0].id); return; }
    api.allowed = false; api.isAdmin = false; api.perms = {};
    if (api.churchAdmin) {
      setStatus('nomin');
    } else {
      setStatus('pending');
      watchMemberships();
    }
    if (api.churchAdmin) watchChurchAdmins();
  }

  // quem ainda não foi liberado: entra sozinho quando o administrador cadastrar o e-mail
  function watchMemberships() {
    if (memUnsub || !firestore || !api.email) return;
    const { collection, onSnapshot } = F.db;
    memUnsub = onSnapshot(collection(firestore, 'memberships', api.email, 'ministries'), (snap) => {
      if (!snap.size) return;
      if (memUnsub) { memUnsub(); memUnsub = null; }
      afterSignIn();
    }, () => { memUnsub = null; });
  }

  async function activate() {
    const { doc, getDoc } = F.db;
    let entry = null;
    let failed = false;
    if (!api.churchAdmin) {
      try {
        const snap = await getDoc(doc(firestore, 'ministries', MINISTRY, 'allowed', api.email));
        entry = snap.exists() ? (snap.data() || {}) : null;
        if (entry) saveAccessCache({ admin: entry.admin === true, perms: entry.perms || {} });
      } catch (err) {
        failed = true;
        fail('verificar acesso', err);
      }
      if (failed) {
        const cached = lsJSON(ACCESS_KEY);
        const c = cached && cached.email === api.email && cached.entries && cached.entries[MINISTRY];
        if (c) entry = c;
        else { setStatus(navigator.onLine ? 'error' : 'offline'); return; }
      }
      if (!entry) {
        api.allowed = false; api.isAdmin = false; api.perms = {};
        setStatus('pending');
        watchMemberships();
        return;
      }
    }
    api.allowed = true;
    api.isAdmin = api.churchAdmin || (entry && entry.admin === true);
    api.perms = permsOf(entry, api.isAdmin);
    if (entry && entry.name && (!api.profile || !api.profile.name)) {
      saveProfileLocal({ id: entry.memberId || '', name: entry.name });
    }
    afterAuth();
  }

  function afterAuth() {
    setStatus('online');
    attachListeners();
    registerDevice();
    if (api.isAdmin) watchAllowed();
    if (api.churchAdmin) watchChurchAdmins();
  }

  /* ---------- escuta em tempo real ---------- */
  function detachAll() {
    unsubs.forEach((fn) => { try { fn(); } catch (e) { /* já desligado */ } });
    unsubs = [];
    watching = {};
    listening = false;
    if (allowedUnsub) { try { allowedUnsub(); } catch (e) { /* ignore */ } allowedUnsub = null; }
    if (adminsUnsub) { try { adminsUnsub(); } catch (e) { /* ignore */ } adminsUnsub = null; }
    if (memUnsub) { try { memUnsub(); } catch (e) { /* ignore */ } memUnsub = null; }
  }

  function skipEmpty(snap) { return !snap.size && snap.metadata && snap.metadata.fromCache; }

  function persistCloud() {
    const d = data();
    if (!d || !MINISTRY) return;
    lsSet(CLOUD_KEY, JSON.stringify({ members: d.members, notices: d.notices, schedules: d.schedules, ministry: d.ministry }));
  }

  function attachListeners() {
    if (listening || !firestore || !MINISTRY) return;
    listening = true;
    const { collection, onSnapshot, doc, query, where } = F.db;
    const base = ['ministries', MINISTRY];
    const app = bridge();

    unsubs.push(onSnapshot(doc(firestore, ...base), (snap) => {
      const local = data();
      const st = state();
      if (!snap.exists() || !local) return;
      const meta = snap.data() || {};
      ['name', 'logoTitle', 'logoSub', 'memberLimit', 'teams', 'functions', 'classifications', 'fonte'].forEach((key) => {
        if (meta[key] !== undefined) local.ministry[key] = meta[key];
      });
      api.fonte = meta.fonte || 'app';
      const min = st && (st.ministries.find((item) => item.id === st.current) || st.ministries[0]);
      if (min) {
        ['name', 'logoTitle', 'logoSub', 'memberLimit'].forEach((key) => { if (meta[key] !== undefined) min[key] = meta[key]; });
        if (app) app.save();
      }
      const mine = api.ministries.find((item) => item.id === MINISTRY);
      if (mine) { mine.name = meta.name || mine.name; mine.logoTitle = meta.logoTitle || mine.logoTitle; }
      persistCloud();
      refreshAll();
    }, (err) => fail('ministério', err)));

    unsubs.push(onSnapshot(collection(firestore, ...base, 'songs'), (snap) => {
      const s = state();
      if (!s || skipEmpty(snap)) return;
      s.songs = snap.docs.map((item) => Object.assign({ id: item.id }, item.data()));
      if (app) app.save();
      refreshAll();
    }, (err) => fail('músicas', err)));

    unsubs.push(onSnapshot(collection(firestore, ...base, 'members'), (snap) => {
      const local = data();
      const s = state();
      if (!s || !local || skipEmpty(snap)) return;
      local.members = snap.docs.map((item) => Object.assign({ id: item.id }, item.data()));
      const min = s.ministries.find((item) => item.id === s.current) || s.ministries[0];
      if (min) min.members = local.members.map((m) => m.id);
      if (app) app.save();
      persistCloud();
      refreshAll();
    }, (err) => fail('membros', err)));

    unsubs.push(onSnapshot(collection(firestore, ...base, 'notices'), (snap) => {
      const local = data();
      if (!local || skipEmpty(snap)) return;
      const secs = (v) => (v && v.createdAt && (v.createdAt.seconds || (v.createdAt.toMillis && v.createdAt.toMillis() / 1000))) || 0;
      local.notices = snap.docs.map((item) => Object.assign({ id: item.id }, item.data()))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || secs(b) - secs(a));
      persistCloud();
      refreshAll();
    }, (err) => fail('avisos', err)));

    unsubs.push(onSnapshot(collection(firestore, ...base, 'schedules'), (snap) => {
      const local = data();
      if (!local || skipEmpty(snap)) return;
      local.schedules = snap.docs.map((item) => Object.assign({ id: item.id }, item.data()))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      persistCloud();
      refreshAll();
    }, (err) => fail('escalas', err)));

    unsubs.push(onSnapshot(query(collection(firestore, ...base, 'presence'), where('date', '>=', todayISO())), (snap) => {
      const s = state();
      if (!s) return;
      const counts = {};
      const mine = {};
      snap.forEach((item) => {
        const v = item.data() || {};
        if (!v.serviceId) return;
        counts[v.serviceId] = (counts[v.serviceId] || 0) + 1;
        if (v.uid === api.uid) mine[v.serviceId] = true;
      });
      s.presenceCounts = counts;
      s.presence = Object.assign({}, s.presence, mine);
      Object.keys(s.presence).forEach((id) => { if (s.presence[id] && !mine[id] && counts[id] !== undefined) s.presence[id] = false; });
      if (app) app.save();
      refreshAll();
    }, (err) => fail('presença', err)));
  }

  function watchAllowed() {
    if (allowedUnsub || !firestore || !MINISTRY) return;
    const { collection, onSnapshot } = F.db;
    allowedUnsub = onSnapshot(collection(firestore, 'ministries', MINISTRY, 'allowed'), (snap) => {
      api.allowedList = snap.docs.map((item) => Object.assign({ email: item.id }, item.data()));
      api.allowedList.sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));
      refreshPanel();
      if (window.ElevaAdmin && window.ElevaAdmin.refresh) window.ElevaAdmin.refresh();
    }, (err) => fail('lista de acesso', err));
  }

  function watchChurchAdmins() {
    if (adminsUnsub || !firestore) return;
    const { collection, onSnapshot } = F.db;
    adminsUnsub = onSnapshot(collection(firestore, 'admins'), (snap) => {
      api.adminsList = snap.docs.map((item) => Object.assign({ email: item.id }, item.data()));
      if (window.ElevaAdmin && window.ElevaAdmin.refresh) window.ElevaAdmin.refresh();
    }, (err) => fail('administradores', err));
  }

  api.watchThread = function (serviceId) {
    if (!firestore || !api.allowed || !MINISTRY || watching[serviceId]) return;
    watching[serviceId] = true;
    const { collection, onSnapshot, query, orderBy, limitToLast } = F.db;
    const q = query(collection(firestore, 'ministries', MINISTRY, 'services', serviceId, 'messages'), orderBy('createdAt', 'asc'), limitToLast(100));
    unsubs.push(onSnapshot(q, (snap) => {
      const s = state();
      if (!s || skipEmpty(snap)) return;
      const list = snap.docs.map((item) => {
        const v = item.data() || {};
        const when = v.createdAt && v.createdAt.toDate ? v.createdAt.toDate() : null;
        return {
          author: v.author || 'Membro',
          date: when ? when.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : (v.date || ''),
          time: when ? when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : (v.time || ''),
          text: v.text || '',
          mine: v.uid === api.uid
        };
      });
      s.threads[serviceId] = list;
      const app = bridge();
      if (app) app.save();
      refreshAll();
    }, (err) => fail('mensagens', err)));
  };

  /* ---------- escrita com resposta rápida (funciona offline) ---------- */
  // Se o servidor não responde em 4 s, assume que ficou na fila do aparelho.
  async function write(promise) {
    try {
      await Promise.race([promise, new Promise((resolve) => setTimeout(resolve, 4000))]);
      return '';
    } catch (err) {
      fail('gravar', err);
      return err && err.code === 'permission-denied'
        ? 'Sem permissão para isto. Peça a um administrador.'
        : 'Não consegui salvar. Tente de novo.';
    }
  }

  function need(perm) {
    if (!firestore || !api.allowed || !MINISTRY) return 'Entre na conta do ministério primeiro.';
    if (perm && !api.can(perm)) return 'Você não tem permissão para isto.';
    return '';
  }

  /* ---------- presença, mensagens, músicas ---------- */
  api.setPresence = function (serviceId, on) {
    if (!firestore || !api.allowed || !api.uid) return;
    const { doc, setDoc, deleteDoc, serverTimestamp } = F.db;
    const ref = doc(firestore, 'ministries', MINISTRY, 'presence', api.uid + '__' + serviceId);
    const profile = api.profile || { name: api.displayName || 'Membro' };
    const days = (data() && data().schedules) || [];
    const day = days.find((item) => (item.services || []).some((service) => service.id === serviceId));
    const job = on
      ? setDoc(ref, { serviceId: serviceId, date: day ? day.date : todayISO(), uid: api.uid, name: profile.name, at: serverTimestamp() })
      : deleteDoc(ref);
    job.catch((err) => fail('presença', err));
  };

  api.sendMessage = function (serviceId, message) {
    if (!firestore || !api.allowed || !api.uid) return;
    const { collection, addDoc, serverTimestamp } = F.db;
    addDoc(collection(firestore, 'ministries', MINISTRY, 'services', serviceId, 'messages'), {
      uid: api.uid,
      author: (api.profile && api.profile.name) || api.displayName || 'Membro',
      text: String(message.text || '').slice(0, 1000),
      createdAt: serverTimestamp()
    }).catch((err) => fail('mensagem', err));
  };

  api.saveSong = function (song) {
    if (!firestore || !api.allowed) return;
    const { doc, setDoc, serverTimestamp } = F.db;
    const copy = Object.assign({}, song);
    delete copy.id;
    copy.updatedAt = serverTimestamp();
    setDoc(doc(firestore, 'ministries', MINISTRY, 'songs', song.id), copy).catch((err) => fail('música', err));
  };

  /* ---------- perfil deste aparelho ---------- */
  function saveProfileLocal(profile) {
    profile = Object.assign({}, profile, { uid: api.uid || (profile && profile.uid) || '' });
    api.profile = profile;
    lsSet(PROFILE_KEY, JSON.stringify(profile));
  }
  api.setProfile = function (profile) {
    saveProfileLocal(profile);
    if (firestore && api.uid) {
      F.db.setDoc(F.db.doc(firestore, 'users', api.uid), { id: profile.id || '', name: profile.name || '', email: api.email }, { merge: true })
        .catch((err) => fail('perfil', err));
    }
  };

  /* ---------- aparelhos ---------- */
  function deviceId() {
    let id = lsGet(DEVICE_KEY);
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      lsSet(DEVICE_KEY, id);
    }
    return id;
  }
  function platformName() {
    const ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return 'Android';
    if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
    if (/windows/i.test(ua)) return 'Windows';
    if (/mac/i.test(ua)) return 'Mac';
    if (/linux/i.test(ua)) return 'Linux';
    return 'Outro';
  }
  function registerDevice() {
    if (!firestore || !api.uid || !api.allowed || !MINISTRY) return;
    const { doc, setDoc, serverTimestamp } = F.db;
    const installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    setDoc(doc(firestore, 'ministries', MINISTRY, 'devices', deviceId()), {
      uid: api.uid, email: api.email, platform: platformName(), installed: !!installed, lastSeen: serverTimestamp()
    }, { merge: true }).catch((err) => fail('dispositivo', err));
  }

  /* ---------- igreja e ministérios ---------- */
  api.createChurch = async function (name) {
    if (!firestore || !api.uid) return 'Entre com o Google primeiro.';
    const clean = String(name || '').trim();
    if (clean.length < 2) return 'Digite o nome da igreja.';
    const { doc, writeBatch, serverTimestamp } = F.db;
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'config', 'setup'), { ownerUid: api.uid, churchName: clean, createdAt: serverTimestamp() });
    batch.set(doc(firestore, 'admins', api.email), { email: api.email, name: api.displayName, createdAt: serverTimestamp() });
    try {
      await batch.commit();
    } catch (err) {
      fail('criar a igreja', err);
      return err && err.code === 'permission-denied'
        ? 'Esta igreja já foi criada por outra conta, ou as regras do Firestore ainda não foram publicadas.'
        : 'Não consegui criar agora. Confira a internet e tente de novo.';
    }
    await afterSignIn();
    return '';
  };

  api.createMinistry = async function (input) {
    if (!firestore || !api.churchAdmin) return 'Só o administrador da igreja cria ministérios.';
    const name = String((input && input.name) || '').trim();
    if (name.length < 2) return 'Digite o nome do ministério.';
    const d = data() || { ministry: {} };
    const id = slug(name) + '-' + Math.random().toString(36).slice(2, 6);
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]).join('').toUpperCase();
    const { doc, setDoc, serverTimestamp } = F.db;
    const result = await write(setDoc(doc(firestore, 'ministries', id), {
      name: name,
      logoTitle: String((input && input.logoTitle) || initials).toUpperCase().slice(0, 5),
      logoSub: 'Louvor',
      memberLimit: 30,
      teams: d.ministry.teams || [],
      functions: d.ministry.functions || [],
      classifications: d.ministry.classifications || [],
      fonte: 'app',
      createdBy: api.email,
      createdAt: serverTimestamp()
    }));
    if (result) return result;
    api.ministries.push(ministryInfo(id, { name: name }));
    saveAccessCache();
    api.setActive(id);
    return '';
  };

  api.setActive = function (id) {
    if (!id) return;
    lsSet('eleva.active', id);
    if (location.hash.indexOf('#/convite') === 0) location.hash = '#/inicio';
    location.reload();
  };

  api.addChurchAdmin = function (email, name) {
    if (!api.churchAdmin) return Promise.resolve('Só administradores da igreja.');
    const clean = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return Promise.resolve('Digite um e-mail válido.');
    const { doc, setDoc, serverTimestamp } = F.db;
    return write(setDoc(doc(firestore, 'admins', clean), { email: clean, name: String(name || clean.split('@')[0]).trim(), createdAt: serverTimestamp() }));
  };
  api.removeChurchAdmin = function (email) {
    if (!api.churchAdmin) return Promise.resolve('Só administradores da igreja.');
    return write(F.db.deleteDoc(F.db.doc(firestore, 'admins', email)));
  };

  /* ---------- acessos do ministério ---------- */
  // entry: { email, name, role: 'admin'|'lider'|'membro', perms?, memberId? }
  api.setAllowed = async function (entry) {
    const problem = need();
    if (problem) return problem;
    if (!api.isAdmin) return 'Apenas administradores liberam acessos.';
    const email = String(entry.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'Digite um e-mail válido.';
    const preset = ROLE_PRESETS[entry.role] || ROLE_PRESETS.membro;
    const perms = {};
    ALL_PERMS.forEach((p) => { perms[p] = preset.admin ? true : (entry.perms ? entry.perms[p] === true : preset.perms[p]); });
    const { doc, writeBatch, serverTimestamp } = F.db;
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'ministries', MINISTRY, 'allowed', email), {
      email: email,
      name: String(entry.name || email.split('@')[0]).trim(),
      admin: preset.admin === true,
      perms: perms,
      memberId: entry.memberId || '',
      createdAt: serverTimestamp()
    }, { merge: true });
    batch.set(doc(firestore, 'memberships', email, 'ministries', MINISTRY), { ministryId: MINISTRY, createdAt: serverTimestamp() }, { merge: true });
    return write(batch.commit());
  };

  api.removeAllowed = function (email) {
    const problem = need();
    if (problem) return Promise.resolve(problem);
    if (!api.isAdmin) return Promise.resolve('Apenas administradores removem acessos.');
    const { doc, writeBatch } = F.db;
    const batch = writeBatch(firestore);
    batch.delete(doc(firestore, 'ministries', MINISTRY, 'allowed', email));
    batch.delete(doc(firestore, 'memberships', email, 'ministries', MINISTRY));
    return write(batch.commit());
  };

  /* ---------- conteúdo: membros, avisos, escalas, ministério ---------- */
  api.saveMember = function (member) {
    const problem = need('membros');
    if (problem) return Promise.resolve(problem);
    const { doc, setDoc } = F.db;
    return write(setDoc(doc(firestore, 'ministries', MINISTRY, 'members', member.id), { name: member.name, roles: member.roles || [], admin: false }));
  };
  api.deleteMember = function (id) {
    const problem = need('membros');
    if (problem) return Promise.resolve(problem);
    return write(F.db.deleteDoc(F.db.doc(firestore, 'ministries', MINISTRY, 'members', id)));
  };

  api.saveNotice = function (notice) {
    const problem = need('avisos');
    if (problem) return Promise.resolve(problem);
    const { doc, setDoc, serverTimestamp } = F.db;
    const copy = Object.assign({}, notice);
    delete copy.id;
    copy.createdAt = serverTimestamp();
    return write(setDoc(doc(firestore, 'ministries', MINISTRY, 'notices', notice.id), copy));
  };
  api.deleteNotice = function (id) {
    const problem = need('avisos');
    if (problem) return Promise.resolve(problem);
    return write(F.db.deleteDoc(F.db.doc(firestore, 'ministries', MINISTRY, 'notices', id)));
  };

  function dayFor(date) {
    return ((data() && data().schedules) || []).find((item) => item.date === date) || null;
  }
  api.upsertService = function (date, service, oldDate) {
    const problem = need('escalas');
    if (problem) return Promise.resolve(problem);
    const { doc, setDoc, deleteDoc, writeBatch } = F.db;
    const batch = writeBatch(firestore);
    const day = dayFor(date);
    const services = ((day && day.services) || []).filter((item) => item.id !== service.id).concat([service])
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    batch.set(doc(firestore, 'ministries', MINISTRY, 'schedules', day ? day.id : 'd-' + date), { date: date, services: services });
    if (oldDate && oldDate !== date) {
      const old = dayFor(oldDate);
      if (old) {
        const rest = (old.services || []).filter((item) => item.id !== service.id);
        const ref = doc(firestore, 'ministries', MINISTRY, 'schedules', old.id);
        if (rest.length) batch.set(ref, { date: oldDate, services: rest }); else batch.delete(ref);
      }
    }
    return write(batch.commit());
  };
  api.deleteService = function (date, serviceId) {
    const problem = need('escalas');
    if (problem) return Promise.resolve(problem);
    const day = dayFor(date);
    if (!day) return Promise.resolve('');
    const rest = (day.services || []).filter((item) => item.id !== serviceId);
    const ref = F.db.doc(firestore, 'ministries', MINISTRY, 'schedules', day.id);
    return write(rest.length ? F.db.setDoc(ref, { date: date, services: rest }) : F.db.deleteDoc(ref));
  };

  api.saveMinistry = function (cfg) {
    const problem = need();
    if (problem) return Promise.resolve(problem);
    if (!api.isAdmin) return Promise.resolve('Apenas administradores alteram o ministério.');
    return write(F.db.setDoc(F.db.doc(firestore, 'ministries', MINISTRY), cfg, { merge: true }));
  };

  /* ---------- planilha Google (Apps Script) ---------- */
  api.loadSheets = async function () {
    if (!firestore || !api.isAdmin) return null;
    try {
      const snap = await F.db.getDoc(F.db.doc(firestore, 'ministries', MINISTRY, 'private', 'sheets'));
      return snap.exists() ? snap.data() : null;
    } catch (err) { fail('planilha', err); return null; }
  };
  api.saveSheets = function (cfg) {
    const problem = need();
    if (problem) return Promise.resolve(problem);
    if (!api.isAdmin) return Promise.resolve('Apenas administradores.');
    return write(F.db.setDoc(F.db.doc(firestore, 'ministries', MINISTRY, 'private', 'sheets'), { url: cfg.url, token: cfg.token }));
  };
  api.callSheets = async function (action, cfg) {
    const conf = cfg || await api.loadSheets();
    if (!conf || !conf.url || !conf.token) return { ok: false, message: 'Cole o endereço da planilha e salve primeiro.' };
    if (!/^https:\/\/script\.google\.com\//.test(conf.url)) return { ok: false, message: 'O endereço deve começar com https://script.google.com/' };
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 90000);
    try {
      const res = await fetch(conf.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: conf.token, action: action, ministry: MINISTRY }),
        signal: ctl ? ctl.signal : undefined
      });
      const json = JSON.parse(await res.text());
      return { ok: json.ok === true, message: json.message || '' };
    } catch (err) {
      return { ok: false, message: 'Não consegui falar com a planilha. Confira se a implantação do script está como "Qualquer pessoa" e se o endereço termina em /exec.' };
    } finally {
      clearTimeout(timer);
    }
  };

  /* ---------- configuração do Firebase pelo próprio app ---------- */
  api.saveFirebaseConfig = function (text) {
    const cfg = parseFirebaseConfig(text);
    if (!cfg) return 'Não encontrei apiKey, projectId e appId. Copie o bloco inteiro que o Firebase mostrou.';
    lsSet(CONFIG_KEY, JSON.stringify(cfg));
    location.reload();
    return '';
  };
  api.clearFirebaseConfig = function () {
    lsDel(CONFIG_KEY);
    lsDel('eleva.active');
    lsDel(ACCESS_KEY);
    location.reload();
  };

  api.inviteLink = function () {
    const d = data();
    const cfg = {};
    ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].forEach((k) => { if (CONFIG[k]) cfg[k] = CONFIG[k]; });
    const payload = { c: cfg, m: MINISTRY, n: (d && d.ministry && d.ministry.name) || '', ch: api.churchName || '' };
    return location.origin + location.pathname + '#/convite/' + b64encode(payload);
  };

  function handleInvite() {
    if (location.hash.indexOf('#/convite/') !== 0) return;
    let payload = null;
    try { payload = b64decode(location.hash.slice('#/convite/'.length)); } catch (e) { payload = null; }
    const app = bridge();
    if (!app) return;
    if (!payload || !payload.c || !payload.c.apiKey || !payload.c.projectId || !payload.c.appId) {
      location.hash = '#/inicio';
      app.toast('Convite inválido ou incompleto');
      return;
    }
    if (configured() && CONFIG.projectId === payload.c.projectId) {
      if (payload.m) lsSet('eleva.active', payload.m);
      location.hash = '#/inicio';
      location.reload();
      return;
    }
    app.openSheet(
      '<div data-sync-invite>' +
      '<h3>Entrar em ' + esc(payload.n || payload.ch || 'um ministério') + '?</h3>' +
      '<p class="muted-note" style="margin-top:0">Este convite conecta o app ao projeto <b>' + esc(payload.c.projectId) + '</b>' +
      (payload.ch ? ' da igreja <b>' + esc(payload.ch) + '</b>' : '') + '. Só continue se a liderança do seu ministério mandou este link.</p>' +
      (configured() ? '<p class="muted-note" style="color:#ffb86b">Atenção: este aparelho já está conectado a outro projeto. Continuar troca a conexão.</p>' : '') +
      '<button class="btn" data-sync="invite-yes">Conectar</button>' +
      '<button class="btn ghost" data-sync="invite-no">Cancelar</button></div>'
    );
    const inner = document.querySelector('#sheet .sheet') || document.getElementById('sheet');
    inner.addEventListener('click', (event) => {
      const t = event.target.closest('[data-sync]');
      if (!t) return;
      if (t.dataset.sync === 'invite-yes') {
        lsSet(CONFIG_KEY, JSON.stringify(payload.c));
        if (payload.m) lsSet('eleva.active', payload.m);
        lsDel(ACCESS_KEY);
        location.hash = '#/inicio';
        location.reload();
      } else if (t.dataset.sync === 'invite-no') {
        location.hash = '#/inicio';
        app.closeSheet();
      }
    });
  }

  /* ---------- diagnóstico ---------- */
  api.diagnose = async function () {
    const out = [];
    const add = (ok, title, hint, link) => out.push({ ok: ok, title: title, hint: hint || '', link: link || '' });
    const pid = CONFIG.projectId || '';
    const console_ = 'https://console.firebase.google.com/project/' + pid;
    add(!!firestore, 'Firebase carregado', 'Sem internet ou configuração incorreta.');
    add(!!api.uid, 'Login com Google', 'Ative o Google em Authentication > Método de login.', console_ + '/authentication/providers');
    if (!firestore || !api.uid) return out;
    const { doc, getDoc } = F.db;
    try {
      await getDoc(doc(firestore, 'config', 'setup'));
      add(true, 'Banco de dados criado e regras publicadas');
    } catch (err) {
      add(false, 'Regras não publicadas ou banco não criado', 'Crie o Firestore e cole as regras do app (código: ' + ((err && err.code) || 'erro') + ').', console_ + '/firestore/rules');
    }
    try {
      await getDoc(doc(firestore, '__eleva_teste__', 'x'));
      add(false, 'Regras abertas demais', 'O banco está em modo de teste: qualquer pessoa leria os dados. Cole as regras do app.', console_ + '/firestore/rules');
    } catch (err) {
      add(!!(err && err.code === 'permission-denied'), 'Regras bloqueiam o que não deve');
    }
    add(true, 'Domínio autorizado', 'Se o login falhar, adicione este endereço em Authentication > Configurações > Domínios autorizados.', console_ + '/authentication/settings');
    return out;
  };

  api.copyRules = async function () {
    try {
      const text = await (await fetch('firestore.rules')).text();
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) { return false; }
  };

  /* ---------- login / saída ---------- */
  api.signIn = async function () {
    if (!auth) return;
    const provider = new F.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await F.auth.signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err && err.code) || '';
      if (/popup-blocked|operation-not-supported|web-storage-unsupported/.test(code)) {
        try { await F.auth.signInWithRedirect(auth, provider); return; } catch (e2) { err = e2; }
      }
      if (!/popup-closed|cancelled/.test(code)) {
        fail('login', err);
        setStatus('error');
      }
    }
  };

  api.signOut = async function () {
    if (!auth) return;
    detachAll();
    try { await F.auth.signOut(auth); } catch (err) { fail('sair', err); return; }
    try {
      const doomed = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (/^eleva\.(v1\.|cloud\.|access|profile)/.test(key)) doomed.push(key);
      }
      doomed.forEach((key) => localStorage.removeItem(key));
    } catch (e) { /* ignore */ }
    try { await F.db.terminate(firestore); await F.db.clearIndexedDbPersistence(firestore); } catch (e) { /* ignore */ }
    location.reload();
  };

  /* ---------- painel ---------- */
  function sheetHtml(body) {
    return '<div data-sync-panel><h3>Conta e sincronização</h3>' + body + '</div>';
  }

  function wizardHtml() {
    return '<p class="muted-note" style="margin-top:0">O Eleva guarda escalas, repertório e mensagens no <b>Firebase</b> (gratuito) da sua igreja. ' +
      'Você só precisa copiar um bloco de configuração:</p>' +
      '<ol class="muted-note" style="padding-left:18px;margin:8px 0">' +
        '<li>Abra <a href="https://console.firebase.google.com/" target="_blank" rel="noopener">console.firebase.google.com</a> e crie um projeto.</li>' +
        '<li>Em "Visão geral", toque em <b>&lt;/&gt;</b> (app da Web) e registre o app.</li>' +
        '<li>Copie o bloco <b>firebaseConfig</b> e cole abaixo.</li></ol>' +
      '<form data-sync-form="cfg"><label class="field"><span>Configuração do Firebase</span>' +
      '<textarea name="cfg" rows="7" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;...&quot;,&#10;  ...&#10;};" required></textarea></label>' +
      '<p class="muted-note" data-cfg-error style="color:#ff8f8f;margin:0 0 8px"></p>' +
      '<button class="btn" type="submit">Salvar e continuar</button></form>';
  }

  function diagHtml(items) {
    return '<h3>Diagnóstico</h3>' + items.map((item) =>
      '<div class="rowitem" style="cursor:default;align-items:flex-start"><span class="lead">' + (item.ok ? '✓' : '✗') + '</span>' +
      '<span style="flex:1"><b>' + esc(item.title) + '</b>' +
      (!item.ok && item.hint ? '<br><span class="muted-note">' + esc(item.hint) + '</span>' : '') +
      (!item.ok && item.link ? '<br><a href="' + esc(item.link) + '" target="_blank" rel="noopener">Abrir no console</a>' : '') +
      '</span></div>').join('') +
      '<button class="btn ghost" data-sync="copyrules">Copiar regras do app</button>' +
      '<button class="btn ghost" data-sync="panel">Voltar</button>';
  }

  function showPanel() {
    const app = bridge();
    if (!app) return;
    let body = '';
    const status = STATUS_TEXT[api.status] || '';
    if (!configured()) {
      body = wizardHtml();
    } else {
      body = '<p class="muted-note" style="margin-top:0">' + esc(status) + (api.error && api.status === 'error' ? ' <br><small>' + esc(api.error) + '</small>' : '') + '</p>';
      if (!api.uid) {
        body += '<button class="btn" data-sync="signin">Entrar com Google</button>';
      } else if (api.status === 'setup') {
        body += '<p class="muted-note">Você é a primeira pessoa a entrar neste projeto. Crie a conta da igreja: você vira o administrador e poderá criar os ministérios e liberar as pessoas.</p>' +
          '<form data-sync-form="church"><label class="field"><span>Nome da igreja</span><input name="name" required maxlength="60" placeholder="Ex.: Igreja Batista Central"></label>' +
          '<p class="muted-note" data-cfg-error style="color:#ff8f8f;margin:0 0 8px"></p><button class="btn" type="submit">Criar conta da igreja</button></form>';
      } else if (!api.allowed) {
        if (api.churchAdmin) {
          body += '<p class="muted-note">Você é administrador de <b>' + esc(api.churchName) + '</b>. Crie o primeiro ministério.</p>' +
            '<button class="btn" data-sync="newmin">Criar ministério</button>';
        } else {
          body += '<p class="muted-note">O e-mail <b>' + esc(api.email) + '</b> ainda não foi liberado em nenhum ministério' +
            (api.churchName ? ' de <b>' + esc(api.churchName) + '</b>' : '') + '. Peça ao administrador do seu ministério para cadastrá-lo. Assim que ele fizer isso, o app abre sozinho.</p>';
        }
      } else {
        const local = data() || { members: [] };
        const profile = api.profile;
        body += '<p class="muted-note">Conectado como <b>' + esc(api.email) + '</b>' + (api.churchName ? ' · ' + esc(api.churchName) : '') + '.</p>';
        if (api.ministries.length > 1) {
          body += '<label class="field"><span>Ministério</span><select data-sync-ministry>' +
            api.ministries.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === MINISTRY ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') +
            '</select></label>';
        }
        if (local.members.length) {
          body += '<label class="field"><span>Quem é você neste aparelho?</span><select data-sync-profile><option value="">Escolha seu nome</option>' +
            local.members.map((m) => '<option value="' + esc(m.id) + '"' + (profile && profile.id === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select></label>';
        }
        if (api.hasAdminArea()) body += '<button class="btn" data-sync="admin">Administração</button>';
      }
      if (api.uid) {
        body += '<button class="btn ghost" data-sync="diag">Diagnóstico da configuração</button>' +
          '<button class="btn ghost" data-sync="signout">Sair desta conta</button>';
      }
      body += '<button class="btn ghost" data-sync="resetcfg">Trocar o projeto Firebase</button>';
    }
    app.openSheet(sheetHtml(body));
    const sheet = document.getElementById('sheet');
    const inner = sheet.querySelector('.sheet') || sheet;
    inner.addEventListener('click', onPanelClick);
    inner.addEventListener('submit', onPanelSubmit);
    inner.addEventListener('change', onPanelChange);
  }

  function showDiagnostics() {
    const app = bridge();
    app.openSheet('<div data-sync-panel><h3>Diagnóstico</h3><p class="muted-note">Verificando...</p></div>');
    api.diagnose().then((items) => {
      const sheet = document.getElementById('sheet');
      const inner = sheet && sheet.querySelector('.sheet');
      if (!inner) return;
      inner.innerHTML = '<div data-sync-panel>' + diagHtml(items) + '</div>';
    });
    const inner = document.querySelector('#sheet .sheet');
    if (inner) inner.addEventListener('click', onPanelClick);
  }

  function onPanelClick(event) {
    const target = event.target.closest('[data-sync]');
    if (!target) return;
    const app = bridge();
    const action = target.dataset.sync;
    if (action === 'signin') api.signIn();
    else if (action === 'signout') api.signOut();
    else if (action === 'admin') { app.closeSheet(); if (window.ElevaAdmin) window.ElevaAdmin.open(); }
    else if (action === 'newmin') { app.closeSheet(); if (window.ElevaAdmin) window.ElevaAdmin.createMinistry(); }
    else if (action === 'diag') showDiagnostics();
    else if (action === 'panel') showPanel();
    else if (action === 'copyrules') api.copyRules().then((ok) => app.toast(ok ? 'Regras copiadas' : 'Não consegui copiar'));
    else if (action === 'resetcfg') { if (window.confirm('Desconectar este aparelho do projeto atual?')) api.clearFirebaseConfig(); }
  }

  function onPanelSubmit(event) {
    const form = event.target.closest('[data-sync-form]');
    if (!form) return;
    event.preventDefault();
    const fd = new FormData(form);
    const errEl = form.querySelector('[data-cfg-error]');
    const show = (msg) => { if (errEl) errEl.textContent = msg; };
    if (form.dataset.syncForm === 'cfg') {
      show(api.saveFirebaseConfig(String(fd.get('cfg') || '')));
    } else if (form.dataset.syncForm === 'church') {
      show('');
      api.createChurch(String(fd.get('name') || '')).then((msg) => { if (msg) show(msg); });
    }
  }

  function onPanelChange(event) {
    const t = event.target;
    if (t.matches('[data-sync-ministry]')) api.setActive(t.value);
    else if (t.matches('[data-sync-profile]')) {
      const m = (data().members || []).find((item) => item.id === t.value);
      if (m) { api.setProfile({ id: m.id, name: m.name }); bridge().toast('Pronto, ' + m.name); refreshAll(); }
    }
  }

  api.openPanel = showPanel;
  api.openDiagnostics = showDiagnostics;
  window.ElevaSync = api;

  handleInvite();
  main();
})();
