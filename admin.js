/* Eleva — área de administração dentro do app.
 * Cada tela é uma "folha" (sheet). Quem pode o quê vem de ElevaSync.can(...).
 */
(function () {
  'use strict';

  const S = () => window.ElevaSync;
  const A = () => window.ElevaApp;
  const D = () => window.DATA;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  function uid(prefix) { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function lines(text) { return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean); }
  function roleLabel(entry) {
    if (entry.admin) return 'Administrador';
    const p = entry.perms || {};
    const on = S()._util.ALL_PERMS.filter((k) => p[k] === true).length;
    if (on === 0) return 'Membro';
    if (on === S()._util.ALL_PERMS.length) return 'Líder';
    return 'Personalizado';
  }
  function genToken() {
    const bytes = new Uint8Array(18);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 28);
  }

  let cur = { view: 'menu', arg: '' };
  const LABEL = { escalas: 'escalas', avisos: 'avisos', membros: 'membros', repertorio: 'repertório' };

  const btn = (text, view, arg, cls) =>
    '<button class="btn' + (cls === 'primary' ? '' : ' ' + (cls || 'ghost')) + '" data-adm="go" data-view="' + view + '" data-arg="' + esc(arg || '') + '">' + text + '</button>';
  const back = (view) => btn('Voltar', view || 'menu', '', 'ghost');
  const row = (label, sub, view, arg) =>
    '<button class="rowitem" data-adm="go" data-view="' + view + '" data-arg="' + esc(arg || '') + '"><span style="flex:1;text-align:left"><b>' + esc(label) + '</b>' +
    (sub ? '<br><span class="muted-note">' + esc(sub) + '</span>' : '') + '</span><span class="chev">›</span></button>';
  const field = (label, input) => '<label class="field"><span>' + label + '</span>' + input + '</label>';
  const msg = '<p class="muted-note" data-msg style="margin:6px 0 8px"></p>';
  const chk = (name, value, label, checked, extra) =>
    '<label style="display:flex;gap:10px;align-items:center;padding:6px 0"><input type="checkbox" name="' + name + '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + (extra || '') + '> <span>' + esc(label) + '</span></label>';

  function locked(what) {
    return '<h3>' + what + '</h3><p class="muted-note">Este ministério está configurado para ser editado <b>pela planilha</b>. Para editar aqui no app, vá em Ministério e mude "Onde a liderança edita" para "No app".</p>' + back();
  }
  function denied(what) {
    return '<h3>' + what + '</h3><p class="muted-note">Você não tem permissão para isto. Peça a um administrador.</p>' + back();
  }
  const isLocked = () => S().fonte === 'planilha';

  /* ---------- telas ---------- */
  const views = {};

  views.menu = function () {
    const sync = S();
    const d = D();
    let html = '<h3>Administração</h3><p class="muted-note" style="margin-top:0">' + esc(d.ministry.name || '') + '</p><div class="rowlist">';
    if (sync.can('escalas')) html += row('Escalas', 'Criar e editar cultos, equipe e músicas', 'escalas');
    if (sync.can('avisos')) html += row('Avisos', 'Comunicados para a equipe', 'avisos');
    if (sync.can('membros')) html += row('Membros', 'Pessoas e funções', 'membros');
    if (sync.isAdmin) {
      html += row('Acessos', 'Quem entra e o que cada um pode fazer', 'acessos');
      html += row('Ministério', 'Nome, equipes, funções e onde a liderança edita', 'ministerio');
      html += row('Planilha Google', 'Editar tudo numa planilha e enviar para o app', 'planilha');
      html += row('Convite', 'Link para a equipe entrar', 'convite');
    }
    if (sync.churchAdmin) html += row('Igreja', 'Ministérios e administradores da igreja', 'igreja');
    html += row('Diagnóstico', 'Conferir se o Firebase está configurado certo', 'diag');
    html += '</div><button class="btn ghost" data-adm="close">Fechar</button>';
    return html;
  };

  /* escalas */
  views.escalas = function () {
    if (!S().can('escalas')) return denied('Escalas');
    if (isLocked()) return locked('Escalas');
    const days = (D().schedules || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    let html = '<h3>Escalas</h3>' + btn('Novo culto', 'culto', '', 'primary');
    html += '<div class="rowlist" style="margin-top:10px">';
    if (!days.length) html += '<div class="empty-card">Nenhum culto cadastrado ainda.</div>';
    days.forEach((day) => {
      const label = new Date(day.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      (day.services || []).forEach((svc) => { html += row(svc.name + ' · ' + (svc.time || ''), label, 'culto', day.date + '|' + svc.id); });
    });
    return html + '</div>' + back();
  };

  views.culto = function (arg) {
    if (!S().can('escalas')) return denied('Escalas');
    if (isLocked()) return locked('Escalas');
    const parts = String(arg || '').split('|');
    const day = parts[0] ? (D().schedules || []).find((item) => item.date === parts[0]) : null;
    const svc = day && (day.services || []).find((item) => item.id === parts[1]);
    const members = D().members || [];
    const songs = (A().state.songs || []).slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
    let html = '<h3>' + (svc ? 'Editar culto' : 'Novo culto') + '</h3><form data-form="culto">' +
      '<input type="hidden" name="id" value="' + esc(svc ? svc.id : '') + '"><input type="hidden" name="olddate" value="' + esc(svc ? day.date : '') + '">' +
      field('Data', '<input type="date" name="date" required value="' + esc(svc ? day.date : '') + '">') +
      field('Nome do culto', '<input name="name" required maxlength="60" list="cult-names" value="' + esc(svc ? svc.name : '') + '" placeholder="Ex.: Culto da Noite"><datalist id="cult-names"><option value="Culto Matutino"><option value="Culto Vespertino"><option value="Culto da Noite"><option value="Ensaio"></datalist>') +
      field('Horário', '<input type="time" name="time" value="' + esc(svc ? svc.time : '') + '">') +
      '<div class="block-sub">Equipe</div>';
    html += members.length ? members.map((m) => chk('team', m.id, m.name, svc && (svc.team || []).indexOf(m.id) >= 0)).join('') : '<p class="muted-note">Cadastre os membros primeiro (Administração > Membros).</p>';
    html += '<div class="block-sub" style="margin-top:10px">Músicas</div><div style="max-height:200px;overflow:auto">';
    html += songs.length ? songs.map((s) => chk('songs', s.id, s.title + (s.artist ? ' — ' + s.artist : ''), svc && (svc.songIds || []).indexOf(s.id) >= 0)).join('') : '<p class="muted-note">Nenhuma música no repertório ainda.</p>';
    html += '</div>' + msg + '<button class="btn" type="submit">Salvar culto</button></form>';
    if (svc) html += '<button class="btn ghost" data-adm="del-culto" data-date="' + esc(day.date) + '" data-id="' + esc(svc.id) + '" style="color:#ff8f8f">Excluir culto</button>';
    return html + back('escalas');
  };

  /* avisos */
  views.avisos = function () {
    if (!S().can('avisos')) return denied('Avisos');
    if (isLocked()) return locked('Avisos');
    let html = '<h3>Avisos</h3>' + btn('Novo aviso', 'aviso', '', 'primary') + '<div class="rowlist" style="margin-top:10px">';
    const list = D().notices || [];
    if (!list.length) html += '<div class="empty-card">Nenhum aviso ainda.</div>';
    list.forEach((n) => { html += row((n.pinned ? '📌 ' : '') + n.title, (n.author || '') + (n.date ? ' · ' + n.date : ''), 'aviso', n.id); });
    return html + '</div>' + back();
  };

  views.aviso = function (id) {
    if (!S().can('avisos')) return denied('Avisos');
    if (isLocked()) return locked('Avisos');
    const n = id ? (D().notices || []).find((item) => item.id === id) : null;
    let html = '<h3>' + (n ? 'Editar aviso' : 'Novo aviso') + '</h3><form data-form="aviso"><input type="hidden" name="id" value="' + esc(n ? n.id : '') + '">' +
      field('Título', '<input name="title" required maxlength="80" value="' + esc(n ? n.title : '') + '">') +
      field('Texto', '<textarea name="body" rows="6" required maxlength="1500">' + esc(n ? (n.body || '') : '') + '</textarea>') +
      chk('pinned', '1', 'Fixar no topo (em destaque)', n && n.pinned) + msg + '<button class="btn" type="submit">Salvar aviso</button></form>';
    if (n) html += '<button class="btn ghost" data-adm="del-aviso" data-id="' + esc(n.id) + '" style="color:#ff8f8f">Excluir aviso</button>';
    return html + back('avisos');
  };

  /* membros */
  views.membros = function () {
    if (!S().can('membros')) return denied('Membros');
    if (isLocked()) return locked('Membros');
    let html = '<h3>Membros</h3>' + btn('Novo membro', 'membro', '', 'primary') + '<div class="rowlist" style="margin-top:10px">';
    const list = D().members || [];
    if (!list.length) html += '<div class="empty-card">Nenhum membro ainda.</div>';
    list.forEach((m) => { html += row(m.name, (m.roles || []).join(', '), 'membro', m.id); });
    return html + '</div>' + back();
  };

  views.membro = function (id) {
    if (!S().can('membros')) return denied('Membros');
    if (isLocked()) return locked('Membros');
    const m = id ? (D().members || []).find((item) => item.id === id) : null;
    const fns = D().ministry.functions || [];
    let html = '<h3>' + (m ? 'Editar membro' : 'Novo membro') + '</h3><form data-form="membro"><input type="hidden" name="id" value="' + esc(m ? m.id : '') + '">' +
      field('Nome', '<input name="name" required maxlength="60" value="' + esc(m ? m.name : '') + '">') + '<div class="block-sub">Funções</div>';
    html += fns.length ? fns.map((f) => chk('roles', f, f, m && (m.roles || []).indexOf(f) >= 0)).join('') : '<p class="muted-note">Defina as funções em Administração > Ministério.</p>';
    html += msg + '<button class="btn" type="submit">Salvar membro</button></form>';
    if (m) html += '<button class="btn ghost" data-adm="del-membro" data-id="' + esc(m.id) + '" style="color:#ff8f8f">Excluir membro</button>';
    return html + back('membros');
  };

  /* acessos */
  views.acessos = function () {
    if (!S().isAdmin) return denied('Acessos');
    if (isLocked()) return locked('Acessos');
    let html = '<h3>Acessos</h3><p class="muted-note" style="margin-top:0">Só quem está nesta lista consegue entrar no ministério.</p>' + btn('Liberar uma pessoa', 'acesso', '', 'primary') + '<div class="rowlist" style="margin-top:10px">';
    const list = S().allowedList || [];
    if (!list.length) html += '<div class="empty-card">Ninguém liberado ainda.</div>';
    list.forEach((e) => { html += row(e.name || e.email, e.email + ' · ' + roleLabel(e), 'acesso', e.email); });
    return html + '</div>' + back();
  };

  views.acesso = function (email) {
    if (!S().isAdmin) return denied('Acessos');
    const e = email ? (S().allowedList || []).find((item) => item.email === email) : null;
    const perms = (e && e.perms) || {};
    const members = D().members || [];
    const role = e ? (e.admin ? 'admin' : (roleLabel(e) === 'Líder' ? 'lider' : 'membro')) : 'membro';
    const names = { escalas: 'Montar escalas', avisos: 'Publicar avisos', repertorio: 'Apagar músicas do repertório', membros: 'Cadastrar membros' };
    let html = '<h3>' + (e ? 'Editar acesso' : 'Liberar uma pessoa') + '</h3><form data-form="acesso">' +
      field('E-mail (conta Google)', '<input type="email" name="email" required ' + (e ? 'readonly' : '') + ' value="' + esc(e ? e.email : '') + '" placeholder="nome@gmail.com">') +
      field('Nome', '<input name="name" maxlength="60" value="' + esc(e ? e.name : '') + '">') +
      field('Papel', '<select name="role" data-role><option value="membro"' + (role === 'membro' ? ' selected' : '') + '>Membro</option><option value="lider"' + (role === 'lider' ? ' selected' : '') + '>Líder</option><option value="admin"' + (role === 'admin' ? ' selected' : '') + '>Administrador</option></select>') +
      '<div class="block-sub">O que pode fazer (além de ver tudo, confirmar presença e conversar)</div><div data-perms>';
    S()._util.ALL_PERMS.forEach((p) => { html += chk('perm', p, names[p], role === 'admin' || perms[p] === true, role === 'admin' ? ' disabled' : ''); });
    html += '</div>' + field('Ligar a um membro da lista (opcional)', '<select name="memberId"><option value="">—</option>' +
      members.map((m) => '<option value="' + esc(m.id) + '"' + (e && e.memberId === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select>') +
      msg + '<button class="btn" type="submit">Salvar</button></form>';
    if (e && e.email !== S().email) html += '<button class="btn ghost" data-adm="del-acesso" data-id="' + esc(e.email) + '" style="color:#ff8f8f">Remover acesso</button>';
    return html + back('acessos');
  };

  /* ministério */
  views.ministerio = function () {
    if (!S().isAdmin) return denied('Ministério');
    const m = D().ministry;
    return '<h3>Ministério</h3><form data-form="ministerio">' +
      field('Nome', '<input name="name" required maxlength="60" value="' + esc(m.name) + '">') +
      field('Sigla do logo', '<input name="logoTitle" maxlength="5" value="' + esc(m.logoTitle || '') + '">') +
      field('Subtítulo do logo', '<input name="logoSub" maxlength="14" value="' + esc(m.logoSub || 'Louvor') + '">') +
      field('Equipes (uma por linha)', '<textarea name="teams" rows="4">' + esc((m.teams || []).join('\n')) + '</textarea>') +
      field('Funções (uma por linha)', '<textarea name="functions" rows="4">' + esc((m.functions || []).join('\n')) + '</textarea>') +
      field('Classificações das músicas (uma por linha)', '<textarea name="classifications" rows="4">' + esc((m.classifications || []).join('\n')) + '</textarea>') +
      field('Onde a liderança edita escalas, avisos, membros e acessos', '<select name="fonte"><option value="app"' + (S().fonte !== 'planilha' ? ' selected' : '') + '>No app</option><option value="planilha"' + (S().fonte === 'planilha' ? ' selected' : '') + '>Na planilha Google</option></select>') +
      '<p class="muted-note">Só uma das duas fontes edita de cada vez, para uma não apagar o trabalho da outra.</p>' +
      msg + '<button class="btn" type="submit">Salvar</button></form>' + back();
  };

  /* planilha */
  views.planilha = function () {
    if (!S().isAdmin) return denied('Planilha Google');
    return '<h3>Planilha Google</h3>' +
      '<p class="muted-note" style="margin-top:0">Para editar escalas, avisos, membros e acessos numa planilha. É preciso configurar uma vez (uns 10 minutos):</p>' +
      '<ol class="muted-note" style="padding-left:18px;margin:6px 0">' +
        '<li>Abra uma <a href="https://sheets.new" target="_blank" rel="noopener">planilha nova</a> (na mesma conta Google dona do projeto Firebase).</li>' +
        '<li>Menu <b>Extensões &gt; Apps Script</b>. Apague o código e cole o que o botão "Copiar código" gerar.</li>' +
        '<li>Em ⚙ <b>Configurações do projeto</b>, marque "Mostrar appsscript.json" e cole o que o botão "Copiar manifesto" gerar.</li>' +
        '<li>Execute <b>prepararPlanilha</b> (autorize) para criar as abas.</li>' +
        '<li><b>Implantar &gt; Nova implantação &gt; App da Web</b>: executar como <b>você</b>, acesso <b>Qualquer pessoa</b>. Copie o endereço /exec.</li>' +
        '<li>Cole o endereço abaixo, salve e toque em Testar.</li></ol>' +
      '<button class="btn ghost" data-adm="copy-code">Copiar código do script</button>' +
      '<button class="btn ghost" data-adm="copy-manifest">Copiar manifesto (appsscript.json)</button>' +
      '<form data-form="planilha" style="margin-top:10px">' +
      field('Endereço da implantação (termina em /exec)', '<input name="url" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="off">') +
      field('Senha de integração (já vai dentro do código copiado)', '<input name="token" autocomplete="off">') +
      msg + '<button class="btn" type="submit">Salvar</button></form>' +
      '<button class="btn ghost" data-adm="sheet-test">Testar conexão</button>' +
      '<button class="btn ghost" data-adm="sheet-sync">Enviar planilha para o app agora</button>' +
      '<button class="btn ghost" data-adm="sheet-devices">Atualizar lista de aparelhos na planilha</button>' +
      '<pre data-log style="white-space:pre-wrap;font-size:12px;color:#9aa4b8;margin:8px 0"></pre>' + back();
  };

  /* convite */
  views.convite = function () {
    if (!S().isAdmin) return denied('Convite');
    const link = S().inviteLink();
    return '<h3>Convite para a equipe</h3><p class="muted-note" style="margin-top:0">Mande este link. Quem abrir só entra se o e-mail estiver liberado em Acessos.</p>' +
      '<textarea readonly rows="4" data-invite style="width:100%">' + esc(link) + '</textarea>' +
      '<button class="btn" data-adm="copy-invite">Copiar link</button>' +
      '<button class="btn ghost" data-adm="share-invite">Compartilhar</button>' + back();
  };

  /* igreja */
  views.igreja = function () {
    const sync = S();
    if (!sync.churchAdmin) return denied('Igreja');
    let html = '<h3>' + esc(sync.churchName || 'Igreja') + '</h3><div class="block-sub">Ministérios</div><div class="rowlist">';
    sync.ministries.forEach((m) => {
      html += '<button class="rowitem" data-adm="open-min" data-id="' + esc(m.id) + '"><span style="flex:1;text-align:left"><b>' + esc(m.name) + '</b></span><span class="muted-note">' + (m.id === sync.ministryId ? 'aberto' : 'abrir') + '</span></button>';
    });
    html += '</div>' + btn('Criar ministério', 'criarMin', '', 'primary') + '<div class="block-sub" style="margin-top:14px">Administradores da igreja</div><div class="rowlist">';
    (sync.adminsList || []).forEach((a) => {
      html += '<div class="rowitem" style="cursor:default"><span style="flex:1"><b>' + esc(a.name || a.email) + '</b><br><span class="muted-note">' + esc(a.email) + '</span></span>' +
        (a.email !== sync.email ? '<button class="link" data-adm="del-churchadmin" data-id="' + esc(a.email) + '" style="color:#ff8f8f">remover</button>' : '') + '</div>';
    });
    html += '</div><form data-form="churchadmin" style="margin-top:8px">' + field('Novo administrador da igreja (e-mail)', '<input type="email" name="email" required placeholder="nome@gmail.com">') +
      msg + '<button class="btn" type="submit">Adicionar administrador</button></form>';
    return html + back();
  };

  views.criarMin = function () {
    if (!S().churchAdmin) return denied('Novo ministério');
    return '<h3>Novo ministério</h3><form data-form="criarMin">' +
      field('Nome', '<input name="name" required maxlength="60" placeholder="Ex.: Louvor Jovem">') +
      field('Sigla do logo (opcional)', '<input name="logoTitle" maxlength="5" placeholder="Ex.: LJ">') +
      msg + '<button class="btn" type="submit">Criar ministério</button></form>' +
      '<p class="muted-note">Depois de criar, libere as pessoas em Administração > Acessos.</p>' + back(S().ministries.length ? 'igreja' : 'menu');
  };

  views.diag = function () { return ''; };

  /* ---------- exibição ---------- */
  function inner() { return document.querySelector('#sheet .sheet'); }

  function render() {
    if (cur.view === 'diag') { S().openDiagnostics(); return; }
    const make = views[cur.view] || views.menu;
    A().openSheet('<div data-adm-panel>' + make(cur.arg) + '</div>');
    const el = inner();
    if (!el) return;
    el.addEventListener('click', onClick);
    el.addEventListener('submit', onSubmit);
    el.addEventListener('change', onChange);
    if (cur.view === 'planilha') loadSheetsForm();
  }

  function go(view, arg) { cur = { view: view, arg: arg || '' }; render(); }

  function setMsg(form, text, ok) {
    const el = form.querySelector('[data-msg]');
    if (el) { el.textContent = text; el.style.color = ok ? '#8fdca8' : '#ff8f8f'; }
  }

  function afterSave(form, result, nextView, okText) {
    if (result) { setMsg(form, result, false); return; }
    A().toast(okText || 'Salvo');
    go(nextView);
  }

  function logTo(text) {
    const el = document.querySelector('#sheet [data-log]');
    if (el) el.textContent = text;
  }

  async function loadSheetsForm() {
    const conf = await S().loadSheets();
    const form = document.querySelector('#sheet [data-form="planilha"]');
    if (!form) return;
    form.elements.url.value = (conf && conf.url) || '';
    form.elements.token.value = (conf && conf.token) || genToken();
  }

  function sheetFormValues() {
    const form = document.querySelector('#sheet [data-form="planilha"]');
    return { url: form.elements.url.value.trim(), token: form.elements.token.value.trim() };
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  async function onClick(event) {
    const t = event.target.closest('[data-adm]');
    if (!t) return;
    const sync = S();
    const action = t.dataset.adm;
    if (action === 'go') return go(t.dataset.view, t.dataset.arg);
    if (action === 'close') return A().closeSheet();
    if (action === 'open-min') return sync.setActive(t.dataset.id);
    if (action === 'del-culto' && window.confirm('Excluir este culto?')) {
      const r = await sync.deleteService(t.dataset.date, t.dataset.id);
      if (r) return A().toast(r); A().toast('Culto excluído'); return go('escalas');
    }
    if (action === 'del-aviso' && window.confirm('Excluir este aviso?')) {
      const r = await sync.deleteNotice(t.dataset.id);
      if (r) return A().toast(r); A().toast('Aviso excluído'); return go('avisos');
    }
    if (action === 'del-membro' && window.confirm('Excluir este membro?')) {
      const r = await sync.deleteMember(t.dataset.id);
      if (r) return A().toast(r); A().toast('Membro excluído'); return go('membros');
    }
    if (action === 'del-acesso' && window.confirm('Remover o acesso desta pessoa?')) {
      const r = await sync.removeAllowed(t.dataset.id);
      if (r) return A().toast(r); A().toast('Acesso removido'); return go('acessos');
    }
    if (action === 'del-churchadmin' && window.confirm('Remover este administrador da igreja?')) {
      const r = await sync.removeChurchAdmin(t.dataset.id);
      if (r) return A().toast(r); return go('igreja');
    }
    if (action === 'copy-invite') { A().toast(await copyText(sync.inviteLink()) ? 'Link copiado' : 'Não consegui copiar'); return; }
    if (action === 'share-invite') {
      if (navigator.share) { try { await navigator.share({ title: 'Convite', url: sync.inviteLink() }); } catch (e) { /* cancelado */ } }
      else A().toast(await copyText(sync.inviteLink()) ? 'Link copiado' : 'Não consegui copiar');
      return;
    }
    if (action === 'copy-code' || action === 'copy-manifest') {
      try {
        const file = action === 'copy-code' ? 'planilha/Code.gs' : 'planilha/appsscript.json';
        let text = await (await fetch(file)).text();
        if (action === 'copy-code') {
          const v = sheetFormValues();
          text = text.replace(/var PROJECT_ID = '[^']*';/, "var PROJECT_ID = '" + (sync.config.projectId || '') + "';")
            .replace(/var MINISTRY_ID = '[^']*';/, "var MINISTRY_ID = '" + sync.ministryId + "';")
            .replace(/var TOKEN = '[^']*';/, "var TOKEN = '" + v.token + "';");
        }
        A().toast(await copyText(text) ? 'Copiado' : 'Não consegui copiar');
      } catch (e) { A().toast('Não consegui ler o arquivo do script'); }
      return;
    }
    if (action === 'sheet-test' || action === 'sheet-sync' || action === 'sheet-devices') {
      const names = { 'sheet-test': 'ping', 'sheet-sync': 'enviar_tudo', 'sheet-devices': 'dispositivos' };
      logTo('Aguarde...');
      const r = await sync.callSheets(names[action], sheetFormValues());
      logTo((r.ok ? '✓ ' : '✗ ') + r.message);
    }
  }

  async function onSubmit(event) {
    const form = event.target.closest('[data-form]');
    if (!form) return;
    event.preventDefault();
    const sync = S();
    const fd = new FormData(form);
    const name = form.dataset.form;
    setMsg(form, 'Salvando...', true);

    if (name === 'culto') {
      const id = fd.get('id') || uid('sv');
      const service = { id: id, name: String(fd.get('name')).trim(), time: String(fd.get('time') || ''), team: fd.getAll('team'), songIds: fd.getAll('songs'), confirmed: 0, comments: 0 };
      const r = await sync.upsertService(String(fd.get('date')), service, String(fd.get('olddate') || ''));
      return afterSave(form, r, 'escalas', 'Culto salvo');
    }
    if (name === 'aviso') {
      const old = fd.get('id') ? (D().notices || []).find((n) => n.id === fd.get('id')) : null;
      const now = new Date();
      const author = (sync.profile && sync.profile.name) || sync.displayName || 'Liderança';
      const notice = Object.assign({
        author: author,
        authorInitials: author.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(),
        date: now.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }),
        time: pad(now.getHours()) + ':' + pad(now.getMinutes())
      }, old || {}, { id: old ? old.id : uid('n'), title: String(fd.get('title')).trim(), body: String(fd.get('body')).trim(), pinned: fd.get('pinned') === '1' });
      return afterSave(form, await sync.saveNotice(notice), 'avisos', 'Aviso salvo');
    }
    if (name === 'membro') {
      const member = { id: fd.get('id') || uid('m'), name: String(fd.get('name')).trim(), roles: fd.getAll('roles') };
      return afterSave(form, await sync.saveMember(member), 'membros', 'Membro salvo');
    }
    if (name === 'acesso') {
      const role = String(fd.get('role'));
      const perms = {};
      sync._util.ALL_PERMS.forEach((p) => { perms[p] = fd.getAll('perm').indexOf(p) >= 0; });
      const r = await sync.setAllowed({ email: fd.get('email'), name: fd.get('name'), role: role, perms: role === 'admin' ? null : perms, memberId: fd.get('memberId') });
      return afterSave(form, r, 'acessos', 'Acesso salvo');
    }
    if (name === 'ministerio') {
      const cfg = { name: String(fd.get('name')).trim(), logoTitle: String(fd.get('logoTitle')).trim().toUpperCase(), logoSub: String(fd.get('logoSub')).trim(),
        teams: lines(fd.get('teams')), functions: lines(fd.get('functions')), classifications: lines(fd.get('classifications')), fonte: String(fd.get('fonte')) };
      return afterSave(form, await sync.saveMinistry(cfg), 'menu', 'Ministério salvo');
    }
    if (name === 'planilha') {
      const v = sheetFormValues();
      if (!v.token) return setMsg(form, 'A senha de integração não pode ficar vazia.', false);
      const r = await sync.saveSheets(v);
      return setMsg(form, r || 'Salvo. Agora toque em Testar conexão.', !r);
    }
    if (name === 'churchadmin') {
      const r = await sync.addChurchAdmin(fd.get('email'));
      return afterSave(form, r, 'igreja', 'Administrador adicionado');
    }
    if (name === 'criarMin') {
      const r = await sync.createMinistry({ name: fd.get('name'), logoTitle: fd.get('logoTitle') });
      if (r) setMsg(form, r, false);
    }
  }

  function onChange(event) {
    const t = event.target;
    if (!t.matches('[data-role]')) return;
    const preset = S()._util.ROLE_PRESETS[t.value];
    const box = document.querySelector('#sheet [data-perms]');
    if (!box || !preset) return;
    Array.prototype.forEach.call(box.querySelectorAll('input[type=checkbox]'), (input) => {
      input.checked = preset.admin ? true : preset.perms[input.value] === true;
      input.disabled = preset.admin;
    });
  }

  /* ---------- API pública ---------- */
  window.ElevaAdmin = {
    open: function () { go('menu'); },
    createMinistry: function () {
      if (!S().churchAdmin) { A().toast('Só o administrador da igreja cria ministérios'); return; }
      go('criarMin');
    },
    // listas que mudam ao vivo (acessos, administradores) se redesenham sozinhas
    refresh: function () {
      if (!document.querySelector('[data-adm-panel]')) return;
      if (['acessos', 'igreja', 'menu'].indexOf(cur.view) < 0) return;
      const active = document.activeElement;
      if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
      render();
    }
  };
})();
