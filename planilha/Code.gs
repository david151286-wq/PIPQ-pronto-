/**
 * Eleva — administração do ministério pela planilha do Google.
 *
 * O Firestore continua sendo a fonte da verdade que o app lê (as regras de
 * segurança dependem dele). Este script envia o conteúdo da planilha para o
 * Firestore e traz de volta a lista de aparelhos.
 *
 * O app (Administração > Planilha Google) gera este código já preenchido
 * com PROJECT_ID, MINISTRY_ID e TOKEN. Se você colou à mão, ajuste as três
 * linhas abaixo.
 *
 * Abas (cabeçalho na linha 1; execute "prepararPlanilha" para criá-las):
 *   Config    chave | valor    (nome, sigla, subtitulo, equipes, funcoes, classificacoes)
 *   Acessos   email | nome | papel | id_membro   (papel: admin, lider ou membro)
 *   Membros   id | nome | funcoes
 *   Escalas   data | id_culto | culto | horario | equipe | musicas
 *   Avisos    id | titulo | autor | fixado | data | hora | texto
 *   Musicas   id | titulo | artista | tom | classificacao | youtube | spotify | deezer | cifra | letra
 *             (as colunas antigas audio = Spotify e video = YouTube ainda funcionam)
 *   Dispositivos   (preenchida pelo script)
 *
 * Só envia escalas, avisos, membros e acessos se o ministério estiver em
 * "Onde a liderança edita: Na planilha Google" (Administração > Ministério).
 */

// ====== AJUSTE AQUI (o app preenche ao copiar) ======
var PROJECT_ID = 'seu-projeto';
var MINISTRY_ID = 'meu-ministerio';
var TOKEN = 'troque-esta-senha';
// ====================================================

var BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
var ROOT = 'projects/' + PROJECT_ID + '/databases/(default)/documents';
var PERMS = ['escalas', 'avisos', 'repertorio', 'membros'];

/* ------------------------------------------------------------------ */
/* ponto de entrada para o app (implantação como "App da Web")         */
/* ------------------------------------------------------------------ */

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.token !== TOKEN) throw new Error('Senha de integração incorreta.');
    if (body.ministry && body.ministry !== MINISTRY_ID) {
      throw new Error('Esta planilha é do ministério "' + MINISTRY_ID + '", não de "' + body.ministry + '".');
    }
    out = { ok: true, message: dispatch_(body.action) };
  } catch (err) {
    out = { ok: false, message: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Eleva: a planilha está conectada.');
}

function dispatch_(action) {
  if (action === 'ping') {
    var m = ministry_();
    return 'Conectado ao ministério "' + m.name + '". Edição: ' + (m.fonte === 'planilha' ? 'na planilha' : 'no app') + '.';
  }
  if (action === 'enviar_tudo') return enviarTudo_();
  if (action === 'enviar_acessos') return enviarAcessos_();
  if (action === 'dispositivos') return dispositivos_();
  throw new Error('Ação desconhecida: ' + action);
}

/* ------------------------------------------------------------------ */
/* menu da planilha                                                    */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Eleva')
    .addItem('Preparar planilha (criar abas)', 'prepararPlanilha')
    .addItem('Enviar tudo para o app', 'menuEnviarTudo')
    .addItem('Enviar só os acessos', 'menuEnviarAcessos')
    .addItem('Atualizar lista de aparelhos', 'menuDispositivos')
    .addToUi();
}

function menuEnviarTudo() { alert_(enviarTudo_); }
function menuEnviarAcessos() { alert_(enviarAcessos_); }
function menuDispositivos() { alert_(dispositivos_); }

function alert_(fn) {
  var ui = SpreadsheetApp.getUi();
  try { ui.alert(fn()); } catch (err) { ui.alert('Não deu certo:\n\n' + (err && err.message ? err.message : err)); }
}

