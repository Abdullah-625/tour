(function () {
  'use strict';
  var API = window.TOUR_API;
  var AMOUNTS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 1000];
  var $ = function (id) { return document.getElementById(id); };
  var S = { pin: '', members: [], name: '', type: 'Weekly', amount: 0, rid: '', busy: false };

  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function api(body) {
    if (!API || API.indexOf('PASTE') === 0) return Promise.reject(new Error('config.js-এ API URL বসানো হয়নি'));
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function netErr(e) { return 'ইন্টারনেট বা সার্ভারের সমস্যা। আবার চেষ্টা করো। (' + (e && e.message || e) + ')'; }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 3200);
  }

  function show(page) {
    ['viewPage', 'pinPage', 'entryPage'].forEach(function (p) { $(p).hidden = p !== page; });
    window.scrollTo(0, 0);
  }

  function finText(f) {
    if (f.due > 0) return 'Due ' + f.due + ' Tk';
    if (f.advance > 0) return 'Advance ' + f.advance + ' Tk';
    return 'সব ঠিক আছে';
  }
  function pill(f) {
    var p = el('span', 'pill ' + (f.due > 0 ? 'due' : f.advance > 0 ? 'adv' : 'clr'), finText(f));
    return p;
  }

  // ---------- অবস্থা (সবার জন্য) ----------
  function sortMembers(list) {
    // বেশি Due আগে → ঠিক আছে → বেশি Advance শেষে
    return list.slice().sort(function (a, b) {
      var ka = a.fin.due > 0 ? -a.fin.due : a.fin.advance > 0 ? 1e6 + a.fin.advance : 0;
      var kb = b.fin.due > 0 ? -b.fin.due : b.fin.advance > 0 ? 1e6 + b.fin.advance : 0;
      return ka - kb;
    });
  }

  function renderStatus(d) {
    S.members = d.members;
    $('banner').hidden = d.mode !== 'TEST';
    var sum = $('summary'); clear(sum);
    [['মোট জমা', d.group.paid + ' Tk'], ['মোট Due', d.group.due + ' Tk'], ['মোট Advance', d.group.advance + ' Tk']].forEach(function (x) {
      var s = el('div', 'stat'); s.appendChild(el('b', null, x[1])); s.appendChild(el('span', null, x[0])); sum.appendChild(s);
    });
    var list = $('list'); clear(list);
    sortMembers(d.members).forEach(function (m) {
      var row = el('div', 'row');
      var left = el('div');
      left.appendChild(el('div', 'n', m.name));
      left.appendChild(el('div', 's', 'জমা ' + m.fin.paid + ' / ধরা ' + m.fin.expected + ' Tk'));
      row.appendChild(left); row.appendChild(pill(m.fin));
      list.appendChild(row);
    });
    $('updated').textContent = 'আপডেট: ' + d.updated;
  }

  function refresh() {
    return api({ a: 'status' }).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      $('viewErr').hidden = true; renderStatus(d); return d;
    }).catch(function (e) {
      $('viewErr').textContent = netErr(e); $('viewErr').hidden = false;
    });
  }

  // ---------- PIN ----------
  function gotoEntry() {
    if (S.pin) { openEntry(); return; }
    $('pinInput').value = ''; $('pinErr').hidden = true; show('pinPage'); $('pinInput').focus();
  }
  function submitPin() {
    var pin = $('pinInput').value.trim();
    if (!pin || S.busy) return;
    S.busy = true; $('pinOk').disabled = true;
    api({ a: 'check', pin: pin }).then(function (d) {
      if (d.ok) { S.pin = pin; store('tourPin', pin); openEntry(); }
      else { $('pinErr').textContent = d.error; $('pinErr').hidden = false; }
    }).catch(function (e) { $('pinErr').textContent = netErr(e); $('pinErr').hidden = false; })
      .then(function () { S.busy = false; $('pinOk').disabled = false; });
  }
  function authFail(d) {
    if (d && (d.badPin || d.locked)) { S.pin = ''; store('tourPin', null); toast(d.error); show('pinPage'); return true; }
    return false;
  }

  // ---------- এন্ট্রি ----------
  function resetEntry() {
    S.name = ''; S.amount = 0; S.type = 'Weekly';
    $('stepAmt').hidden = true; $('stepName').hidden = false;
    $('amtCustom').value = '';
    Array.prototype.forEach.call($('typeSeg').children, function (b) { b.className = b.getAttribute('data-type') === 'Weekly' ? 'on' : ''; });
  }
  function openEntry() {
    show('entryPage'); resetEntry(); drawNames(); drawAmts();
    refresh().then(drawNames);
    loadRecent();
  }
  function drawNames() {
    var box = $('nameChips'); clear(box);
    S.members.forEach(function (m) {
      var b = el('button', 'chip' + (S.name === m.name ? ' on' : ''));
      b.appendChild(document.createTextNode(m.name));
      b.appendChild(el('small', null, finText(m.fin)));
      b.onclick = function () { S.name = m.name; drawNames(); $('whoLabel').textContent = m.name; $('stepAmt').hidden = false; $('stepAmt').scrollIntoView({ behavior: 'smooth', block: 'start' }); updateGo(); };
      box.appendChild(b);
    });
  }
  function drawAmts() {
    var box = $('amtChips'); clear(box);
    AMOUNTS.forEach(function (a) {
      var b = el('button', 'chip' + (S.amount === a && !$('amtCustom').value ? ' on' : ''), String(a));
      b.onclick = function () { S.amount = a; $('amtCustom').value = ''; drawAmts(); updateGo(); };
      box.appendChild(b);
    });
  }
  function bnToEn(s) { return String(s).replace(/[০-৯]/g, function (c) { return '০১২৩৪৫৬৭৮৯'.indexOf(c); }); }
  function updateGo() {
    var c = bnToEn($('amtCustom').value).replace(/\D/g, '');
    if (c) S.amount = parseInt(c, 10);
    $('toConfirm').disabled = !(S.name && S.amount > 0);
    $('toConfirm').textContent = S.name && S.amount > 0 ? 'এগোও — ' + S.name + ' · ' + S.amount + ' Tk' : 'এগোও';
  }

  function openSheet(build) { clear($('sheetBody')); build($('sheetBody')); $('sheet').hidden = false; }
  function closeSheet() { $('sheet').hidden = true; }
  function kv(parent, k, v) { var r = el('div', 'kv'); r.appendChild(el('span', 'muted', k)); r.appendChild(el('b', null, v)); parent.appendChild(r); }

  function confirmSheet() {
    S.rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var m = S.members.filter(function (x) { return x.name === S.name; })[0];
    openSheet(function (b) {
      b.appendChild(el('div', 'muted', 'কনফার্ম করো'));
      b.appendChild(el('div', 'big-amt', S.name + ' ← ' + S.amount + ' Tk'));
      kv(b, 'ধরন', S.type === 'Stipend' ? 'স্টাইপেন্ড' : 'সাপ্তাহিক');
      if (m) kv(b, 'এখন', finText(m.fin));
      var msg = el('p', 'err'); msg.hidden = true; b.appendChild(msg);
      var r = el('div', 'row2');
      var no = el('button', 'btn', 'না, ফিরে যাই'); no.onclick = closeSheet;
      var yes = el('button', 'btn primary', '✅ কনফার্ম');
      yes.onclick = function () {
        if (S.busy) return; S.busy = true; yes.disabled = true; yes.textContent = 'পাঠানো হচ্ছে…'; msg.hidden = true;
        api({ a: 'add', pin: S.pin, name: S.name, amount: S.amount, type: S.type, rid: S.rid }).then(function (d) {
          if (d.ok) { resultSheet(d); }
          else if (!authFail(d)) { msg.textContent = d.error; msg.hidden = false; yes.disabled = false; yes.textContent = '✅ আবার চেষ্টা'; }
          else closeSheet();
        }).catch(function (e) { msg.textContent = netErr(e); msg.hidden = false; yes.disabled = false; yes.textContent = '✅ আবার চেষ্টা'; })
          .then(function () { S.busy = false; });
      };
      r.appendChild(no); r.appendChild(yes); b.appendChild(r);
    });
  }

  function resultSheet(d) {
    openSheet(function (b) {
      b.appendChild(el('div', 'big-amt', '✅ ' + d.name + ' — ' + d.amount + ' Tk'));
      kv(b, 'মোট জমা', d.fin.paid + ' Tk');
      kv(b, 'এখন', finText(d.fin));
      b.appendChild(el('p', 'muted', d.note.replace(/^✅[^·]*·\s*[^·]*·\s*/, '')));
      var r = el('div', 'row2');
      if (d.wa) { var a = el('a', 'btn wa', '💬 WhatsApp-এ পাঠাও'); a.href = d.wa; a.target = '_blank'; a.rel = 'noopener'; r.appendChild(a); }
      else r.appendChild(el('div', 'muted center', 'WhatsApp নম্বর নেই (Contacts)'));
      b.appendChild(r);
      var r2 = el('div', 'row2');
      var undo = el('button', 'btn danger', '↩️ Undo');
      undo.onclick = function () { doUndo(d.id, d.name, d.amount, undo); };
      var done = el('button', 'btn primary', 'নতুন এন্ট্রি');
      done.onclick = function () { closeSheet(); resetEntry(); drawNames(); drawAmts(); updateGo(); refresh().then(drawNames); loadRecent(); };
      r2.appendChild(undo); r2.appendChild(done); b.appendChild(r2);
    });
  }

  function doUndo(id, name, amount, btn) {
    if (S.busy) return;
    if (!window.confirm(name + '-এর ' + amount + ' Tk এন্ট্রি বাতিল করবে?')) return;
    S.busy = true; if (btn) btn.disabled = true;
    api({ a: 'undo', pin: S.pin, id: id }).then(function (d) {
      if (d.ok) { closeSheet(); toast('↩️ বাতিল হয়েছে — ' + d.name + ' · ' + d.amount + ' Tk'); resetEntry(); refresh().then(drawNames); loadRecent(); }
      else if (!authFail(d)) { toast(d.error); if (btn) btn.disabled = false; }
    }).catch(function (e) { toast(netErr(e)); if (btn) btn.disabled = false; })
      .then(function () { S.busy = false; });
  }

  function loadRecent() {
    var box = $('recent'); clear(box);
    api({ a: 'recent', pin: S.pin }).then(function (d) {
      if (!d.ok) { authFail(d); return; }
      if (!d.items.length) { box.appendChild(el('p', 'muted', 'এখনো কোনো এন্ট্রি নেই।')); return; }
      d.items.forEach(function (it) {
        var row = el('div', 'row' + (it.state === 'Undone' ? ' gone' : ''));
        var left = el('div');
        left.appendChild(el('div', 'n', it.name + ' · ' + it.amount + ' Tk' + (it.type === 'Stipend' ? ' (স্টাইপেন্ড)' : '')));
        left.appendChild(el('div', 's', it.time + (it.state === 'Undone' ? ' · বাতিল' : '')));
        row.appendChild(left);
        if (it.state === 'Active') {
          var u = el('button', 'btn small danger', 'Undo');
          u.onclick = function () { doUndo(it.id, it.name, it.amount, u); };
          row.appendChild(u);
        }
        box.appendChild(row);
      });
    }).catch(function (e) { box.appendChild(el('p', 'err', netErr(e))); });
  }

  // ---------- জোড়া লাগানো ----------
  $('goEntry').onclick = gotoEntry;
  $('pinOk').onclick = submitPin;
  $('pinInput').onkeydown = function (e) { if (e.key === 'Enter') submitPin(); };
  $('logout').onclick = function () { S.pin = ''; store('tourPin', null); show('viewPage'); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (b) { b.onclick = function () { show('viewPage'); refresh(); }; });
  Array.prototype.forEach.call($('typeSeg').children, function (b) {
    b.onclick = function () { S.type = b.getAttribute('data-type'); Array.prototype.forEach.call($('typeSeg').children, function (x) { x.className = x === b ? 'on' : ''; }); };
  });
  $('amtCustom').oninput = function () { if (!$('amtCustom').value) { S.amount = 0; } else { S.amount = 0; } drawAmts(); updateGo(); };
  $('toConfirm').onclick = confirmSheet;
  $('sheet').onclick = function (e) { if (e.target === $('sheet') && !S.busy) closeSheet(); };
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('viewPage').hidden) refresh(); });

  S.pin = load('tourPin');
  refresh();
})();
