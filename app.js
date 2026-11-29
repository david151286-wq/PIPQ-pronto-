(function () {
  'use strict';

  const DATA = window.DATA;
  const CFG = window.APP_CONFIG || {};
  let activeId = '';
  try { activeId = localStorage.getItem('eleva.active') || ''; } catch (e) { /* ignore */ }
  /* o app abre um ministério por vez; trocar de ministério recarrega a página */
  const MINISTRY_ID = activeId || CFG.ministryId || (DATA.ministry && DATA.ministry.id) || 'ministerio';
  const STORE_KEY = 'eleva.v1.' + MINISTRY_ID;
  const BRAND = CFG.productName || 'Eleva';
  const CLOUD_KEY = 'eleva.cloud.' + MINISTRY_ID;

  /* dados que vieram da nuvem na última vez (para abrir offline com o que é real) */
  try {
    const cloud = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
    if (cloud) {
      ['members', 'notices', 'schedules'].forEach((key) => { if (Array.isArray(cloud[key])) DATA[key] = cloud[key]; });
      if (cloud.ministry) Object.assign(DATA.ministry, cloud.ministry);
    }
  } catch (e) { /* sem cache */ }
  document.title = BRAND;

  const appbarEl = document.getElementById('appbar');
  const viewEl = document.getElementById('view');
  const tabbarEl = document.getElementById('tabbar');
  const sheetEl = document.getElementById('sheet');
  const toastEl = document.getElementById('toast');

  /* ------------------------------------------------------------------ */
  /* utilidades                                                          */
  /* ------------------------------------------------------------------ */

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ESC[c]);
  const safeUrl = (value) => {
    const url = String(value == null ? '' : value).trim();
    return /^https?:\/\//i.test(url) ? url : '';
  };
  /* links das músicas: reconhece o site pelo endereço */
  const LINK_KINDS = [
    { key: 'youtube', label: 'YouTube', field: 'YouTube', color: '#e33e33', hosts: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/ },
    { key: 'spotify', label: 'Spotify', field: 'Spotify', color: '#1db954', hosts: /(^|\.)(spotify\.com|spotify\.link)$/ },
    { key: 'deezer', label: 'Deezer', field: 'Deezer', color: '#a238ff', hosts: /(^|\.)(deezer\.com|deezer\.page\.link|dzr\.page\.link)$/ },
    { key: 'cifra', label: 'Cifra', field: 'Cifra (Cifra Club ou outro)', color: '#e8730c', hosts: /(^|\.)(cifraclub\.com(\.br)?|cifras\.com\.br|cifrantiga\.com\.br)$|cifra/ },
    { key: 'letra', label: 'Letra', field: 'Letra (Letras.mus.br ou outro)', color: '#8fbf3f', hosts: /(^|\.)(letras\.mus\.br|letras\.com|vagalume\.com\.br|genius\.com|musixmatch\.com|azlyrics\.com|lyrics\.com)$/ }
  ];
  function normalizeUrl(value) {
    let text = String(value == null ? '' : value).trim();
    if (!text) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s/]+\.[^\s/]+/.test(text)) text = 'https://' + text;
    const url = safeUrl(text);
    if (!url) return '';
    try { return new URL(url).href; } catch (e) { return ''; }
  }
  function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; }
  }
  function detectKind(url) {
    const host = hostOf(url);
    const hit = LINK_KINDS.find((kind) => kind.hosts.test(host));
    return hit ? hit.key : '';
  }
  function linkLabel(key, url) {
    const host = hostOf(url);
    if (key === 'cifra') return host.indexOf('cifraclub') >= 0 ? 'Cifra Club' : 'Cifra';
    if (key === 'letra') {
      if (host.indexOf('letras.mus.br') >= 0 || host.indexOf('letras.com') >= 0) return 'Letras';
      if (host.indexOf('vagalume') >= 0) return 'Vagalume';
      if (host.indexOf('genius') >= 0) return 'Genius';
      return 'Letra';
    }
    return (LINK_KINDS.find((kind) => kind.key === key) || { label: key }).label;
  }
  const fold = (value) => String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pad = (n) => (n < 10 ? '0' + n : '' + n);

  function hueOf(text) {
    let h = 0;
    const s = String(text || 'x');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }

  function initialsOf(name) {
    const parts = String(name || '?').replace(/[()/]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function avatar(name) {
    const h = hueOf(name);
    return '<span class="avatar" style="background:linear-gradient(140deg,hsl(' + h + ' 52% 46%),hsl(' + ((h + 40) % 360) + ' 58% 30%))">' + esc(initialsOf(name)) + '</span>';
  }

  function cover(title, extraClass) {
    const h = hueOf(title);
    const style = 'background:linear-gradient(145deg,hsl(' + h + ' 40% 36%),hsl(' + ((h + 45) % 360) + ' 46% 17%))';
    return '<span class="cover ' + (extraClass || '') + '" style="' + style + '">' + esc(initialsOf(title)) + '</span>';
  }

  function memberById(id) {
    return DATA.members.find((m) => m.id === id) || { id: id, name: 'Membro', roles: [] };
  }

  function confirmedCount(service) {
    if (state.presenceCounts) return state.presenceCounts[service.id] || 0;
    return state.presence[service.id] ? 1 : 0;
  }

  function commentCount(service) {
    return ((state.threads && state.threads[service.id]) || (DATA.threads && DATA.threads[service.id]) || []).length;
  }

  function syncChip() {
    const sync = window.ElevaSync;
    if (!sync || !sync.enabled) return '';
    if (sync.status === 'online') {
      return '<span class="offline-chip" style="margin-right:8px;background:#16291d;color:#8fdca8">' + I.check + 'sincronizado</span>';
    }
    if (sync.status === 'offline') {
      return '<span class="offline-chip" style="margin-right:8px">' + I.offline + 'vai sincronizar</span>';
    }
    if (sync.status === 'error') {
      return '<span class="offline-chip" style="margin-right:8px">' + I.offline + 'sem sync</span>';
    }
    if (sync.status === 'pending' || sync.status === 'nomin') {
      return '<span class="offline-chip" style="margin-right:8px">' + I.offline + 'sem acesso</span>';
    }
    if (sync.status === 'setup') {
      return '<span class="offline-chip" style="margin-right:8px">' + I.people + 'configurar</span>';
    }
    if (sync.status === 'signedout') {
      return '<span class="offline-chip" style="margin-right:8px">' + I.people + 'entrar</span>';
    }
    return '';
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function dateInfo(iso) {
    const d = new Date(iso + 'T12:00:00');
    const today = new Date(todayISO() + 'T12:00:00');
    const diff = Math.round((d - today) / 86400000);
    let rel;
    if (diff === 0) rel = 'hoje';
    else if (diff === 1) rel = 'amanhã';
    else if (diff === 7) rel = 'daqui a 1 semana';
    else if (diff > 1) rel = 'daqui a ' + diff + ' dias';
    else if (diff === -1) rel = 'ontem';
    else if (diff === -7) rel = 'há 1 semana';
    else rel = 'há ' + Math.abs(diff) + ' dias';

    const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    const weekday = d.toLocaleDateString('pt-BR', { weekday: 'long' });
    return {
      day: String(d.getDate()),
      month: month.charAt(0).toUpperCase() + month.slice(1),
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      rel: rel,
      diff: diff
    };
  }

  function monthName(index) {
    return ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][index];
  }

  function nowTime() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function longDate() {
    return new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /* ------------------------------------------------------------------ */
  /* ícones                                                              */
  /* ------------------------------------------------------------------ */

  const svg = (path, extra) => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + path + '</svg>';

  const I = {
    menu: svg('<path d="M3 6h18M3 12h18M3 18h18"/>'),
    back: svg('<path d="M15 4l-8 8 8 8"/>'),
    calendar: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
    music: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
    users: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.2 2.7-5 6-5s6 1.8 6 5"/><path d="M16 5.5a3 3 0 010 5.6M18 20c0-2.4-1-4.2-2.6-5"/>'),
    comment: svg('<path d="M21 12a8 8 0 01-8 8H8l-5 3 1.4-5A8 8 0 1121 12z"/>'),
    thumbs: svg('<path d="M7 21V10l4-7c1.6.4 2 1.6 1.7 3L12 10h5.5a2.5 2.5 0 012.4 3.1l-1.4 6A2.5 2.5 0 0116.1 21H7z"/><path d="M7 10H3v11h4"/>'),
    home: svg('<path d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z"/>'),
    club: svg('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
    chat: svg('<path d="M20 11.5a7.5 7.5 0 01-11 6.7L4 20l1.8-4.7A7.5 7.5 0 1120 11.5z"/><circle cx="9" cy="11.5" r="1"/><circle cx="13" cy="11.5" r="1"/><circle cx="17" cy="11.5" r="1"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>', ' stroke-width="2.4"'),
    chev: svg('<path d="M9 5l7 7-7 7"/>', ' width="18" height="18"'),
    chevDown: svg('<path d="M6 9l6 6 6-6"/>', ' width="18" height="18"'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>'),
    dots: svg('<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>'),
    filter: svg('<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
    refresh: svg('<path d="M20 11a8 8 0 10-2.6 6"/><path d="M20 5v6h-6"/>'),
    lock: svg('<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 018 0v3"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>', ' width="18" height="18"'),
    pin: svg('<path d="M12 21s6-6.2 6-11a6 6 0 10-12 0c0 4.8 6 11 6 11z"/><circle cx="12" cy="10" r="2.2"/>', ' width="15" height="15"'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    megaphone: svg('<path d="M4 10v4a2 2 0 002 2h1l2 4h2l-1.5-4H13l7 4V5l-7 4H6a2 2 0 00-2 2z"/>', ' width="26" height="26"'),
    install: svg('<path d="M12 3v11"/><path d="M8 10l4 4 4-4"/><path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/>'),
    layers: svg('<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>'),
    sliders: svg('<path d="M4 6h6M14 6h6M4 12h10M18 12h2M4 18h4M12 18h8"/><circle cx="12" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>'),
    send: svg('<path d="M4 12l16-8-6 16-3-6-7-2z" fill="currentColor" stroke="none"/>', ' width="20" height="20"'),
    offline: svg('<path d="M3 3l18 18"/><path d="M5 12a7 7 0 0111-5.7"/><path d="M19 12a7 7 0 01-1.2 4"/><circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none"/>'),
    people: svg('<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6"/>'),
    tune: svg('<path d="M4 7h4M12 7h8M4 12h10M18 12h2M4 17h6M14 17h6"/><circle cx="8" cy="7" r="1.7"/><circle cx="16" cy="12" r="1.7"/><circle cx="12" cy="17" r="1.7"/>', ' width="17" height="17"'),
    video: svg('<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 12l6-3.5v7L16 12z" fill="currentColor" stroke="none"/>', ' width="17" height="17"'),
    note: svg('<path d="M9 17V4l10-2v13"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>', ' width="17" height="17"')
  };

  /* ------------------------------------------------------------------ */
  /* estado                                                              */
  /* ------------------------------------------------------------------ */

  function defaults() {
    return {
      ministries: [{
        id: MINISTRY_ID,
        name: DATA.ministry.name,
        logoTitle: DATA.ministry.logoTitle,
        logoSub: DATA.ministry.logoSub,
        memberLimit: DATA.ministry.memberLimit,
        members: DATA.members.map((m) => m.id),
        own: false
      }],
      current: MINISTRY_ID,
      songs: DATA.songs.map((s) => Object.assign({}, s)),
      presence: {},
      threads: {},
      favorites: []
    };
  }

  let state;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    state = Object.assign(defaults(), raw ? JSON.parse(raw) : {});
    if (!state.songs || !state.songs.length) state.songs = defaults().songs;
    if (!state.ministries || !state.ministries.length) state = defaults();
  } catch (e) {
    state = defaults();
  }

  /* o ministério configurado manda no nome e no logo */
  (state.ministries || []).forEach((item) => {
    if (item.id === MINISTRY_ID) {
      item.name = DATA.ministry.name;
      item.logoTitle = DATA.ministry.logoTitle;
      item.logoSub = DATA.ministry.logoSub;
      item.memberLimit = DATA.ministry.memberLimit;
    }
  });

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* modo privado */ }
  }

  /* ponte para a sincronização (sync.js) */
  window.ElevaApp = {
    ministryId: MINISTRY_ID,
    data: DATA,
    state: state,
    save: save,
    refresh: function () {
      const top = window.scrollY;
      const el = document.activeElement;
      const keep = el && (el.id === 'msg-input' || el.id === 'q')
        ? { id: el.id, value: el.value, pos: el.selectionStart }
        : null;
      render();
      if (keep) {
        const again = document.getElementById(keep.id);
        if (again) {
          again.value = keep.value;
          again.focus();
          try { again.setSelectionRange(keep.pos, keep.pos); } catch (e) { /* ignore */ }
        }
      }
      window.scrollTo(0, top);
    },
    toast: toast,
    openSheet: openSheet,
    closeSheet: closeSheet,
    currentThread: function () { return ui.thread; },
    route: route
  };

  const ui = {
    escTab: 'proximas',
    repTab: 'musicas',
    minTab: 'info',
    query: '',
    showSearch: false,
    filter: null,
    thread: null
  };

  function ministry() {
    return state.ministries.find((m) => m.id === state.current) || state.ministries[0];
  }

  function ministryMembers() {
    const ids = ministry().members || [];
    return ids.map(memberById).filter(Boolean);
  }

  function allServices() {
    const out = [];
    DATA.schedules.forEach((day) => {
      day.services.forEach((service) => {
        out.push({ service: service, day: day });
      });
    });
    return out.sort((a, b) => (a.day.date < b.day.date ? -1 : 1));
  }

  function findService(id) {
    return allServices().find((entry) => entry.service.id === id) || null;
  }

  function upcomingDays() {
    const today = todayISO();
    return DATA.schedules.filter((d) => d.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  function previousDays() {
    const today = todayISO();
    return DATA.schedules.filter((d) => d.date < today).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function nextService() {
    const days = upcomingDays();
    if (!days.length) return null;
    return { day: days[0], service: days[0].services[0] };
  }

  /* lista de ministérios do usuário: vem da nuvem; sem sync, só o ministério deste aparelho */
  function ministryCards() {
    const sync = window.ElevaSync;
    const own = ministry();
    if (sync && sync.enabled && sync.status !== 'unconfigured') {
      return (sync.ministries || []).map((item) => (item.id === MINISTRY_ID
        ? Object.assign({}, own, { id: item.id, current: true })
        : Object.assign({}, item, { current: false })));
    }
    if (!sync || sync.status === 'unconfigured') return [];
    return [Object.assign({}, own, { current: true })];
  }

  function emptyMinistriesText() {
    const status = window.ElevaSync && window.ElevaSync.status;
    if (status === 'unconfigured') return 'Conecte o app à sua equipe para ver os ministérios.';
    if (status === 'signedout' || status === 'checking') return 'Entre na sua conta para ver os seus ministérios.';
    if (status === 'pending') return 'Seu e-mail ainda não foi liberado em nenhum ministério. Peça ao administrador.';
    if (status === 'setup') return 'Crie a conta da igreja para começar.';
    return 'Nenhum ministério ainda. Toque em "Adicionar" para criar o primeiro.';
  }

  function hasAdminArea() {
    return !!(window.ElevaSync && window.ElevaSync.hasAdminArea && window.ElevaSync.hasAdminArea());
  }

  function myNextService() {
    const profile = window.ElevaSync && window.ElevaSync.profile;
    if (!profile || !profile.id) return nextService();
    const days = upcomingDays();
    for (let i = 0; i < days.length; i++) {
      const hit = days[i].services.find((service) => (service.team || []).indexOf(profile.id) >= 0);
      if (hit) return { day: days[i], service: hit };
    }
    return null;
  }

  function sortedSongs() {
    return state.songs.slice().sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }

  function artists() {
    const map = {};
    state.songs.forEach((song) => {
      map[song.artist] = (map[song.artist] || 0) + 1;
    });
    return Object.keys(map).sort((a, b) => a.localeCompare(b, 'pt-BR')).map((name) => ({ name: name, count: map[name] }));
  }

  function songById(id) {
    return state.songs.find((s) => s.id === id) || null;
  }

  function threadFor(serviceId) {
    if (!state.threads[serviceId]) {
      const seed = DATA.threads[serviceId] || [];
      state.threads[serviceId] = seed.map((m) => Object.assign({}, m));
      save();
    }
    return state.threads[serviceId];
  }

  /* ------------------------------------------------------------------ */
  /* toast / sheets                                                      */
  /* ------------------------------------------------------------------ */

  let toastTimer = null;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }

  function openSheet(html) {
    sheetEl.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="handle"></div>' + html + '</div>';
    sheetEl.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeSheet() {
    sheetEl.hidden = true;
    sheetEl.innerHTML = '';
    document.body.style.overflow = '';
  }

  sheetEl.addEventListener('click', (event) => {
    if (event.target === sheetEl) closeSheet();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheet();
  });

  /* ------------------------------------------------------------------ */
  /* rota                                                                */
  /* ------------------------------------------------------------------ */

  function route() {
    const hash = location.hash.replace(/^#\/?/, '');
    const parts = hash.split('/');
    let arg = '';
    try { arg = parts[1] ? decodeURIComponent(parts[1]) : ''; } catch (e) { arg = parts[1] || ''; }
    return { path: parts[0] || 'inicio', arg: arg };
  }

  function go(path) {
    location.hash = '#/' + path;
  }

  /* ------------------------------------------------------------------ */
  /* barra superior e inferior                                           */
  /* ------------------------------------------------------------------ */

  const TABS = [
    { id: 'inicio', label: 'Início', icon: I.home },
    { id: 'escalas', label: 'Escalas', icon: I.calendar },
    { id: 'repertorio', label: 'Repertório', icon: I.music },
    { id: 'mensagens', label: 'Mensagens', icon: I.chat },
    { id: 'ministerio', label: 'Ministério', icon: I.users }
  ];

  function menuButton() {
    return '<button class="icon-btn" data-action="menu" aria-label="Menu">' + I.menu + '</button>';
  }

  function renderAppbar(bar) {
    let html = '';
    if (bar.back) {
      html += '<button class="icon-btn" data-action="back" aria-label="Voltar">' + I.back + '</button>';
    } else {
      html += menuButton();
    }
    if (bar.brand) {
      html += '<div class="titles"><div class="brand-row"><img class="brand-icon" src="icons/icon-192.png" alt="" width="30" height="30"><div class="brand">' + esc(BRAND) + '</div></div></div>';
    } else {
      html += '<div class="titles"><h1>' + esc(bar.title) + '</h1>' + (bar.sub ? '<div class="sub">' + esc(bar.sub) + '</div>' : '') + '</div>';
    }
    html += '<div class="actions">' + (bar.actions || '') + '</div>';
    appbarEl.innerHTML = html;
  }

  function renderTabbar(active) {
    tabbarEl.innerHTML = TABS.map((tab) => {
      return '<button class="tab' + (tab.id === active ? ' on' : '') + '" data-nav="' + tab.id + '"' + (tab.id === active ? ' aria-current="page"' : '') + '>' +
        '<span class="box">' + tab.icon + '</span><span>' + tab.label + '</span></button>';
    }).join('');
    tabbarEl.style.display = 'flex';
  }

  /* ------------------------------------------------------------------ */
  /* telas                                                               */
  /* ------------------------------------------------------------------ */

  function homeView() {
    const min = ministry();
    const days = upcomingDays();
    const notice = DATA.notices.find((n) => n.pinned) || DATA.notices[0];
    const month = new Date().getMonth() + 1;
    const birthdays = DATA.birthdays
      .filter((b) => b.month === month)
      .sort((a, b) => a.day - b.day);
    const anyBirthdays = birthdays;
    const next = myNextService();

    const html = [];

    if (window.ElevaSync && window.ElevaSync.status === 'unconfigured') {
      html.push('<button class="install-card" data-action="sync">' + I.people +
        '<span><b>Conectar à sua equipe</b><small>Cole a configuração do Firebase e comece</small></span></button>');
    } else if (window.ElevaSync && window.ElevaSync.status === 'setup') {
      html.push('<button class="install-card" data-action="sync">' + I.people +
        '<span><b>Criar a conta da igreja</b><small>Falta só o nome da igreja</small></span></button>');
    }

    html.push('<section>');
    const cards = ministryCards();
    html.push('<div class="block-head"><h2>Ministérios <span class="pill-count">' + cards.length + '</span></h2>' +
      '<button class="link" data-action="add-ministry">Adicionar ' + I.plus + '</button></div>');
    if (!cards.length) html.push('<div class="empty-card">' + I.users + emptyMinistriesText() + '</div>');
    cards.forEach((item) => {
      html.push('<button class="ministry-card" data-action="open-ministry" data-id="' + esc(item.id) + '" style="margin-bottom:10px">' +
        '<span class="logo"><b>' + esc(item.logoTitle || initialsOf(item.name)) + '</b><span>' + esc(item.logoSub || 'Louvor') + '</span></span>' +
        '<span style="flex:1;min-width:0;display:block">' +
          '<h3>' + esc(item.name) + '</h3>' +
          (item.current
            ? '<span class="meta-row">' +
                '<span>' + I.calendar + days.length + ' escalas</span>' +
                '<span>' + I.music + state.songs.length + ' músicas</span>' +
                '<span>' + I.users + (item.members ? item.members.length : 0) + ' membros</span>' +
              '</span>'
            : '<span class="meta-row"><span>Toque para abrir</span></span>') +
        '</span>' +
        (item.current ? '<span class="check">' + I.check + '</span>' : '') +
      '</button>');
    });
    html.push('</section>');

    html.push('<section>');
    html.push('<div class="block-head"><h2>Avisos <span class="pill-count">' + DATA.notices.length + '/' + DATA.notices.length + '</span></h2>' +
      '<button class="link" data-nav="avisos">Ver todos ' + I.chev + '</button></div>');
    html.push('<div class="block-sub">Em destaque</div>');
    if (notice) html.push('<button class="notice-card" data-action="open-notice" data-id="' + esc(notice.id) + '">' +
      '<span class="icon-side">' + I.megaphone + '</span>' +
      '<span class="body"><h4>' + esc(notice.title) + '</h4>' +
        '<span class="who">' + avatar(notice.author) + '<span>' + esc(notice.author) + '</span>' + I.pin + '</span>' +
      '</span><span class="chev">' + I.chev + '</span></button>');
    html.push('</section>');

    html.push('<section>');
    html.push('<div class="block-head"><h2>Minhas escalas <span class="pill-count">' + (state.presence[next ? next.service.id : ''] ? 1 : 0) + '</span></h2>' +
      '<button class="link" data-nav="escalas">Ver todas ' + I.chev + '</button></div>');
    html.push('<div class="block-sub">Próximas</div>');
    if (next) {
      const info = dateInfo(next.day.date);
      html.push('<button class="culto" data-action="open-culto" data-id="' + esc(next.service.id) + '">' +
        '<h4>' + esc(next.service.name) + '</h4>' +
        '<div class="time">' + esc(info.weekday) + ', ' + esc(info.day) + ' ' + esc(info.month) + ' • ' + esc(next.service.time) + '</div>' +
        '<div class="chips">' + next.service.team.slice(0, 6).map((id) => avatar(memberById(id).name)).join('') +
          (next.service.team.length > 6 ? '<span class="chip-more">+' + (next.service.team.length - 6) + '</span>' : '') + '</div>' +
        '<div class="stats"><span>' + I.users + next.service.team.length + '</span><span>' + I.thumbs + confirmedCount(next.service) + '</span><span>' + I.music + next.service.songIds.length + '</span><span>' + I.comment + commentCount(next.service) + '</span></div>' +
      '</button>');
    } else {
      html.push('<div class="empty-card">' + I.calendar + 'Lista vazia.</div>');
    }
    html.push('</section>');

    html.push('<section>');
    html.push('<div class="block-head"><h2>Aniversariantes <span class="pill-count">' + anyBirthdays.length + '</span></h2>' +
      '<button class="link" data-nav="aniversariantes">Ver todos ' + I.chev + '</button></div>');
    html.push('<div class="block-sub">' + monthName(month - 1) + '</div>');
    html.push(!anyBirthdays.length ? '<div class="empty-card">' + I.calendar + 'Nenhum aniversariante neste mês.</div>' : anyBirthdays.map((b) => '<button class="birthday" data-nav="aniversariantes"><span class="photo" style="background:linear-gradient(150deg,hsl(' + hueOf(b.name) + ' 45% 40%),hsl(' + ((hueOf(b.name) + 35) % 360) + ' 50% 24%))">' + esc(b.initials) + '</span><b>' + esc(b.name) + '</b><span>dia ' + b.day + '</span></button>').join(''));
    html.push('</section>');

    if (!isStandalone()) {
      html.push('<button class="install-card" data-action="install">' + I.install +
        '<span><b>Instalar o app</b><small>Abre sem navegador e funciona sem internet</small></span></button>');
    } else {
      html.push('<p class="muted-note">App instalado • tudo salvo neste aparelho, disponível offline.</p>');
    }

    viewEl.innerHTML = html.join('');

    renderAppbar({ brand: true, actions: (navigator.onLine ? '' : '<span class="offline-chip" style="margin-right:8px">' + I.offline + 'offline</span>') + syncChip() });
    renderTabbar('inicio');
  }

  function cultoCard(service, day) {
    const confirmed = confirmedCount(service);
    return '<button class="culto" data-action="open-culto" data-id="' + esc(service.id) + '">' +
      '<h4>' + esc(service.name) + '</h4>' +
      '<div class="time">' + esc(service.time) + '</div>' +
      '<div class="chips">' +
        service.team.slice(0, 5).map((id) => avatar(memberById(id).name)).join('') +
        (service.team.length > 5 ? '<span class="chip-more">+' + (service.team.length - 5) + '</span>' : '') +
      '</div>' +
      '<div class="stats">' +
        '<span>' + I.users + service.team.length + '</span>' +
        '<span>' + I.thumbs + confirmed + '</span>' +
        '<span>' + I.music + service.songIds.length + '</span>' +
        '<span>' + I.comment + commentCount(service) + '</span>' +
      '</div>' +
    '</button>';
  }

  function escalasView() {
    const days = ui.escTab === 'anteriores' ? previousDays() : upcomingDays();
    const html = [];

    html.push('<button class="panorama" data-action="panorama">' + I.list + 'Panorama de escalas</button>');
    html.push('<div class="seg">' +
      '<button class="' + (ui.escTab !== 'anteriores' ? 'on' : '') + '" data-esctab="proximas">Próximas</button>' +
      '<button class="' + (ui.escTab === 'anteriores' ? 'on' : '') + '" data-esctab="anteriores">Anteriores</button>' +
    '</div>');

    if (!days.length) {
      html.push('<div class="empty-card" style="margin-top:16px">' + I.calendar + 'Nenhuma escala aqui ainda.</div>');
    }

    days.forEach((day) => {
      const info = dateInfo(day.date);
      html.push('<div class="date-row"><span class="d">' + esc(info.day) + '</span><span>' + esc(info.month) + '</span><span class="dot">•</span><span>' + esc(info.weekday) + '</span><span class="dot">•</span><span>' + esc(info.rel) + '</span></div>');
      day.services.forEach((service) => {
        html.push(cultoCard(service, day));
      });
    });

    html.push('<button class="link" style="margin:16px auto 8px" data-action="new-culto">' + I.plus + 'Adicionar culto</button>');

    viewEl.innerHTML = html.join('');
    renderAppbar({
      title: 'Escalas',
      sub: ministry().name,
      actions: '<button class="icon-btn" data-action="panorama" aria-label="Panorama de escalas">' + I.list + '</button>'
    });
    renderTabbar('escalas');
  }

  function filterSongs() {
    const q = fold(ui.query.trim());
    return sortedSongs().filter((song) => {
      const matchQuery = !q || fold(song.title).includes(q) || fold(song.artist).includes(q);
      const matchFilter = !ui.filter || song.classification === ui.filter;
      return matchQuery && matchFilter;
    });
  }

  function songListInner(songs) {
    return songs.length
      ? songs.map(songRow).join('')
      : '<div class="empty-card" style="margin-top:12px">' + I.search + 'Nenhuma música encontrada.</div>';
  }

  function songRow(song) {
    const tag = esc(song.classification) + ', Tom: ' + esc(song.key);
    const side = song.versions > 1
      ? '<span class="versions"><b>' + song.versions + '</b>versões</span>'
      : '<span class="side"><span style="color:#e3b341">' + I.tune + '</span><span style="color:#7fd18f">' + I.sliders + '</span><span style="color:#4fb3e8">' + I.note + '</span><span style="color:#e35b4f">' + I.video + '</span></span>';
    return '<button class="song-row" data-action="open-song" data-id="' + esc(song.id) + '">' +
      cover(song.title) +
      '<span class="info"><span class="title">' + esc(song.title) + '</span>' +
        '<span class="artist" style="display:block">' + esc(song.artist) + '</span>' +
        '<span class="tag" style="display:block">' + tag + '</span>' +
      '</span>' + side + '</button>';
  }

  function repertorioView() {
    const html = [];
    const songs = filterSongs();

    html.push('<div class="seg">' +
      '<button class="' + (ui.repTab === 'musicas' ? 'on' : '') + '" data-reptab="musicas">Músicas (' + state.songs.length + ')</button>' +
      '<button class="' + (ui.repTab === 'pastas' ? 'on' : '') + '" data-reptab="pastas">Pastas (' + DATA.folders.length + ')</button>' +
      '<button class="' + (ui.repTab === 'artistas' ? 'on' : '') + '" data-reptab="artistas">Artistas (' + artists().length + ')</button>' +
    '</div>');

    if (ui.repTab === 'musicas') {
      if (ui.showSearch) {
        html.push('<label class="searchbar">' + I.search + '<input id="q" type="search" placeholder="Buscar música ou artista" value="' + esc(ui.query) + '" autocomplete="off"><button class="icon-btn" style="width:28px;height:28px" data-action="clear-search" aria-label="Fechar busca">✕</button></label>');
      }
      if (ui.filter) {
        html.push('<div class="filters"><button class="on" data-action="clear-filter">' + esc(ui.filter) + ' ✕</button></div>');
      }
      html.push('<div class="song-list">' + songListInner(songs) + '</div>');
    }

    if (ui.repTab === 'pastas') {
      html.push('<div class="rowlist" style="margin-top:12px">' + DATA.folders.map((folder) => {
        const count = state.songs.filter((s) => s.folder === folder.id).length;
        return '<button class="rowitem" data-action="open-folder" data-id="' + esc(folder.id) + '">' + I.layers +
          '<span style="flex:1"><span style="display:block">' + esc(folder.name) + '</span><span style="display:block;color:#97a1b4;font-size:12.5px;margin-top:3px">' + count + ' músicas</span></span>' +
          '<span class="chev">' + I.chev + '</span></button>';
      }).join('') + '</div>');
    }

    if (ui.repTab === 'artistas') {
      html.push('<div class="rowlist" style="margin-top:12px">' + artists().map((artist) =>
        '<button class="rowitem" data-action="open-artist" data-name="' + esc(artist.name) + '">' + avatar(artist.name) +
        '<span style="flex:1"><span style="display:block">' + esc(artist.name) + '</span><span style="display:block;color:#97a1b4;font-size:12.5px;margin-top:3px">' + artist.count + ' música' + (artist.count > 1 ? 's' : '') + '</span></span>' +
        '<span class="chev">' + I.chev + '</span></button>').join('') + '</div>');
    }

    viewEl.innerHTML = html.join('');
    renderAppbar({
      title: 'Repertório',
      sub: ministry().name,
      actions: '<button class="icon-btn" data-action="toggle-search" aria-label="Buscar">' + I.search + '</button>' +
        '<button class="icon-btn" data-action="rep-menu" aria-label="Mais opções">' + I.dots + '</button>'
    });
    renderTabbar('repertorio');

    const input = document.getElementById('q');
    if (input) {
      input.addEventListener('input', (event) => {
        ui.query = event.target.value;
        const list = viewEl.querySelector('.song-list');
        if (list) list.innerHTML = songListInner(filterSongs());
      });
    }
  }

  function songView(id) {
    const song = songById(id);
    if (!song) {
      viewEl.innerHTML = '<div class="empty-card">Música não encontrada.</div>';
      renderAppbar({ back: true, title: 'Música' });
      return;
    }
    const refs = {};
    LINK_KINDS.forEach((kind) => {
      const key = kind.key;
      const url = safeUrl((song.refs || {})[key]);
      if (url) refs[key] = url;
    });

    const kindIcon = { youtube: I.video, spotify: I.note, deezer: I.note, cifra: I.sliders, letra: '★' };
    const links = LINK_KINDS.filter((kind) => refs[kind.key]).map((kind) =>
      '<a class="link-btn" href="' + esc(refs[kind.key]) + '" target="_blank" rel="noopener"><span style="color:' + kind.color + '">' + kindIcon[kind.key] + '</span>' + esc(linkLabel(kind.key, refs[kind.key])) + '</a>');

    const refRow = (label, url, icon, color) => url
      ? '<a class="ref-row" href="' + esc(url) + '" target="_blank" rel="noopener"><span class="ref-icon" style="background:' + color + '">' + icon + '</span>' +
        '<span class="t"><b>' + label + '</b><small>' + esc(url) + '</small></span><span class="chev">' + I.chev + '</span></a>'
      : '';

    const bars = [];
    bars.push('<div class="hero">' + cover(song.title) +
      '<div style="flex:1;min-width:0"><h2>' + esc(song.title) + '</h2>' +
        '<div class="album">' + (song.album ? 'Álbum: ' + esc(song.album) : '') + '</div>' +
        '<div class="artistline">' + avatar(song.artist) + esc(song.artist) + '</div>' +
      '</div></div>');

    if (links.length) bars.push('<div class="link-btns">' + links.join('') + '</div>');

    bars.push('<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><h3 style="margin:0;font-size:18px;font-weight:700;letter-spacing:.6px;text-transform:uppercase">Versão</h3><span class="version-pill">' + (song.versions > 1 ? 'Original' : 'Original') + '</span></div>');

    bars.push('<div class="info-box">' +
      '<div><div class="k">Tom</div><div class="v">' + esc(song.key) + '</div></div>' +
      '<div class="hl"><div class="k">BPM</div><div class="v">' + esc(song.bpm || '—') + '</div></div>' +
      '<div><div class="k">Duração</div><div class="v">' + esc(song.duration || '—') + '</div></div>' +
    '</div>');

    bars.push('<div class="section-label">Classificações</div><div class="section-value">' + esc(song.classification) + '</div>');
    bars.push('<div class="section-label" style="margin-top:22px">Referências</div>');
    LINK_KINDS.forEach((kind) => { bars.push(refRow(linkLabel(kind.key, refs[kind.key]), refs[kind.key], kindIcon[kind.key], kind.color)); });
    if (!links.length) bars.push('<div class="empty-card">' + I.music + 'Nenhum link ainda. Toque em "Editar" para colar YouTube, Spotify, Deezer, cifra ou letra.</div>');
    bars.push('<div style="height:24px"></div>');

    viewEl.innerHTML = bars.join('');
    renderAppbar({
      back: true,
      title: 'Música',
      actions: '<button class="link" data-action="edit-song" data-id="' + esc(song.id) + '" style="margin-right:6px">Editar</button>'
    });
    tabbarEl.style.display = 'none';
  }

  function cultoView(id) {
    const found = findService(id);
    if (!found) {
      viewEl.innerHTML = '<div class="empty-card">Culto não encontrado.</div>';
      renderAppbar({ back: true, title: 'Culto' });
      tabbarEl.style.display = 'none';
      return;
    }
    const service = found.service;
    const info = dateInfo(found.day.date);
    const confirmed = state.presence[service.id] === true;
    const songs = service.songIds.map(songById).filter(Boolean);

    const html = [];
    html.push('<div class="date-row" style="margin-top:4px"><span class="d">' + esc(info.day) + '</span><span>' + esc(info.month) + '</span><span class="dot">•</span><span>' + esc(info.weekday) + '</span><span class="dot">•</span><span>' + esc(info.rel) + '</span></div>');
    html.push('<h2 style="font-size:22px;margin:8px 0 2px;font-weight:600">' + esc(service.name) + '</h2>');
    html.push('<div class="muted-note">' + esc(service.time) + ' • ' + service.team.length + ' pessoas escaladas</div>');

    html.push('<button class="btn ' + (confirmed ? 'ghost' : '') + '" data-action="toggle-presence" data-id="' + esc(service.id) + '">' +
      (confirmed ? 'Presença confirmada ✓' : 'Confirmar presença') + '</button>');

    html.push('<div class="block-head"><h2 style="font-size:15px">Equipe</h2><span class="pill-count">' + service.team.length + '</span></div>');
    html.push('<div class="rowlist">' + service.team.map((memberId) => {
      const member = memberById(memberId);
      return '<div class="rowitem" style="cursor:default">' + avatar(member.name) +
        '<span><span class="n" style="display:block">' + esc(member.name) + '</span>' +
        '<span style="display:block;color:#97a1b4;font-size:13px;margin-top:2px">' + esc((member.roles || []).join(', ') || 'Equipe') + '</span></span></div>';
    }).join('') + '</div>');

    html.push('<div class="block-head"><h2 style="font-size:15px">Repertório</h2><span class="pill-count">' + songs.length + '</span></div>');
    if (songs.length) {
      html.push('<div class="song-list">' + songs.map(songRow).join('') + '</div>');
    } else {
      html.push('<div class="empty-card">' + I.music + 'Nenhuma música definida ainda.</div>');
    }

    html.push('<div class="block-head"><h2 style="font-size:15px">Mensagens</h2><span class="pill-count">' + threadFor(service.id).length + '</span>' +
      '<button class="link" data-action="open-thread" data-id="' + esc(service.id) + '">Abrir ' + I.chev + '</button></div>');
    html.push('<div style="height:28px"></div>');

    viewEl.innerHTML = html.join('');
    renderAppbar({ back: true, title: service.name, sub: info.weekday + ', ' + info.day + ' ' + info.month });
    tabbarEl.style.display = 'none';
  }

  function mensagensView() {
    const services = allServices();
    const today = todayISO();
    const upcoming = services.filter((s) => s.day.date >= today);
    const pool = upcoming.length ? upcoming : services.slice(-3);
    if (!ui.thread || !pool.some((s) => s.service.id === ui.thread)) {
      ui.thread = pool.length ? pool[0].service.id : (services[0] ? services[0].service.id : null);
    }

    const html = [];
    html.push('<div class="thread-pick">' + pool.map((entry) => {
      const info = dateInfo(entry.day.date);
      return '<button class="' + (entry.service.id === ui.thread ? 'on' : '') + '" data-thread="' + esc(entry.service.id) + '">' + esc(entry.service.name) + ' • ' + esc(info.day) + ' ' + esc(info.month) + '</button>';
    }).join('') + '</div>');

    if (!ui.thread) {
      html.push('<div class="empty-card">' + I.chat + 'Nenhuma conversa ainda.</div>');
      viewEl.innerHTML = html.join('');
      renderAppbar({ title: 'Mensagens', sub: ministry().name });
      renderTabbar('mensagens');
      return;
    }

    const messages = threadFor(ui.thread);
    if (window.ElevaSync) window.ElevaSync.watchThread(ui.thread);
    html.push('<div class="chat" style="padding-bottom:96px">');
    let lastDate = '';
    messages.forEach((message) => {
      if (message.date !== lastDate) {
        html.push('<div class="day-sep">' + esc(message.date) + '</div>');
        lastDate = message.date;
      }
      html.push('<div class="bubble' + (message.mine ? ' mine' : '') + '">' +
        (message.mine ? '' : '<div class="who">' + esc(message.author) + '</div>') +
        esc(message.text) +
        '<div class="when">' + esc(message.time) + '</div>' +
      '</div>');
    });
    html.push('</div>');

    html.push('<form class="composer" id="composer"><input id="msg-input" type="text" maxlength="500" placeholder="Digite aqui..." autocomplete="off" aria-label="Mensagem"><button type="submit" aria-label="Enviar">' + I.send + '</button></form>');

    viewEl.innerHTML = html.join('');
    renderAppbar({ title: 'Mensagens', sub: ministry().name, actions: '<button class="icon-btn" data-action="rep-menu" aria-label="Mais">' + I.dots + '</button>' });
    renderTabbar('mensagens');

    const form = document.getElementById('composer');
    const input = document.getElementById('msg-input');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      const profile = window.ElevaSync && window.ElevaSync.profile;
      const message = { author: (profile && profile.name) || 'Você', mine: true, text: text, date: longDate(), time: nowTime() };
      threadFor(ui.thread).push(message);
      save();
      mensagensView();
      const again = document.getElementById('msg-input');
      if (again) again.focus();
      if (window.ElevaSync) window.ElevaSync.sendMessage(ui.thread, message);
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    });

    setTimeout(() => { window.scrollTo(0, document.body.scrollHeight); }, 30);
  }

  function ministroView() {
    const min = ministry();
    const members = ministryMembers();
    const html = [];

    html.push('<div class="seg">' +
      '<button class="' + (ui.minTab === 'info' ? 'on' : '') + '" data-mintab="info">Informações</button>' +
      '<button class="' + (ui.minTab === 'membros' ? 'on' : '') + '" data-mintab="membros">Membros (' + members.length + '/' + (min.memberLimit || 30) + ')</button>' +
    '</div>');

    if (ui.minTab === 'info') {
      html.push('<div class="logo-card"><b>' + esc(min.logoTitle || initialsOf(min.name)) + '</b><span>' + esc(min.logoSub || 'Louvor') + '</span></div>');
      html.push('<div class="rowlist">' +
        '<div class="rowitem" style="cursor:default"><span class="lead">Tt</span><span>' + esc(min.name) + '</span></div>' +
      '</div>');
      html.push('<div class="rowlist">' +
        '<button class="rowitem" data-action="open-list" data-kind="equipes"><span class="lead">' + I.users + '</span><span style="flex:1">Equipes</span><span class="chev">' + I.chev + '</span></button>' +
        '<button class="rowitem" data-action="open-list" data-kind="funcoes"><span class="lead">' + I.people + '</span><span style="flex:1">Funções</span><span class="chev">' + I.chev + '</span></button>' +
        '<button class="rowitem" data-action="open-list" data-kind="classificacoes"><span class="lead">' + I.layers + '</span><span style="flex:1">Classificações</span><span class="chev">' + I.chev + '</span></button>' +
      '</div>');
      if (hasAdminArea()) {
        html.push('<div class="rowlist"><button class="rowitem" data-action="admin"><span class="lead">' + I.people + '</span><span style="flex:1">Administração do ministério</span><span class="chev">' + I.chev + '</span></button></div>');
      }
    } else {
      if (!members.length) {
        html.push('<div class="empty-card" style="margin-top:16px">' + I.users + 'Nenhum membro neste ministério ainda.</div>');
      } else {
        html.push(members.map((member) =>
          '<div class="member-row">' + avatar(member.name) +
          '<span style="flex:1"><span class="n" style="display:block">' + esc(member.name) + '</span>' +
          ((member.roles || []).length ? '<span class="r" style="display:block">' + esc(member.roles.join(', ')) + '</span>' : '') +
          (member.admin ? '<span class="admin" style="display:block">Administrador</span>' : '') +
          '</span></div>').join(''));
      }
      html.push('<button class="link" style="margin:6px auto 0" data-action="add-member">' + I.plus + 'Convidar membro</button>');
    }

    html.push('<div style="height:24px"></div>');
    viewEl.innerHTML = html.join('');
    renderAppbar({
      title: 'Ministério',
      sub: min.name,
      actions: '<button class="icon-btn" data-action="refresh" aria-label="Atualizar">' + I.refresh + '</button><button class="icon-btn" data-action="rep-menu" aria-label="Mais">' + I.dots + '</button>'
    });
    renderTabbar('ministerio');
  }

  function avisoView(id) {
    const notice = DATA.notices.find((n) => n.id === id) || DATA.notices[0];
    if (!notice) {
      viewEl.innerHTML = '<div class="empty-card">Aviso não encontrado.</div>';
      renderAppbar({ back: true, title: 'Aviso' });
      tabbarEl.style.display = 'none';
      return;
    }
    viewEl.innerHTML = '<div class="date-row" style="margin-top:8px"><span>' + esc(notice.date) + '</span><span class="dot">•</span><span>' + esc(notice.time) + '</span></div>' +
      '<h2 style="font-size:24px;margin:6px 0 12px">' + esc(notice.title) + '</h2>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:18px">' + avatar(notice.author) +
      '<span><span style="display:block;font-size:14.5px">' + esc(notice.author) + '</span><span style="display:block;color:#97a1b4;font-size:12.5px">Liderança' + (notice.pinned ? ' • fixado' : '') + '</span></span></div>' +
      '<div style="white-space:pre-wrap;line-height:1.6;font-size:15.5px;color:#dfe5f1">' + esc(notice.body) + '</div>' +
      '<div style="height:32px"></div>';
    renderAppbar({ back: true, title: 'Aviso' });
    tabbarEl.style.display = 'none';
  }

  function listView(kind, arg) {
    let title = 'Lista';
    const html = [];
    const min = ministry();

    if (kind === 'avisos') {
      title = 'Avisos';
      html.push(DATA.notices.map((notice) =>
        '<button class="notice-card" data-action="open-notice" data-id="' + esc(notice.id) + '" style="margin-top:10px">' +
        '<span class="icon-side">' + I.megaphone + '</span>' +
        '<span class="body"><h4>' + esc(notice.title) + '</h4><span class="who">' + avatar(notice.author) + '<span>' + esc(notice.author) + '</span>' + (notice.pinned ? I.pin : '') + '</span>' +
        '<span style="display:block;color:#6c7587;font-size:12px;margin-top:4px">' + esc(notice.date) + '</span></span>' +
        '<span class="chev">' + I.chev + '</span></button>').join(''));
    }

    if (kind === 'aniversariantes') {
      title = 'Aniversariantes';
      html.push('<div class="block-sub" style="margin-top:10px">Todos os meses</div>');
      const sorted = DATA.birthdays.slice().sort((a, b) => (a.month - b.month) || (a.day - b.day));
      html.push(sorted.map((b) =>
        '<div class="member-row"><span class="avatar" style="width:44px;height:44px;font-size:14px;border:0;margin:0;background:linear-gradient(150deg,hsl(' + hueOf(b.name) + ' 45% 40%),hsl(' + ((hueOf(b.name) + 35) % 360) + ' 50% 24%))">' + esc(b.initials) + '</span>' +
        '<span style="flex:1"><span class="n" style="display:block">' + esc(b.name) + '</span><span class="r" style="display:block">' + b.day + ' de ' + monthName(b.month - 1) + '</span></span></div>').join(''));
    }

    if (kind === 'equipes' || kind === 'funcoes' || kind === 'classificacoes') {
      const source = kind === 'equipes' ? min.teams || DATA.ministry.teams : kind === 'funcoes' ? DATA.ministry.functions : DATA.ministry.classifications;
      title = kind === 'equipes' ? 'Equipes' : kind === 'funcoes' ? 'Funções' : 'Classificações';
      html.push('<div class="rowlist" style="margin-top:12px">' + source.map((item) =>
        '<div class="rowitem" style="cursor:default"><span class="lead">•</span><span>' + esc(item) + '</span></div>').join('') + '</div>');
      if (kind === 'equipes') {
        html.push('<button class="link" style="margin:4px auto" data-action="add-team">' + I.plus + 'Nova equipe</button>');
      }
    }

    if (kind === 'pasta') {
      const folder = DATA.folders.find((f) => f.id === arg) || DATA.folders[0];
      title = folder.name;
      const songs = sortedSongs().filter((s) => s.folder === folder.id);
      html.push('<div class="muted-note">' + songs.length + ' músicas • ' + esc(folder.description) + '</div>');
      html.push('<div class="song-list">' + (songs.length ? songs.map(songRow).join('') : '<div class="empty-card">' + I.music + 'Pasta vazia.</div>') + '</div>');
    }

    if (kind === 'artista') {
      const name = arg;
      title = name;
      const songs = sortedSongs().filter((s) => s.artist === name);
      html.push('<div class="muted-note">' + songs.length + ' música' + (songs.length > 1 ? 's' : '') + '</div>');
      html.push('<div class="song-list">' + songs.map(songRow).join('') + '</div>');
    }

    html.push('<div style="height:24px"></div>');
    viewEl.innerHTML = html.join('');
    renderAppbar({ back: true, title: title });
    tabbarEl.style.display = 'none';
  }

  /* ------------------------------------------------------------------ */
  /* folhas de conteúdo                                                  */
  /* ------------------------------------------------------------------ */

  function openMenu() {
    const install = isStandalone()
      ? ''
      : '<button class="menu-item" data-action="install"><span class="lead">' + I.install + '</span>Instalar app</button>';
    openSheet(
      '<div class="sheet-brand"><img src="icons/icon-192.png" alt="" width="34" height="34"><b>' + esc(BRAND) + '</b></div>' +
      '<button class="menu-item" data-nav="inicio"><span class="lead">' + I.home + '</span>Início</button>' +
      '<button class="menu-item" data-nav="escalas"><span class="lead">' + I.calendar + '</span>Escalas</button>' +
      '<button class="menu-item" data-nav="repertorio"><span class="lead">' + I.music + '</span>Repertório</button>' +
      '<button class="menu-item" data-nav="mensagens"><span class="lead">' + I.chat + '</span>Mensagens</button>' +
      '<button class="menu-item" data-nav="ministerio"><span class="lead">' + I.users + '</span>Ministério</button>' +
      install +
      (hasAdminArea() ? '<button class="menu-item" data-action="admin"><span class="lead">' + I.layers + '</span>Administração</button>' : '') +
      '<button class="menu-item" data-action="sync"><span class="lead">' + I.people + '</span>Conta e sincronização</button>' +
      '<button class="menu-item" data-action="offline-info"><span class="lead">' + I.offline + '</span>Funciona offline</button>'
    );
  }

  function openSongForm(existing) {
    const song = existing || null;
    const refs = (song && song.refs) || {};
    const classes = DATA.ministry.classifications.slice();
    if (song && song.classification && classes.indexOf(song.classification) < 0) classes.push(song.classification);
    const field = (label, name, value, placeholder) =>
      '<label class="field"><span>' + label + '</span><input name="' + name + '" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="' + placeholder + '" value="' + esc(value || '') + '"></label>';
    openSheet(
      '<h3>' + (song ? 'Editar música' : 'Nova música') + '</h3>' +
      '<form id="song-form">' +
        '<label class="field"><span>Título</span><input name="title" required placeholder="Nome da música" value="' + esc(song ? song.title : '') + '"></label>' +
        '<label class="field"><span>Artista</span><input name="artist" placeholder="Quem canta" value="' + esc(song && song.artist !== 'Sem artista' ? song.artist : '') + '"></label>' +
        '<label class="field"><span>Tom</span><input name="key" placeholder="Ex.: G, Am, C#m" value="' + esc(song && song.key !== '—' ? song.key : '') + '"></label>' +
        '<label class="field"><span>Classificação</span><select name="classification">' + classes.map((c) => '<option' + (song && song.classification === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
        '<div class="block-sub" style="margin-top:6px">Links (opcionais)</div>' +
        field('Colar qualquer link (o app descobre o site)', 'any', '', 'YouTube, Spotify, Deezer, Cifra Club, Letras...') +
        field(LINK_KINDS[0].field, 'youtube', refs.youtube, 'https://youtube.com/...') +
        field(LINK_KINDS[1].field, 'spotify', refs.spotify, 'https://open.spotify.com/...') +
        field(LINK_KINDS[2].field, 'deezer', refs.deezer, 'https://www.deezer.com/...') +
        field(LINK_KINDS[3].field, 'cifra', refs.cifra, 'https://www.cifraclub.com.br/...') +
        field(LINK_KINDS[4].field, 'letra', refs.letra, 'https://www.letras.mus.br/...') +
        '<p class="muted-note" data-song-error style="color:#ff8f8f;margin:0 0 8px"></p>' +
        '<button class="btn" type="submit">' + (song ? 'Salvar alterações' : 'Adicionar ao repertório') + '</button>' +
        '<button class="btn ghost" type="button" data-action="close-sheet">Cancelar</button>' +
      '</form>'
    );

    const form = document.getElementById('song-form');
    const showError = (text) => { const el = form.querySelector('[data-song-error]'); if (el) el.textContent = text; };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const title = String(data.get('title') || '').trim();
      if (!title) return;

      // cada campo preenchido vai para o lugar certo, mesmo que tenha sido colado no campo errado
      const found = {};
      for (let i = 0; i < LINK_KINDS.length; i++) {
        const kind = LINK_KINDS[i];
        const raw = String(data.get(kind.key) || '').trim();
        if (!raw) continue;
        const url = normalizeUrl(raw);
        if (!url) { showError('O link de ' + kind.label + ' não parece um endereço válido (use https://...).'); return; }
        found[detectKind(url) || kind.key] = url;
      }
      const anyRaw = String(data.get('any') || '').trim();
      if (anyRaw) {
        const url = normalizeUrl(anyRaw);
        const kind = url ? detectKind(url) : '';
        if (!url) { showError('O link colado não parece um endereço válido (use https://...).'); return; }
        if (!kind) { showError('Não reconheci este site. Cole o link no campo certo mais abaixo.'); return; }
        if (!found[kind]) found[kind] = url;
      }

      const values = {
        title: title,
        artist: String(data.get('artist') || '').trim() || 'Sem artista',
        classification: String(data.get('classification') || 'Louvor'),
        key: String(data.get('key') || '').trim() || '—',
        refs: found
      };
      let saved;
      if (song) {
        Object.assign(song, values);
        saved = song;
      } else {
        saved = Object.assign({ id: 'song-' + Date.now(), album: '', bpm: '', duration: '', versions: 1, folder: 'f1', own: true }, values);
        state.songs.push(saved);
      }
      save();
      if (window.ElevaSync) window.ElevaSync.saveSong(saved);
      closeSheet();
      toast(song ? 'Música atualizada' : 'Música adicionada ao repertório');
      if (song) { songView(song.id); return; }
      ui.repTab = 'musicas';
      ui.query = '';
      if (route().path === 'repertorio') repertorioView(); else go('repertorio');
    });
  }

  function openPanorama() {
    const days = upcomingDays();
    let services = 0;
    let team = 0;
    let songs = 0;
    days.forEach((day) => day.services.forEach((service) => {
      services += 1;
      team += service.team.length;
      songs += service.songIds.length;
    }));
    openSheet(
      '<h3>Panorama de escalas</h3>' +
      '<div class="info-box" style="margin-top:0">' +
        '<div class="hl"><div class="k">Escalas</div><div class="v">' + services + '</div></div>' +
        '<div><div class="k">Pessoas</div><div class="v">' + team + '</div></div>' +
        '<div><div class="k">Músicas</div><div class="v">' + songs + '</div></div>' +
      '</div>' +
      '<p class="muted-note">Próximas datas: ' + (days.length ? days.map((d) => dateInfo(d.date).day + ' ' + dateInfo(d.date).month).join(' • ') : 'nenhuma') + '</p>' +
      '<button class="btn" data-action="close-sheet">Fechar</button>'
    );
  }

  function openRepMenu() {
    openSheet(
      '<h3>Repertório</h3>' +
      '<button class="menu-item" data-action="open-filters"><span class="lead">' + I.filter + '</span>Filtros avançados</button>' +
      '<button class="menu-item" data-action="add-song"><span class="lead">' + I.plus + '</span>Adicionar música</button>' +
      '<a class="menu-item" href="https://www.youtube.com/results?search_query=' + encodeURIComponent(ministry().name + ' louvor') + '" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><span class="lead">' + I.video + '</span>YouTube</a>' +
      '<button class="menu-item" data-action="offline-info"><span class="lead">' + I.offline + '</span>Funciona offline</button>'
    );
  }

  function openFilters() {
    openSheet(
      '<h3>Filtros avançados</h3>' +
      '<div class="filters">' + DATA.ministry.classifications.map((c) =>
        '<button class="' + (ui.filter === c ? 'on' : '') + '" data-filter="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      '<button class="btn" data-action="apply-filter" style="margin-top:14px">Aplicar</button>' +
      '<button class="btn ghost" data-action="clear-filter">Limpar filtros</button>'
    );
  }

  function openThread(serviceId) {
    ui.thread = serviceId;
    go('mensagens');
  }

  /* ------------------------------------------------------------------ */
  /* instalação e offline                                                */
  /* ------------------------------------------------------------------ */

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });

  function installApp() {
    if (isStandalone()) {
      toast('O app já está instalado neste aparelho');
      return;
    }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((choice) => {
        if (choice.outcome === 'accepted') toast('Instalando o app...');
        deferredPrompt = null;
      });
      return;
    }
    openSheet(
      '<h3>Instalar o app</h3>' +
      '<p class="muted-note" style="margin-top:0">No celular, abra o menu do navegador e escolha <b style="color:#eef1f7">Instalar app</b> (Android) ou <b style="color:#eef1f7">Adicionar à Tela de Início</b> (iPhone, no botão de compartilhar). O app abre sem navegador e funciona sem internet.</p>' +
      '<button class="btn" data-action="close-sheet">Entendi</button>'
    );
  }

  function offlineInfo() {
    openSheet(
      '<h3>Funciona offline</h3>' +
      '<p class="muted-note" style="margin-top:0">Todo o repertório, as escalas e as mensagens ficam salvos neste aparelho. ' +
      'Você pode abrir o app no avião, no ensaio ou onde o sinal cair — nada some.</p>' +
      '<p class="muted-note">Com a sincronização ligada, o que você mudar aqui é enviado para a equipe assim que houver internet.</p>' +
      '<p class="muted-note">Status agora: <b style="color:#eef1f7">' + (navigator.onLine ? 'conectado' : 'offline') + '</b></p>' +
      '<button class="btn" data-action="close-sheet">Fechar</button>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* ações                                                               */
  /* ------------------------------------------------------------------ */

  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-nav]');
    if (nav) {
      closeSheet();
      go(nav.dataset.nav);
      return;
    }

    const escTab = event.target.closest('[data-esctab]');
    if (escTab) { ui.escTab = escTab.dataset.esctab; escalasView(); window.scrollTo(0, 0); return; }

    const repTab = event.target.closest('[data-reptab]');
    if (repTab) { ui.repTab = repTab.dataset.reptab; repertorioView(); return; }

    const minTab = event.target.closest('[data-mintab]');
    if (minTab) { ui.minTab = minTab.dataset.mintab; ministroView(); return; }

    const thread = event.target.closest('[data-thread]');
    if (thread) { ui.thread = thread.dataset.thread; mensagensView(); return; }

    const filter = event.target.closest('[data-filter]');
    if (filter) {
      ui.filter = filter.dataset.filter;
      filter.closest('.filters').querySelectorAll('button').forEach((b) => b.classList.remove('on'));
      filter.classList.add('on');
      return;
    }

    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'menu') { openMenu(); return; }
    if (action === 'back') { history.length > 1 ? history.back() : go('inicio'); return; }
    if (action === 'close-sheet') { closeSheet(); return; }

    if (action === 'open-ministry') {
      const id = target.dataset.id;
      if (id !== MINISTRY_ID && window.ElevaSync && window.ElevaSync.setActive) { window.ElevaSync.setActive(id); return; }
      ui.minTab = 'info';
      go('ministerio');
      return;
    }
    if (action === 'admin') { closeSheet(); if (window.ElevaAdmin) window.ElevaAdmin.open(); return; }

    if (action === 'open-notice') { go('aviso/' + target.dataset.id); return; }
    if (action === 'open-culto') { go('culto/' + target.dataset.id); return; }
    if (action === 'open-song') { go('musica/' + target.dataset.id); return; }
    if (action === 'open-folder') { go('pasta/' + target.dataset.id); return; }
    if (action === 'open-artist') { go('artista/' + encodeURIComponent(target.dataset.name)); return; }
    if (action === 'open-list') { go(target.dataset.kind); return; }
    if (action === 'open-thread') { closeSheet(); openThread(target.dataset.id); return; }

    if (action === 'toggle-presence') {
      const id = target.dataset.id;
      state.presence[id] = !state.presence[id];
      save();
      cultoView(id);
      if (window.ElevaSync) window.ElevaSync.setPresence(id, state.presence[id]);
      toast(state.presence[id] ? 'Presença confirmada' : 'Presença desmarcada');
      return;
    }

    if (action === 'toggle-search') {
      ui.showSearch = !ui.showSearch;
      if (!ui.showSearch) ui.query = '';
      repertorioView();
      if (ui.showSearch) { const input = document.getElementById('q'); if (input) input.focus(); }
      return;
    }

    if (action === 'clear-search') { ui.query = ''; ui.showSearch = false; repertorioView(); return; }
    if (action === 'rep-menu') { openRepMenu(); return; }
    if (action === 'add-song') { openSongForm(null); return; }
    if (action === 'edit-song') { const found = songById(target.dataset.id); if (found) openSongForm(found); return; }
    if (action === 'add-ministry') {
      if (window.ElevaAdmin && window.ElevaSync && window.ElevaSync.enabled) window.ElevaAdmin.createMinistry();
      else { toast('Conecte o app ao Firebase primeiro'); if (window.ElevaSync) window.ElevaSync.openPanel(); }
      return;
    }
    if (action === 'panorama') { openPanorama(); return; }
    if (action === 'open-filters') { openFilters(); return; }

    if (action === 'apply-filter') {
      closeSheet();
      ui.repTab = 'musicas';
      if (route().path !== 'repertorio') go('repertorio'); else repertorioView();
      toast(ui.filter ? 'Filtro: ' + ui.filter : 'Repertório completo');
      return;
    }

    if (action === 'clear-filter') {
      ui.filter = null;
      closeSheet();
      if (route().path === 'repertorio') repertorioView();
      return;
    }

    if (action === 'install') { closeSheet(); installApp(); return; }
    if (action === 'sync') { closeSheet(); if (window.ElevaSync) window.ElevaSync.openPanel(); return; }
    if (action === 'offline-info') { offlineInfo(); return; }

    if (action === 'refresh') {
      toast(window.ElevaSync && window.ElevaSync.enabled ? 'Sincronizando com a equipe' : 'Tudo atualizado — dados salvos no aparelho');
      return;
    }

    if (action === 'new-culto') {
      toast('As escalas são montadas pela liderança, na planilha do ministério');
      return;
    }

    if (action === 'add-member') {
      toast('Quem entra é liberado pela liderança, na planilha de acessos');
      return;
    }

    if (action === 'add-team') {
      toast('As equipes são definidas pela liderança, na planilha do ministério');
      return;
    }

  });

  /* ------------------------------------------------------------------ */
  /* render + inicialização                                              */
  /* ------------------------------------------------------------------ */

  function render() {
    const r = route();
    window.scrollTo(0, 0);
    tabbarEl.style.display = 'flex';

    if (r.path === 'inicio') homeView();
    else if (r.path === 'escalas') escalasView();
    else if (r.path === 'repertorio') repertorioView();
    else if (r.path === 'mensagens') mensagensView();
    else if (r.path === 'ministerio') ministroView();
    else if (r.path === 'musica') songView(r.arg);
    else if (r.path === 'culto') cultoView(r.arg);
    else if (r.path === 'aviso') avisoView(r.arg);
    else if (r.path === 'pasta') listView('pasta', r.arg);
    else if (r.path === 'artista') listView('artista', r.arg);
    else if (r.path === 'avisos') listView('avisos');
    else if (r.path === 'aniversariantes') listView('aniversariantes');
    else if (r.path === 'equipes') listView('equipes');
    else if (r.path === 'funcoes') listView('funcoes');
    else if (r.path === 'classificacoes') listView('classificacoes');
    else homeView();
  }

  window.addEventListener('hashchange', render);

  window.addEventListener('online', () => { toast('Você está online'); window.ElevaApp.refresh(); });
  window.addEventListener('offline', () => { toast('Sem internet — o app continua funcionando'); });

  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* sem suporte ou sem https */ });
    });
  }
})();