function prepararPlanilha() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var abas = {
    Config: [['chave', 'valor'], ['nome', ''], ['sigla', ''], ['subtitulo', 'Louvor'], ['equipes', 'Louvor, Banda, Vocal, Mídia'], ['funcoes', 'Vocalista, Violão, Guitarra, Baixo, Bateria, Teclados'], ['classificacoes', 'Louvor, Adoração, Ceia']],
    Acessos: [['email', 'nome', 'papel', 'id_membro']],
    Membros: [['id', 'nome', 'funcoes']],
    Escalas: [['data', 'id_culto', 'culto', 'horario', 'equipe', 'musicas']],
    Avisos: [['id', 'titulo', 'autor', 'fixado', 'data', 'hora', 'texto']],
    Musicas: [['id', 'titulo', 'artista', 'tom', 'classificacao', 'youtube', 'spotify', 'deezer', 'cifra', 'letra']]
  };
  Object.keys(abas).forEach(function (nome) {
    var sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, abas[nome].length, abas[nome][0].length).setValues(abas[nome]);
      sh.getRange(1, 1, 1, abas[nome][0].length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  var esc = ss.getSheetByName('Escalas');
  esc.getRange('A:A').setNumberFormat('@');
  esc.getRange('D:D').setNumberFormat('@');
  ss.getSheetByName('Avisos').getRange('E:F').setNumberFormat('@');
  sheet_('Dispositivos', true);
  try { SpreadsheetApp.getUi().alert('Abas criadas. Preencha e use o menu Eleva > Enviar tudo para o app.'); } catch (e) { /* sem interface */ }
}

/* ------------------------------------------------------------------ */
/* envio                                                               */
/* ------------------------------------------------------------------ */

function ministry_() {
  var res = api_('get', BASE + '/ministries/' + MINISTRY_ID);
  var f = res.fields || {};
  return { name: strVal_(f.name) || MINISTRY_ID, fonte: strVal_(f.fonte) || 'app' };
}

function exigirPlanilha_() {
  var m = ministry_();
  if (m.fonte !== 'planilha') {
    throw new Error('Este ministério está configurado para ser editado no app. Para enviar a planilha, vá em Administração > Ministério no app e escolha "Na planilha Google".');
  }
}

function enviarTudo_() {
  exigirPlanilha_();
  var partes = [];
  partes.push(syncAcessos_() + ' acesso(s)');
  partes.push(syncConfig_() ? 'configuração' : 'sem aba Config preenchida');
  partes.push(syncMembros_() + ' membro(s)');
  partes.push(syncEscalas_() + ' dia(s) de escala');
  partes.push(syncAvisos_() + ' aviso(s)');
  partes.push(syncMusicas_() + ' música(s)');
  return 'Enviado: ' + partes.join(', ') + '.';
}

function enviarAcessos_() {
  exigirPlanilha_();
  return 'Acessos enviados: ' + syncAcessos_() + ' pessoa(s).';
}

function rolePerms_(papel) {
  var p = String(papel || '').toLowerCase().trim();
  var admin = p === 'admin' || p === 'administrador';
  var lider = p === 'lider' || p === 'líder';
  var perms = {};
  PERMS.forEach(function (k) { perms[k] = admin || lider; });
  return { admin: admin, perms: perms };
}

function syncAcessos_() {
  var rows = readRows_('Acessos').filter(function (r) { return /@/.test(r.email || ''); });
  var seen = {};
  var items = rows.map(function (r) {
    var email = lower_(r.email);
    if (seen[email]) throw new Error('E-mail repetido na aba Acessos: ' + email);
    seen[email] = true;
    var papel = r.papel || (isYes_(r.admin) ? 'admin' : 'membro');
    var rp = rolePerms_(papel);
    return {
      id: email,
      data: { email: email, name: (r.nome || email.split('@')[0]).trim(), admin: rp.admin, perms: rp.perms, memberId: (r.id_membro || '').trim() }
    };
  });
  var base = 'ministries/' + MINISTRY_ID + '/allowed';
  var plan = planReplace_(base, items, true);
  var writes = plan.writes;
  // o app descobre o ministério de cada pessoa por memberships/<email>/ministries/<id>
  items.forEach(function (i) {
    writes.push({ update: { name: ROOT + '/memberships/' + i.id + '/ministries/' + MINISTRY_ID, fields: toFields_({ ministryId: MINISTRY_ID }) } });
  });
  plan.removed.forEach(function (email) {
    writes.push({ delete: ROOT + '/memberships/' + email + '/ministries/' + MINISTRY_ID });
  });
  commit_(writes);
  return items.length;
}

function syncConfig_() {
  var rows = readRows_('Config', ['chave', 'valor']);
  var cfg = {};
  rows.forEach(function (r) { cfg[lower_(r.chave)] = (r.valor || '').trim(); });
  var list = function (v) { return v ? v.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : null; };
  var data = {};
  if (cfg.nome) data.name = cfg.nome;
  if (cfg.sigla) data.logoTitle = cfg.sigla;
  if (cfg.subtitulo) data.logoSub = cfg.subtitulo;
  if (list(cfg.equipes)) data.teams = list(cfg.equipes);
  if (list(cfg.funcoes)) data.functions = list(cfg.funcoes);
  if (list(cfg.classificacoes)) data.classifications = list(cfg.classificacoes);
  if (!Object.keys(data).length) return false;
  patchMerge_('ministries/' + MINISTRY_ID, data);
  return true;
}

function syncMembros_() {
  var items = readRows_('Membros').filter(function (r) { return r.id; }).map(function (r) {
    return { id: r.id.trim(), data: { name: (r.nome || '').trim(), roles: ids_(r.funcoes), admin: false } };
  });
  replaceCollection_('ministries/' + MINISTRY_ID + '/members', items, true);
  return items.length;
}

function syncEscalas_() {
  var days = {};
  readRows_('Escalas').forEach(function (r, i) {
    var date = normDate_(r.data);
    if (!date) return;
    if (!r.id_culto) throw new Error('Escalas, linha ' + (i + 2) + ': falta o id_culto.');
    var day = days[date] || (days[date] = { date: date, services: [] });
    day.services.push({ id: r.id_culto.trim(), name: (r.culto || 'Culto').trim(), time: (r.horario || '').trim(), team: ids_(r.equipe), songIds: ids_(r.musicas), confirmed: 0, comments: 0 });
  });
  var items = Object.keys(days).map(function (date) { return { id: 'd-' + date, data: days[date] }; });
  replaceCollection_('ministries/' + MINISTRY_ID + '/schedules', items, true);
  return items.length;
}

function syncAvisos_() {
  var agora = new Date();
  var items = readRows_('Avisos').filter(function (r) { return r.id && r.titulo; }).map(function (r) {
    return {
      id: r.id.trim(),
      data: { title: r.titulo.trim(), author: (r.autor || '').trim(), authorInitials: initials_(r.autor), pinned: isYes_(r.fixado), date: (r.data || '').trim(), time: (r.hora || '').trim(), body: r.texto || '', createdAt: agora }
    };
  });
  replaceCollection_('ministries/' + MINISTRY_ID + '/notices', items, true);
  return items.length;
}

// músicas: só cria/atualiza; as adicionadas pelo app não são apagadas
function syncMusicas_() {
  var items = readRows_('Musicas').filter(function (r) { return r.id && r.titulo; }).map(function (r) {
    var refs = {};
    var link = function (v) { v = String(v || '').trim(); if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s\/]+\.[^\s\/]+/.test(v)) v = 'https://' + v; return isHttp_(v) ? v : ''; };
    if (link(r.youtube || r.video)) refs.youtube = link(r.youtube || r.video);
    if (link(r.spotify || r.audio)) refs.spotify = link(r.spotify || r.audio);
    if (link(r.deezer)) refs.deezer = link(r.deezer);
    if (link(r.cifra)) refs.cifra = link(r.cifra);
    if (link(r.letra)) refs.letra = link(r.letra);
    return {
      id: r.id.trim(),
      data: { title: r.titulo.trim(), artist: (r.artista || 'Sem artista').trim(), album: '', classification: (r.classificacao || 'Louvor').trim(), key: (r.tom || '—').trim(), bpm: '', duration: '', versions: 1, folder: 'f1', refs: refs }
    };
  });
  replaceCollection_('ministries/' + MINISTRY_ID + '/songs', items, false);
  return items.length;
}

