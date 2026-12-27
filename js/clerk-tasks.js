/* 서기 업무 일정 (supabase/164_clerk_tasks.sql)
 *
 *   SHSClerkTasks.canUse(user)      볼 수 있는가 — 노회장·서기·간사·최고관리자와 부서기
 *   SHSClerkTasks.mount(el, user)   임원방 「서기 업무 일정」
 *
 * 알림은 서버(run_clerk_tasks)가 서기·부서기에게 보낸다. 이 화면은 날짜를 고치고 끝냄을 표시하는 곳이다.
 * 누가 볼 수 있는지는 서버 규칙(RLS)이 다시 확인한다.
 */
var SHSClerkTasks = (function () {
  var S = { box: null, year: 0, rows: [], all: false, edit: null, msg: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function today() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5); }
  function koDate(d) {
    var m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return (+m[2]) + '월 ' + (+m[3]) + '일(' + '일월화수목금토'.charAt(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()) + ')';
  }
  function db() { return SHSCloud.init(); }

  function canUse(u) {
    if (!u || !u.cloud || typeof SHSCloud === 'undefined' || !SHSCloud.enabled()) return false;
    if (['superadmin', 'president', 'clerk', 'staff'].indexOf(u.role) !== -1) return true;
    return u.role === 'officer' && String(u.title || '').trim() === '부서기';
  }

  function mount(el) {
    if (!el) return;
    S.box = el;
    /* 12월에는 다음 해 준비를 함께 보도록 다음 해를 먼저 연다 */
    var t = today();
    S.year = +t.slice(0, 4) + (t.slice(5, 7) === '12' ? 1 : 0);
    load();
  }

  function load() {
    return db().then(function (c) {
      return c.from('clerk_tasks_dated').select('*').eq('year', S.year).order('on_date').order('id');
    }).then(function (r) {
      if (r.error) throw r.error;
      S.rows = r.data || [];
      draw();
    }).catch(function () {
      S.box.innerHTML = '<div class="notice-banner">서기 업무 일정을 불러오지 못했습니다. ' +
        '<code>supabase/164_clerk_tasks.sql</code> 을 아직 실행하지 않았다면 먼저 실행해 주세요.</div>';
    });
  }

  function left(r) {
    var n = dayDiff(r.on_date, today());
    if (r.done_on) return '<span class="pass">끝냄</span>';
    if (n < 0) return '<span class="fail">' + (-n) + '일 지남</span>';
    if (n === 0) return '<strong style="color:var(--navy)">오늘</strong>';
    return n + '일 남음';
  }

  function rowHtml(r) {
    var note = [r.when_text, r.meeting_kind && r.offset_days ? r.meeting_kind + ' 기준' : ''].filter(Boolean).join(' · ');
    return '<tr' + (r.done_on ? ' style="opacity:.6"' : '') + '>' +
      '<td>' + koDate(r.on_date) +
        (note ? '<br><small style="color:var(--gray-5)">' + esc(note) + '</small>' : '') + '</td>' +
      '<td class="left"><strong>' + esc(r.title) + '</strong>' +
        (r.detail ? '<br><small style="color:var(--gray-7)">' + esc(r.detail) + '</small>' : '') +
        (r.member_title ? '<br><small style="color:var(--navy)">회원 안내: ' +
          (r.is_fixed ? '14일 전과 3일 전에 나갑니다' : (r.meeting_kind ? '노회 일정에서 정기노회 날짜를 확정하면 나갑니다' : '구분을 확정으로 바꾸면 나갑니다')) + '</small>' : '') +
        (r.link ? '<br><a href="' + esc(r.link) + '" style="text-decoration:underline;color:var(--navy);font-size:.85rem">해당 화면 열기</a>' : '') + '</td>' +
      '<td style="white-space:nowrap">' + (r.is_fixed ? '확정' : esc(r.status)) + '</td>' +
      '<td style="white-space:nowrap">' + left(r) + '</td>' +
      '<td style="white-space:nowrap"><button class="btn sm' + (r.done_on ? ' ghost' : '') + '" data-ct="done" data-id="' + r.id + '">' +
        (r.done_on ? '되돌리기' : '끝냄') + '</button> ' +
        '<button class="btn ghost sm" data-ct="edit" data-id="' + r.id + '">고치기</button></td></tr>';
  }

  function formHtml(r) {
    var linked = !!r.meeting_kind;
    return '<div class="dash-box" style="margin-bottom:16px"><div class="box-head">' + (r.id ? '할 일 고치기' : '할 일 더하기') + '</div><div class="box-body">' +
      '<div class="field"><label for="ct-title">할 일</label><input type="text" id="ct-title" maxlength="120" value="' + esc(r.title) + '"></div>' +
      '<div class="field"><label for="ct-date">날짜</label><input type="date" id="ct-date" value="' + esc(r.on_date) + '">' +
        (linked ? '<small style="display:block;color:var(--gray-5);margin-top:5px">지금은 ' + esc(r.meeting_kind) +
          ' 날짜를 따라 움직입니다. 날짜를 바꾸면 그 날짜로 고정됩니다.</small>' : '') + '</div>' +
      '<div class="field"><label for="ct-status">구분</label><select id="ct-status">' +
        ['확정', '규칙', '예상'].map(function (x) { return '<option' + (x === r.status ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="ct-lead">며칠 전에 알릴까요</label><input type="number" id="ct-lead" min="0" max="90" value="' + esc(r.lead_days) + '"></div>' +
      '<div class="field"><label for="ct-detail">설명 (선택)</label><textarea id="ct-detail" rows="2" maxlength="500">' + esc(r.detail) + '</textarea></div>' +
      (r.member_title ? '<label style="display:block;margin-bottom:14px"><input type="checkbox" id="ct-member" checked> 회원에게도 마감 안내를 보냅니다</label>' : '') +
      '<button class="btn" data-ct="save">저장</button> <button class="btn ghost" data-ct="cancel">취소</button>' +
      (r.id ? ' <button class="btn ghost" data-ct="del" style="float:right">삭제</button>' : '') +
      '<div class="form-msg" id="ct-msg"></div></div></div>';
  }

  function draw() {
    var t = today(), open = S.rows.filter(function (r) { return !r.done_on; });
    var late = open.filter(function (r) { return r.on_date < t; }).length;
    var limit = new Date(Date.parse(t + 'T00:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
    var shown = S.all ? S.rows : open.filter(function (r) { return r.on_date <= limit; });
    var h = '<p>때가 되면 <strong>서기와 부서기</strong>의 알림함으로 알림이 갑니다. 주마다 한 번 모아서, 그리고 일마다 준비할 때와 하루 전에 보냅니다. ' +
      '끝낸 일은 <strong>끝냄</strong>을 눌러 주시면 더 알리지 않습니다.</p>' +
      '<div class="board-controls"><button class="btn ghost sm" data-ct="prev">◀ ' + (S.year - 1) + '년</button>' +
      '<strong style="align-self:center">' + S.year + '년</strong>' +
      '<button class="btn ghost sm" data-ct="next">' + (S.year + 1) + '년 ▶</button>' +
      '<span style="align-self:center;color:var(--gray-7)">남은 일 ' + open.length + '건' + (late ? ', <span class="fail">날짜 지난 일 ' + late + '건</span>' : '') + '</span>' +
      '<button class="btn ghost sm" data-ct="all">' + (S.all ? '60일 안의 일만 보기' : '한 해 전체 보기') + '</button>' +
      '<button class="btn sm" data-ct="add">할 일 더하기</button></div>';
    if (S.edit) h += formHtml(S.edit);
    if (!S.rows.length) {
      h += '<p style="color:var(--gray-5)">' + S.year + '년 할 일이 없습니다.</p>' +
        '<button class="btn" data-ct="copy">' + (S.year - 1) + '년 할 일을 ' + S.year + '년으로 옮기기</button>' +
        '<div class="form-msg err" id="ct-copy-msg"></div>';
    } else if (!shown.length) {
      h += '<p style="color:var(--gray-5)">앞으로 60일 안에 할 일이 없습니다.</p>';
    } else {
      h += '<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>날짜</th><th>할 일</th><th>구분</th><th>남은 날</th><th></th></tr></thead><tbody>' +
        shown.map(rowHtml).join('') + '</tbody></table></div>' +
        '<p style="font-size:.85rem;color:var(--gray-5)">정기노회에 맞춘 일은 노회 일정에 회의 날짜를 적으면 함께 옮겨집니다.</p>';
    }
    if (S.msg) h += '<div class="form-msg err">' + esc(S.msg) + '</div>';
    S.msg = '';
    S.box.innerHTML = h;
    Array.prototype.forEach.call(S.box.querySelectorAll('[data-ct]'), function (b) {
      b.addEventListener('click', function () { act(b.dataset.ct, +b.dataset.id, b); });
    });
  }

  function find(id) { return S.rows.filter(function (r) { return r.id === id; })[0]; }

  /* 서버에 적고 다시 불러온다. 한 줄도 바뀌지 않았으면 권한이 없는 것이다. */
  function write(fn, btn, showErr) {
    if (btn) btn.disabled = true;
    return db().then(fn).then(function (r) {
      if (r.error) throw r.error;
      if (Array.isArray(r.data) && !r.data.length) throw new Error('저장하지 못했습니다. 권한이나 OTP 확인 상태를 살펴 주세요.');
      S.edit = null;
      return load();
    }).catch(function (x) {
      if (btn) btn.disabled = false;
      showErr(x.message || String(x));
    });
  }

  function act(kind, id, btn) {
    var r = id ? find(id) : null;
    function low(m) { S.msg = m; draw(); }
    function inForm(m) {
      var el = document.getElementById('ct-msg');
      if (el) { el.className = 'form-msg err'; el.textContent = m; }
    }
    if (kind === 'prev' || kind === 'next') { S.year += kind === 'next' ? 1 : -1; S.edit = null; load(); return; }
    if (kind === 'all') { S.all = !S.all; draw(); return; }
    if (kind === 'cancel') { S.edit = null; draw(); return; }
    if (kind === 'add') { S.edit = { title: '', on_date: '', status: '확정', lead_days: 7, detail: '' }; draw(); return; }
    if (kind === 'edit') { S.edit = r; draw(); S.box.scrollIntoView({ block: 'start' }); return; }
    if (kind === 'done') {
      write(function (c) { return c.from('clerk_tasks').update({ done_on: r.done_on ? null : today() }).eq('id', id).select('id'); }, btn, low);
      return;
    }
    if (kind === 'del') {
      if (!confirm('「' + S.edit.title + '」을(를) 삭제하시겠습니까? 되돌릴 수 없습니다.')) return;
      write(function (c) { return c.from('clerk_tasks').delete().eq('id', S.edit.id).select('id'); }, btn, inForm);
      return;
    }
    if (kind === 'copy') {
      write(function (c) { return c.rpc('clerk_tasks_copy', { p_from: S.year - 1, p_to: S.year }).then(function (x) {
        if (!x.error && !x.data) throw new Error((S.year - 1) + '년 할 일이 없어 옮길 것이 없습니다.');
        return x;
      }); }, btn, function (m) { document.getElementById('ct-copy-msg').textContent = m; });
      return;
    }
    if (kind === 'save') {
      var o = S.edit, date = document.getElementById('ct-date').value;
      var v = {
        title: document.getElementById('ct-title').value.trim(),
        detail: document.getElementById('ct-detail').value.trim() || null,
        status: document.getElementById('ct-status').value,
        lead_days: parseInt(document.getElementById('ct-lead').value, 10)
      };
      if (!v.title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { inForm('할 일과 날짜를 적어 주세요.'); return; }
      if (!(v.lead_days >= 0 && v.lead_days <= 90)) { inForm('알릴 날은 0에서 90 사이로 적어 주세요.'); return; }
      if (date !== o.on_date) {
        v.due_on = date; v.year = +date.slice(0, 4); v.when_text = null;
        v.meeting_kind = null; v.offset_days = null;
      }
      var mem = document.getElementById('ct-member');
      if (mem && !mem.checked) { v.member_title = null; v.member_body = null; }
      write(function (c) {
        return o.id ? c.from('clerk_tasks').update(v).eq('id', o.id).select('id') : c.from('clerk_tasks').insert(v).select('id');
      }, btn, inForm);
    }
  }

  return { canUse: canUse, mount: mount };
})();
window.SHSClerkTasks = SHSClerkTasks;