function dispositivos_() {
  var liberados = {};
  readRows_('Acessos').forEach(function (r) { liberados[lower_(r.email)] = true; });
  var docs = listDocs_('ministries/' + MINISTRY_ID + '/devices');
  var sheet = sheet_('Dispositivos', true);
  var rows = [['email', 'plataforma', 'instalado como app', 'último acesso', 'ainda autorizado?', 'id do aparelho']];
  docs.forEach(function (d) {
    var f = d.fields || {};
    var email = strVal_(f.email);
    rows.push([
      email,
      strVal_(f.platform),
      f.installed && f.installed.booleanValue ? 'sim' : 'não',
      f.lastSeen && f.lastSeen.timestampValue ? Utilities.formatDate(new Date(f.lastSeen.timestampValue), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') : '',
      liberados[lower_(email)] ? 'sim' : 'conferir (não está na aba Acessos)',
      d.name.split('/').pop()
    ]);
  });
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  return 'Aparelhos listados: ' + docs.length + '.';
}

/* ------------------------------------------------------------------ */
/* Firestore (REST)                                                    */
/* ------------------------------------------------------------------ */

function api_(method, url, body) {
  var res = UrlFetchApp.fetch(url, {
    method: method,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT_ID },
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code >= 300) {
    var text = res.getContentText();
    if (code === 403) {
      throw new Error('Permissão negada pelo Firestore (403). Confira: (1) o PROJECT_ID; (2) se quem implantou o script é Proprietário/Editor do projeto; ' +
        '(3) se o script está ligado ao projeto Firebase (Configurações do projeto > Projeto do Google Cloud).\n\n' + text.slice(0, 300));
    }
    if (code === 404 && method === 'get') return {};
    throw new Error('Firestore respondeu ' + code + ': ' + text.slice(0, 300));
  }
  return JSON.parse(res.getContentText() || '{}');
}

function listDocs_(path) {
  var out = [];
  var token = '';
  do {
    var res = api_('get', BASE + '/' + path + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    (res.documents || []).forEach(function (d) { out.push(d); });
    token = res.nextPageToken || '';
  } while (token);
  return out;
}

function planReplace_(path, items, removeAusentes) {
  var writes = items.map(function (item) {
    return { update: { name: ROOT + '/' + path + '/' + item.id, fields: toFields_(item.data) } };
  });
  var removed = [];
  if (removeAusentes) {
    var keep = {};
    items.forEach(function (i) { keep[i.id] = true; });
    listDocs_(path).forEach(function (d) {
      var id = decodeURIComponent(d.name.split('/').pop());
      if (!keep[id]) { writes.push({ delete: d.name }); removed.push(id); }
    });
  }
  return { writes: writes, removed: removed };
}

function replaceCollection_(path, items, removeAusentes) {
  commit_(planReplace_(path, items, removeAusentes).writes);
}

function patchMerge_(path, data) {
  var fields = toFields_(data);
  var mask = Object.keys(fields).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
  api_('patch', BASE + '/' + path + '?' + mask, { fields: fields });
}

function commit_(writes) {
  for (var i = 0; i < writes.length; i += 400) {
    api_('post', BASE + ':commit', { writes: writes.slice(i, i + 400) });
  }
}

function toFields_(obj) {
  var f = {};
  Object.keys(obj).forEach(function (k) { f[k] = toValue_(obj[k]); });
  return f;
}

function toValue_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue_) } };
  if (typeof v === 'object') return { mapValue: { fields: toFields_(v) } };
  return { stringValue: String(v) };
}

function strVal_(v) { return v && v.stringValue ? v.stringValue : ''; }

/* ------------------------------------------------------------------ */
/* planilha                                                            */
/* ------------------------------------------------------------------ */

function sheet_(name, create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh && create) sh = ss.insertSheet(name);
  return sh;
}

function readRows_(name, required) {
  var sh = sheet_(name, false);
  if (!sh) return [];
  var values = sh.getDataRange().getDisplayValues();
  if (values.length < 2) return [];
  var head = values[0].map(function (h) { return plain_(h); });
  (required || []).forEach(function (col) {
    if (head.indexOf(col) < 0) throw new Error('Aba ' + name + ': falta a coluna "' + col + '".');
  });
  return values.slice(1).filter(function (row) {
    return row.some(function (c) { return String(c).trim() !== ''; });
  }).map(function (row) {
    var o = {};
    head.forEach(function (h, i) { if (h) o[h] = String(row[i] == null ? '' : row[i]); });
    return o;
  });
}

function plain_(s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_'); }
function lower_(s) { return String(s || '').trim().toLowerCase(); }
function isYes_(s) { return /^(sim|s|x|true|1|yes)$/i.test(String(s || '').trim()); }
function isHttp_(s) { return /^https?:\/\//i.test(String(s || '').trim()); }
function ids_(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }

function initials_(name) {
  var parts = String(name || '?').trim().split(/\s+/);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] || ''))).toUpperCase();
}

function normDate_(s) {
  s = String(s || '').trim();
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return '';
}

function pad_(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
