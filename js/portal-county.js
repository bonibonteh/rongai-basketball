// KNOW YOUR COUNTY management. Editing needs content.manage; verifying/publishing needs content.publish. Enforced by Supabase RLS + triggers.
(function () {
  'use strict';
  const RB = window.RBT, sb = RB.sb, P = RB.P;
  const { $, $$, esc, can, q, toast, card, empty, btn, chip } = P;
  const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { P.fail(e); } };
  const BUCKET = 'county-media', MB = 1048576;
  const S = { tab: 'dash', county: 13, counties: [] };
  const CATS = ['Youth empowerment', 'Sports development', 'Community project', 'Scholarships and education', 'Infrastructure', 'Employment and skills', 'Partnership'];
  const NEXT = { draft: ['pending', 'Submit for verification'], pending: ['verified', 'Verify'], verified: ['published', 'Publish'] };
  const n = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  const num = (v) => (v == null ? '-' : Number(v).toLocaleString('en-KE'));
  const url = (p) => (p ? sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl : '');
  const cname = (c) => (S.counties.find((x) => x.code === c) || {}).name || 'County ' + c;
  const inp = 'mt-1 w-full bg-black/50 border border-rbtBorder rounded-lg p-2.5 text-sm text-white normal-case font-normal';

  // ---------- generic form modal with image / PDF upload ----------
  function form(title, fields, initial) {
    initial = initial || {};
    return new Promise((resolve) => {
      const w = document.createElement('div'); w.className = 'fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 p-4';
      const field = (f) => {
        const v = initial[f.name] != null ? initial[f.name] : f.value != null ? f.value : '';
        const lab = '<label class="block text-xs font-bold uppercase text-gray-300 ' + (f.wide ? 'sm:col-span-2' : '') + '">' + esc(f.label) + (f.req ? ' *' : '');
        if (f.type === 'file') return lab + '<input type="file" name="' + f.name + '" accept="' + (f.pdf ? 'application/pdf' : 'image/jpeg,image/png,image/webp') + '" class="mt-1 w-full text-xs text-gray-300">' + (v ? '<span class="block text-[11px] text-gray-400 normal-case font-normal mt-1">Current file kept unless you choose a new one.</span>' : '') + (f.pdf ? '' : '<img data-prev="' + f.name + '" alt="" class="mt-2 max-h-32 rounded-lg ' + (v ? '' : 'hidden') + '" src="' + esc(v ? url(v) : '') + '">') + '</label>';
        if (f.type === 'select') return lab + '<select name="' + f.name + '" class="' + inp + '">' + f.options.map((o) => '<option value="' + esc(o) + '" ' + (String(o) === String(v) ? 'selected' : '') + '>' + esc((f.labels && f.labels[o]) || o) + '</option>').join('') + '</select></label>';
        if (f.type === 'textarea') return lab + '<textarea name="' + f.name + '" rows="3" class="' + inp + '">' + esc(v) + '</textarea></label>';
        if (f.type === 'checkbox') return '<label class="flex items-start gap-2 text-xs text-gray-200 sm:col-span-2"><input type="checkbox" name="' + f.name + '" ' + (v ? 'checked' : '') + ' class="mt-0.5"><span>' + esc(f.label) + '</span></label>';
        return lab + '<input name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '" ' + (f.req ? 'required' : '') + ' class="' + inp + '"></label>';
      };
      w.innerHTML = '<form class="bg-rbtCard border border-rbtBorder rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-3"><h3 class="font-heading font-bold text-lg text-white">' + esc(title) + '</h3><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' + fields.map(field).join('') + '</div><p class="hidden text-xs text-red-300" data-err></p><div class="flex justify-end gap-2"><button type="button" data-cancel class="px-4 py-2 rounded-lg border border-rbtBorder text-xs text-gray-300">Cancel</button><button data-save class="px-4 py-2 rounded-lg bg-rbtOrange text-black text-xs font-bold uppercase">Save as draft</button></div></form>';
      document.body.appendChild(w); const f = $('form', w);
      $$('input[type=file]', w).forEach((el) => el.addEventListener('change', () => { const im = $('[data-prev="' + el.name + '"]', w); if (im && el.files[0]) { im.src = URL.createObjectURL(el.files[0]); im.classList.remove('hidden'); } }));
      $('[data-cancel]', w).onclick = () => { w.remove(); resolve(null); };
      f.onsubmit = async (e) => {
        e.preventDefault(); const out = {}, err = $('[data-err]', w), save = $('[data-save]', w);
        fields.forEach((x) => { const el = f.elements[x.name]; out[x.name] = x.type === 'file' ? el.files[0] || null : x.type === 'checkbox' ? el.checked : el.value.trim(); });
        try {
          save.disabled = true;
          for (const x of fields.filter((z) => z.type === 'file')) {
            if (!out[x.name]) { out[x.name] = initial[x.name] || null; continue; }
            save.textContent = 'Uploading ' + x.label.replace(/ \(.*/, '') + '...';
            out[x.name] = await upload(out[x.name], !!x.pdf);
          }
          save.textContent = 'Saving...';
          await Promise.resolve(initial.__save ? initial.__save(out) : null);
          w.remove(); resolve(out);
        } catch (er) { err.textContent = RB.friendly ? RB.friendly(er) : er.message; err.classList.remove('hidden'); save.disabled = false; save.textContent = 'Save as draft'; }
      };
    });
  }
  async function upload(file, pdf) {
    const okType = pdf ? file.type === 'application/pdf' : /^image\/(jpeg|png|webp)$/.test(file.type);
    if (!okType) throw new Error(pdf ? 'Choose a PDF file.' : 'Choose a JPG, PNG or WebP image.');
    if (file.size > 8 * MB) throw new Error('File is larger than 8 MB.');
    const ext = pdf ? 'pdf' : { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
    const path = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '/' + Date.now() + '.' + ext;
    const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error('Upload failed: ' + error.message);
    return path;
  }
  const common = (it) => [
    { name: 'source', label: 'Source of information (e.g. IEBC 2022 results)', req: true, wide: true },
    { name: 'source_year', label: 'Year or date of the data', type: 'number' },
    { name: 'coverage', label: 'Geographic coverage', value: 'County', req: true }
  ];
  const meta = (r) => '<p class="text-[11px] text-gray-500 mt-1">Source: ' + esc(r.source) + (r.source_year ? ' (' + r.source_year + ')' : '') + ' &middot; Coverage: ' + esc(r.coverage) + ' &middot; Uploaded ' + esc(String(r.created_at || '').slice(0, 10)) + ' by ' + esc(r.uploaded_by_name || 'unknown') + (r.verified_at ? ' &middot; Verified ' + esc(String(r.verified_at).slice(0, 10)) : '') + '</p>';
  function actions(table, r, editAttr) {
    const nx = NEXT[r.status], pub = can('content.publish'), out = [];
    out.push(btn('Edit', editAttr));
    if (nx && (r.status === 'draft' || pub)) out.push(btn(nx[1], 'data-st="' + table + '|' + (r.id || r.county_code) + '|' + nx[0] + '"', 'primary'));
    if (r.status !== 'draft' && (pub || r.status === 'pending')) out.push(btn('Back to draft', 'data-st="' + table + '|' + (r.id || r.county_code) + '|draft"'));
    if (table !== 'county_profiles' && (r.status === 'draft' || pub)) out.push(btn('Delete', 'data-del="' + table + '|' + r.id + '"'));
    return '<div class="flex flex-wrap gap-2 mt-2">' + out.join('') + '</div>';
  }
  const pk = (table) => (table === 'county_profiles' ? 'county_code' : 'id');

  // ---------- views ----------
  async function render(main) {
    if (!can('content.manage') && !can('content.publish')) return (main.innerHTML = empty('You do not have permission to manage Know Your County.'));
    if (!S.counties.length) S.counties = await q(sb.from('counties').select('*').order('code'));
    const tabs = [['dash', 'Dashboard'], ['county', 'Counties'], ['elect', 'Election statistics'], ['leaders', 'Meet our leaders'], ['parties', 'Political parties'], ['impact', 'Community impact']];
    main.innerHTML = '<div class="max-w-6xl mx-auto space-y-4"><div class="flex flex-wrap gap-2">' + tabs.map((t) => '<button data-kt="' + t[0] + '" class="px-3 py-2 rounded-lg text-xs font-bold uppercase ' + (S.tab === t[0] ? 'bg-rbtOrange text-black' : 'bg-black/30 border border-rbtBorder text-gray-300') + '">' + t[1] + '</button>').join('') + '</div>'
      + (!['dash', 'leaders', 'parties'].includes(S.tab) ? '<div class="flex items-center gap-2"><label class="text-xs font-bold uppercase text-gray-300" for="kc-sel">County</label><select id="kc-sel" class="bg-black/50 border border-rbtBorder rounded-lg p-2 text-sm text-white">' + S.counties.map((c) => '<option value="' + c.code + '" ' + (c.code === S.county ? 'selected' : '') + '>' + c.code + ' ' + esc(c.name) + '</option>').join('') + '</select></div>' : '')
      + '<div id="kc-body"></div></div>';
    $$('[data-kt]', main).forEach((b) => (b.onclick = () => { S.tab = b.dataset.kt; render(main); }));
    const sel = $('#kc-sel', main); if (sel) sel.onchange = () => { S.county = +sel.value; render(main); };
    const body = $('#kc-body', main);
    await ({ dash, county, elect, leaders, parties, impact }[S.tab])(body, main);
    $$('[data-st]', main).forEach((b) => (b.onclick = guard(async () => {
      const [t, id, st] = b.dataset.st.split('|'); const { error } = await sb.from(t).update({ status: st }).eq(pk(t), id); if (error) throw error;
      toast(st === 'published' ? 'Published. It is now on the public site.' : 'Status updated to ' + st + '.'); render(main);
    })));
    $$('[data-del]', main).forEach((b) => (b.onclick = guard(async () => {
      if (!confirm('Delete this record?')) return; const [t, id] = b.dataset.del.split('|'); const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error; toast('Deleted.'); render(main);
    })));
  }

  async function dash(body) {
    const [pr, el, ld, im] = await Promise.all(['county_profiles', 'election_stats', 'county_leaders', 'county_impact'].map((t) => q(sb.from(t).select('*'))));
    const ok = (r) => r.status === 'verified' || r.status === 'published';
    const sum = (k, rows) => rows.filter(ok).reduce((a, r) => a + (Number(r[k]) || 0), 0);
    const all = [...pr, ...el, ...ld, ...im], cnt = (s) => all.filter((r) => r.status === s).length;
    const stat = (v, l, note) => '<div class="bg-black/30 border border-rbtBorder rounded-xl p-4"><p class="font-heading font-black text-3xl text-white">' + v + '</p><p class="text-xs uppercase font-bold text-rbtOrange mt-1">' + l + '</p>' + (note ? '<p class="text-[11px] text-gray-500 mt-1">' + note + '</p>' : '') + '</div>';
    body.innerHTML = card('Overview', '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">'
      + stat(pr.filter(ok).length + ' / 47', 'Counties covered', 'verified or published profiles') + stat(num(sum('constituencies', pr)), 'Constituencies', 'from verified profiles') + stat(num(sum('wards', pr)), 'Wards', 'from verified profiles')
      + stat(num(sum('registered_voters', pr)) , 'Registered voters', 'verified data only') + stat(num(sum('polling_stations', pr)), 'Polling stations', 'verified data only')
      + stat(cnt('published'), 'Published records') + stat(cnt('draft'), 'Drafts') + stat(cnt('pending'), 'Awaiting verification') + '</div>'
      + '<p class="text-xs text-gray-500 mt-3">Totals count only verified or published records. Nothing here is pre-filled: every figure was entered by an administrator with a source.</p>')
      + card('Workflow', '<p class="text-sm text-gray-300">DRAFT &rarr; PENDING VERIFICATION &rarr; VERIFIED &rarr; PUBLISHED. Only published records appear on the public website. Editing a verified or published record sends it back to draft.</p>');
  }

  async function county(body, main) {
    const rows = await q(sb.from('county_profiles').select('*').eq('county_code', S.county)), r = rows[0];
    const fields = [
      { name: 'description', label: 'County description', type: 'textarea', wide: true }, { name: 'photo_path', label: 'County photograph', type: 'file', wide: true },
      { name: 'population', label: 'Population', type: 'number' }, { name: 'population_year', label: 'Population year', type: 'number' },
      { name: 'constituencies', label: 'Constituencies', type: 'number' }, { name: 'wards', label: 'Wards', type: 'number' },
      { name: 'polling_stations', label: 'Polling stations', type: 'number' }, { name: 'registered_voters', label: 'Registered voters', type: 'number' },
      { name: 'other_info', label: 'Other public information', type: 'textarea', wide: true }, ...common()
    ];
    body.innerHTML = card(esc(cname(S.county)) + ' profile', r
      ? '<div class="flex gap-4">' + (r.photo_path ? '<img src="' + esc(url(r.photo_path)) + '" class="w-28 h-20 object-cover rounded-lg" alt="">' : '') + '<div class="min-w-0"><p class="text-sm text-gray-200">' + esc(r.description || 'No description yet.') + '</p><p class="text-xs text-gray-400 mt-2">Population ' + num(r.population) + ' &middot; Constituencies ' + num(r.constituencies) + ' &middot; Wards ' + num(r.wards) + ' &middot; Polling stations ' + num(r.polling_stations) + ' &middot; Registered voters ' + num(r.registered_voters) + '</p><p class="mt-1">' + chip(r.status) + '</p>' + meta(r) + '</div></div>' + actions('county_profiles', r, 'id="kc-edit"')
      : '<p class="text-sm text-gray-400 mb-3">No profile has been entered for this county yet.</p>' + btn('Add county profile', 'id="kc-edit"', 'primary'));
    $('#kc-edit', body).onclick = guard(async () => {
      const init = { ...(r || {}), __save: async (v) => {
        const row = { county_code: S.county, description: v.description || null, photo_path: v.photo_path, population: n(v.population), population_year: n(v.population_year), constituencies: n(v.constituencies), wards: n(v.wards), polling_stations: n(v.polling_stations), registered_voters: n(v.registered_voters), other_info: v.other_info || null, source: v.source, source_year: n(v.source_year), coverage: v.coverage };
        const res = r ? await sb.from('county_profiles').update(row).eq('county_code', S.county) : await sb.from('county_profiles').insert(row);
        if (res.error) throw res.error;
      } };
      if (await form((r ? 'Edit ' : 'Add ') + cname(S.county) + ' profile', fields, init)) { toast('Saved as draft.'); render(main); }
    });
  }

  const eFields = () => [
    { name: 'election_year', label: 'Election year', type: 'number', req: true, value: 2022 }, { name: 'election_type', label: 'Election type', value: 'General Election', req: true },
    { name: 'constituency', label: 'Constituency (blank = whole county)' }, { name: 'ward', label: 'Ward (optional)' },
    { name: 'registered_voters', label: 'Registered voters', type: 'number' }, { name: 'votes_cast', label: 'Voters who voted', type: 'number' },
    { name: 'valid_votes', label: 'Valid votes', type: 'number' }, { name: 'rejected_votes', label: 'Rejected ballots', type: 'number' },
    { name: 'polling_stations', label: 'Polling stations', type: 'number' }, { name: 'source_url', label: 'Source link (https://)', wide: true },
    { name: 'notes', label: 'Notes', wide: true }, { name: 'document_path', label: 'Supporting document (PDF)', type: 'file', pdf: true, wide: true }, ...common()
  ];
  const turnout = (r) => (r.registered_voters && r.votes_cast != null ? (r.votes_cast / r.registered_voters * 100).toFixed(1) + '%' : '-');
  async function elect(body, main) {
    const rows = await q(sb.from('election_stats').select('*').eq('county_code', S.county).order('election_year', { ascending: false }).order('constituency', { nullsFirst: true }));
    body.innerHTML = card('Election statistics: ' + esc(cname(S.county)), '<div class="flex flex-wrap gap-2 mb-3">' + btn('Add statistics', 'id="ke-add"', 'primary') + btn('Import CSV', 'id="ke-csv"') + btn('CSV template', 'id="ke-tpl"') + '</div><p class="text-[11px] text-gray-500 mb-3">Use official IEBC figures. Every row needs a source. For Excel files, save as CSV first.</p>'
      + (rows.length ? '<div class="space-y-3">' + rows.map((r) => '<div class="bg-black/30 border border-rbtBorder rounded-xl p-3"><div class="flex justify-between gap-2 flex-wrap"><b class="text-white text-sm">' + r.election_year + ' ' + esc(r.election_type) + ' &middot; ' + esc(r.ward || r.constituency || 'Whole county') + '</b>' + chip(r.status) + '</div><p class="text-xs text-gray-300 mt-1">Registered ' + num(r.registered_voters) + ' &middot; Voted ' + num(r.votes_cast) + ' &middot; Valid ' + num(r.valid_votes) + ' &middot; Rejected ' + num(r.rejected_votes) + ' &middot; Polling stations ' + num(r.polling_stations) + ' &middot; Turnout ' + turnout(r) + '</p>' + (r.document_path ? '<a class="text-xs text-rbtGold underline" target="_blank" rel="noopener" href="' + esc(url(r.document_path)) + '">Supporting PDF</a>' : '') + meta(r) + actions('election_stats', r, 'data-ee="' + r.id + '"') + '</div>').join('') + '</div>' : empty('No statistics entered for this county yet.')));
    const edit = (r) => guard(async () => {
      const init = { ...(r || {}), __save: async (v) => {
        const row = { county_code: S.county, election_year: n(v.election_year), election_type: v.election_type, constituency: v.constituency || null, ward: v.ward || null, registered_voters: n(v.registered_voters), votes_cast: n(v.votes_cast), valid_votes: n(v.valid_votes), rejected_votes: n(v.rejected_votes), polling_stations: n(v.polling_stations), source_url: v.source_url || null, notes: v.notes || null, document_path: v.document_path, source: v.source, source_year: n(v.source_year), coverage: v.coverage };
        const res = r ? await sb.from('election_stats').update(row).eq('id', r.id) : await sb.from('election_stats').insert(row);
        if (res.error) throw res.error;
      } };
      if (await form(r ? 'Edit statistics' : 'Add election statistics', eFields(), init)) { toast('Saved as draft.'); render(main); }
    });
    $('#ke-add', body).onclick = edit(null);
    $$('[data-ee]', body).forEach((b) => (b.onclick = edit(rows.find((x) => x.id === b.dataset.ee))));
    $('#ke-tpl', body).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CSV_HEAD.join(',') + '\n' + cname(S.county) + ',2022,General Election,,,0,0,0,0,0,IEBC 2022 official results,,2022,County\n'], { type: 'text/csv' })); a.download = 'election-statistics-template.csv'; a.click(); };
    $('#ke-csv', body).onclick = guard(() => csvImport(main));
  }

  // ---------- CSV bulk import: validate everything first, then save as drafts ----------
  const CSV_HEAD = ['county', 'election_year', 'election_type', 'constituency', 'ward', 'registered_voters', 'votes_cast', 'valid_votes', 'rejected_votes', 'polling_stations', 'source', 'source_url', 'source_year', 'coverage'];
  function parseCSV(t) {
    const rows = []; let row = [], c = '', qt = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i];
      if (qt) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else qt = false; } else c += ch; }
      else if (ch === '"') qt = true; else if (ch === ',') { row.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(c); c = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
      else c += ch; }
    row.push(c); if (row.some((x) => x.trim())) rows.push(row); return rows;
  }
  function validateRows(text) {
    const t = parseCSV(text.replace(/^﻿/, '')), errs = [], out = [];
    if (t.length < 2) return { errs: ['The file has no data rows.'], out };
    const head = t[0].map((h) => h.trim().toLowerCase()), miss = ['county', 'election_year', 'source'].filter((h) => !head.includes(h));
    if (miss.length) return { errs: ['Missing required column(s): ' + miss.join(', ') + '. Download the template to see the format.'], out };
    const seen = new Set();
    t.slice(1).forEach((cells, i) => {
      const ln = i + 2, g = {}; head.forEach((h, k) => (g[h] = (cells[k] || '').trim())); const e = (m) => errs.push('Row ' + ln + ': ' + m);
      const co = S.counties.find((c) => c.name.toLowerCase() === g.county.toLowerCase() || String(c.code) === g.county);
      if (!co) return e('county "' + g.county + '" is not one of the 47 counties.');
      const year = Number(g.election_year); if (!(year >= 1960 && year <= 2100)) e('election_year must be a year.');
      if (g.source.length < 3) e('source is required.');
      const nums = {}; ['registered_voters', 'votes_cast', 'valid_votes', 'rejected_votes', 'polling_stations'].forEach((k) => { if (g[k] === '') nums[k] = null; else if (!/^\d+$/.test(g[k])) e(k + ' must be a whole number (no commas).'); else nums[k] = Number(g[k]); });
      if (nums.votes_cast != null && nums.registered_voters != null && nums.votes_cast > nums.registered_voters) e('voters who voted exceed registered voters.');
      if (nums.valid_votes != null && nums.rejected_votes != null && nums.votes_cast != null && nums.valid_votes + nums.rejected_votes > nums.votes_cast) e('valid + rejected votes exceed votes cast.');
      if (g.ward && !g.constituency) e('a ward needs its constituency.');
      if (g.source_url && !/^https:\/\//.test(g.source_url)) e('source_url must start with https://');
      const key = [co.code, year, g.election_type || 'General Election', g.constituency, g.ward].join('|'); if (seen.has(key)) e('duplicate of an earlier row in this file.'); seen.add(key);
      out.push({ county_code: co.code, election_year: year, election_type: g.election_type || 'General Election', constituency: g.constituency || null, ward: g.ward || null, ...nums, source: g.source, source_url: g.source_url || null, source_year: g.source_year ? Number(g.source_year) : null, coverage: g.coverage || (g.ward ? 'Ward' : g.constituency ? 'Constituency' : 'County') });
    });
    return { errs, out };
  }
  function csvImport(main) {
    return new Promise((resolve) => {
      const w = document.createElement('div'); w.className = 'fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 p-4';
      w.innerHTML = '<div class="bg-rbtCard border border-rbtBorder rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-3"><h3 class="font-heading font-bold text-lg text-white">Import election statistics (CSV)</h3><p class="text-xs text-gray-400">Columns: ' + CSV_HEAD.join(', ') + '. The whole file is checked first; nothing is saved if any row has an error. Rows are saved as drafts.</p><input type="file" accept=".csv,text/csv" class="text-xs text-gray-300"><div data-res class="text-xs"></div><div class="flex justify-end gap-2"><button data-x class="px-4 py-2 rounded-lg border border-rbtBorder text-xs text-gray-300">Close</button><button data-go disabled class="px-4 py-2 rounded-lg bg-rbtOrange text-black text-xs font-bold uppercase disabled:opacity-40">Save rows as draft</button></div></div>';
      document.body.appendChild(w); let rows = [];
      $('[data-x]', w).onclick = () => { w.remove(); resolve(); };
      $('input', w).onchange = async (e) => {
        const f = e.target.files[0], res = $('[data-res]', w), go = $('[data-go]', w); go.disabled = true; if (!f) return;
        if (f.size > 2 * MB) { res.innerHTML = '<p class="text-red-300">File is larger than 2 MB.</p>'; return; }
        const v = validateRows(await f.text()); rows = v.out;
        res.innerHTML = v.errs.length ? '<p class="text-red-300 font-bold mb-1">' + v.errs.length + ' problem(s). Fix the file and choose it again.</p><ul class="list-disc pl-5 text-red-200 space-y-0.5">' + v.errs.slice(0, 25).map((x) => '<li>' + esc(x) + '</li>').join('') + (v.errs.length > 25 ? '<li>...and ' + (v.errs.length - 25) + ' more</li>' : '') + '</ul>' : '<p class="text-emerald-300 font-bold">' + rows.length + ' row(s) are valid and ready to save.</p>';
        go.disabled = v.errs.length > 0;
      };
      $('[data-go]', w).onclick = guard(async () => {
        const go = $('[data-go]', w); go.disabled = true; go.textContent = 'Saving...';
        for (let i = 0; i < rows.length; i += 100) { const { error } = await sb.from('election_stats').insert(rows.slice(i, i + 100)); if (error) { go.disabled = false; go.textContent = 'Save rows as draft'; throw new Error(error.code === '23505' ? 'Some of these rows already exist for this county and year.' : error.message); } }
        toast(rows.length + ' rows saved as drafts.'); w.remove(); resolve(); render(main);
      });
    });
  }

  // ---------- leadership directory: filters, office holders vs aspirants, party affiliation ----------
  const OFFICES = ['Governor', 'Senator', 'Woman Representative', 'Member of Parliament', 'Member of County Assembly', 'Other'];
  const LF = S.lf = { county: '13', office: '', party: '', type: '', status: '' };
  const pname = (id) => { const p = (S.parties || []).find((x) => x.id === id); return p ? p.abbreviation : null; };
  const sel = (id, label, opts, val) => '<label class="text-[11px] font-bold uppercase text-gray-400">' + label + '<select data-lf="' + id + '" class="mt-1 block bg-black/50 border border-rbtBorder rounded-lg p-2 text-xs text-white normal-case font-normal">' + opts.map((o) => '<option value="' + esc(o[0]) + '" ' + (String(o[0]) === String(val) ? 'selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';

  async function leaders(body, main) {
    S.parties = await q(sb.from('political_parties').select('*').order('abbreviation'));
    let qy = sb.from('county_leaders').select('*').order('county_code').order('office_level').order('full_name');
    if (LF.county) qy = qy.eq('county_code', +LF.county);
    if (LF.office) qy = qy.eq('office_level', LF.office);
    if (LF.type) qy = qy.eq('leader_type', LF.type);
    if (LF.status) qy = qy.eq('status', LF.status);
    if (LF.party === 'none') qy = qy.is('party_id', null); else if (LF.party) qy = qy.eq('party_id', LF.party);
    const rows = await q(qy);
    body.innerHTML = card('Leadership directory', '<p class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2 mb-3">Informational directory only. Never rank leaders or candidates and never imply endorsement by the league, its teams or players. Do not assign a party from a poster or rumour: record the confirming source. Keep office holders and 2027 aspirants as separate records.</p>'
      + '<div class="flex flex-wrap gap-3 mb-3 items-end">'
      + sel('county', 'County', [['', 'All counties'], ...S.counties.map((c) => [c.code, c.name])], LF.county)
      + sel('office', 'Position', [['', 'All positions'], ...OFFICES.map((o) => [o, o])], LF.office)
      + sel('party', 'Party', [['', 'All parties'], ['none', 'No party recorded'], ...S.parties.map((p) => [p.id, p.abbreviation])], LF.party)
      + sel('type', 'Type', [['', 'Office holders and aspirants'], ['office_holder', 'Current office holders'], ['aspirant', 'Aspirants and candidates']], LF.type)
      + sel('status', 'Verification', [['', 'Any status'], ['draft', 'Draft'], ['pending', 'Pending verification'], ['verified', 'Verified'], ['published', 'Published']], LF.status)
      + btn('Add leader or aspirant', 'id="kl-add"', 'primary') + '</div>'
      + (rows.length ? '<p class="text-[11px] text-gray-500 mb-2">' + rows.length + ' record(s)</p><div class="grid grid-cols-1 md:grid-cols-2 gap-3">' + rows.map((r) => '<div class="bg-black/30 border ' + (r.leader_type === 'aspirant' ? 'border-amber-500/40' : 'border-rbtBorder') + ' rounded-xl p-3 flex gap-3">' + (r.photo_path ? '<img src="' + esc(url(r.photo_path)) + '" class="w-16 h-16 rounded-lg object-cover" alt="">' : '')
        + '<div class="min-w-0"><b class="text-white text-sm">' + esc(r.full_name) + '</b> ' + chip(r.status) + (r.leader_type === 'aspirant' ? ' <span class="text-[10px] font-bold uppercase text-amber-300">Aspirant ' + (r.election_year || '') + '</span>' : r.term_status === 'former' ? ' <span class="text-[10px] font-bold uppercase text-gray-400">Former</span>' : ' <span class="text-[10px] font-bold uppercase text-emerald-300">Current</span>')
        + '<p class="text-xs text-rbtGold">' + esc(r.position) + ' &middot; ' + esc(cname(r.county_code)) + (r.constituency ? ' &middot; ' + esc(r.constituency) : '') + '</p>'
        + '<p class="text-xs ' + (r.party_status === 'confirmed' ? 'text-emerald-300' : 'text-amber-300') + '">Party: ' + (r.party_status === 'confirmed' ? esc(pname(r.party_id) || '?') + ' (confirmed ' + esc(r.party_verified_at || '') + ')' : r.party_status === 'independent' ? 'Independent' : (r.party_status === 'reported' ? esc(pname(r.party_id) || '?') + ' (reported, confirmation pending)' : r.party_id ? esc(pname(r.party_id)) + ' supplied, not shown yet' : 'pending official confirmation')) + '</p>'
        + (r.photo_path && !r.photo_permission ? '<p class="text-[11px] text-amber-300">Photo hidden publicly: no permission recorded.</p>' : '') + (!r.source_url && !r.document_path ? '<p class="text-[11px] text-amber-300">No source link or document yet: required before verifying.</p>' : '')
        + meta(r) + actions('county_leaders', r, 'data-le="' + r.id + '"') + '</div></div>').join('') + '</div>' : empty('No records match these filters.')));
    $$('[data-lf]', body).forEach((el) => (el.onchange = () => { LF[el.dataset.lf] = el.value; render(main); }));
    const edit = (r) => guard(async () => {
      const init = { ...(r || { leader_type: LF.type || 'office_holder', office_level: LF.office || 'Governor', term_status: 'current', party_status: 'pending', election_year: LF.type === 'aspirant' ? 2027 : '' }), party_id: r ? r.party_id : '', __save: async (v) => {
        const pid = v.party_id && v.party_id !== '-' ? v.party_id : null;
        const row = { county_code: r ? r.county_code : (+LF.county || S.county), full_name: v.full_name, position: v.position, office_level: v.office_level, leader_type: v.leader_type, term_status: v.term_status, election_year: v.leader_type === 'aspirant' ? n(v.election_year) : null,
          constituency: v.constituency || null, ward: v.ward || null, party_id: pid, party_status: v.party_status, party_source: v.party_source || null, party_source_url: v.party_source_url || null, party_verified_at: v.party_verified_at || null, previous_parties: v.previous_parties || null,
          photo_path: v.photo_path, photo_permission: v.photo_permission, bio: v.bio || null, responsibilities: v.responsibilities || null, public_statements: v.public_statements || null, youth_contributions: v.youth_contributions || null, initiatives: v.initiatives || null,
          website_url: v.website_url || null, social_url: v.social_url || null, source_url: v.source_url || null, document_path: v.document_path, source: v.source, source_year: n(v.source_year), coverage: v.coverage };
        const res = r ? await sb.from('county_leaders').update(row).eq('id', r.id) : await sb.from('county_leaders').insert(row);
        if (res.error) throw res.error;
      } };
      const partyOpts = ['-', ...S.parties.map((p) => p.id)];
      if (await form(r ? 'Edit ' + r.full_name : 'Add leader or aspirant', [
        { name: 'full_name', label: 'Full name', req: true }, { name: 'position', label: 'Position (as shown publicly)', req: true },
        { name: 'leader_type', label: 'Record type', type: 'select', options: ['office_holder', 'aspirant'], labels: { office_holder: 'Office holder', aspirant: 'Aspirant or candidate' } }, { name: 'office_level', label: 'Office', type: 'select', options: OFFICES },
        { name: 'term_status', label: 'Current or former office holder', type: 'select', options: ['current', 'former'] }, { name: 'election_year', label: 'Election year (aspirants only, e.g. 2027)', type: 'number' },
        { name: 'constituency', label: 'Constituency' }, { name: 'ward', label: 'Ward (MCAs)' },
        { name: 'party_id', label: 'Political party (choose from the parties list; "-" = none)', type: 'select', options: partyOpts, labels: Object.fromEntries([['-', 'No party recorded'], ...S.parties.map((p) => [p.id, p.abbreviation + ' - ' + p.name])]), wide: true },
        { name: 'party_status', label: 'Party affiliation status (confirmed needs a source and date)', type: 'select', options: ['pending', 'reported', 'confirmed', 'independent'], labels: { pending: 'Pending (not shown publicly)', reported: 'Reported (shown as pending official confirmation)', confirmed: 'Confirmed (needs source and date)', independent: 'Independent' } }, { name: 'party_verified_at', label: 'Date affiliation was verified', type: 'date' },
        { name: 'party_source', label: 'Source confirming the affiliation', wide: true }, { name: 'party_source_url', label: 'Affiliation source link (https://)', wide: true },
        { name: 'previous_parties', label: 'Previous parties (historical only)', wide: true },
        { name: 'photo_path', label: 'Photograph / campaign poster image', type: 'file' }, { name: 'photo_permission', label: 'I have this person\'s permission to show this image publicly.', type: 'checkbox' },
        { name: 'bio', label: 'Biography', type: 'textarea', wide: true }, { name: 'responsibilities', label: 'Public responsibilities', type: 'textarea', wide: true },
        { name: 'public_statements', label: 'Public statements and documented initiatives (with sources)', type: 'textarea', wide: true }, { name: 'youth_contributions', label: 'Contributions to youth and sports development', type: 'textarea', wide: true },
        { name: 'initiatives', label: 'Supported youth initiatives', type: 'textarea', wide: true }, { name: 'website_url', label: 'Official website (https://)' }, { name: 'social_url', label: 'Verified public profile (https://)' },
        { name: 'source_url', label: 'Source link: IEBC, Parliament, county or party (https://). Required to verify', wide: true }, { name: 'document_path', label: 'Or an official document (PDF)', type: 'file', pdf: true, wide: true }, ...common()], init)) { toast('Saved as draft.'); render(main); }
    });
    $('#kl-add', body).onclick = edit(null); $$('[data-le]', body).forEach((b) => (b.onclick = edit(rows.find((x) => x.id === b.dataset.le))));
  }

  async function parties(body, main) {
    const rows = await q(sb.from('political_parties').select('*').order('abbreviation'));
    S.parties = rows;
    body.innerHTML = card('Political parties', '<p class="text-[11px] text-gray-500 mb-3">Add each party once, with its logo. Leaders pick a party from this list. A party appears publicly only when published and when a leader\'s affiliation is confirmed.</p><div class="mb-3">' + btn('Add party', 'id="kp-add"', 'primary') + '</div>'
      + (rows.length ? '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' + rows.map((r) => '<div class="bg-black/30 border border-rbtBorder rounded-xl p-3 flex gap-3">' + (r.logo_path ? '<img src="' + esc(url(r.logo_path)) + '" class="w-14 h-14 object-contain bg-white/5 rounded-lg" alt="">' : '<div class="w-14 h-14 rounded-lg bg-black/50 flex items-center justify-center text-xs font-bold text-gray-500">' + esc(r.abbreviation) + '</div>') + '<div class="min-w-0"><b class="text-white text-sm">' + esc(r.abbreviation) + '</b> ' + chip(r.status) + '<p class="text-xs text-gray-300">' + esc(r.name) + '</p>' + meta(r) + actions('political_parties', r, 'data-pe="' + r.id + '"') + '</div></div>').join('') + '</div>' : empty('No parties yet.')));
    const edit = (r) => guard(async () => {
      const init = { ...(r || {}), __save: async (v) => {
        const row = { name: v.name, abbreviation: v.abbreviation, logo_path: v.logo_path, website_url: v.website_url || null, source: v.source, source_year: n(v.source_year), coverage: v.coverage };
        const res = r ? await sb.from('political_parties').update(row).eq('id', r.id) : await sb.from('political_parties').insert(row);
        if (res.error) throw res.error;
      } };
      if (await form(r ? 'Edit party' : 'Add party', [{ name: 'name', label: 'Full party name', req: true, wide: true }, { name: 'abbreviation', label: 'Abbreviation', req: true }, { name: 'website_url', label: 'Official website (https://)' }, { name: 'logo_path', label: 'Party logo', type: 'file', wide: true }, ...common().map((f) => (f.name === 'coverage' ? { ...f, value: 'National' } : f))], init)) { toast('Saved as draft.'); render(main); }
    });
    $('#kp-add', body).onclick = edit(null); $$('[data-pe]', body).forEach((b) => (b.onclick = edit(rows.find((x) => x.id === b.dataset.pe))));
  }

  async function impact(body, main) {
    const rows = await q(sb.from('county_impact').select('*').eq('county_code', S.county).order('project_date', { ascending: false, nullsFirst: false }));
    body.innerHTML = card('Community impact: ' + esc(cname(S.county)), '<div class="mb-3">' + btn('Add initiative', 'id="ki-add"', 'primary') + '</div>'
      + (rows.length ? '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' + rows.map((r) => '<div class="bg-black/30 border border-rbtBorder rounded-xl p-3 flex gap-3">' + (r.photo_path ? '<img src="' + esc(url(r.photo_path)) + '" class="w-16 h-16 rounded-lg object-cover" alt="">' : '') + '<div class="min-w-0"><b class="text-white text-sm">' + esc(r.title) + '</b> ' + chip(r.status) + '<p class="text-xs text-rbtGold">' + esc(r.category) + (r.project_date ? ' &middot; ' + esc(r.project_date) : '') + '</p>' + meta(r) + actions('county_impact', r, 'data-ie="' + r.id + '"') + '</div></div>').join('') + '</div>' : empty('No initiatives documented for this county yet.')));
    const edit = (r) => guard(async () => {
      const init = { ...(r || {}), __save: async (v) => {
        const row = { county_code: S.county, category: v.category, title: v.title, description: v.description || null, project_date: v.project_date || null, photo_path: v.photo_path, document_path: v.document_path, link_url: v.link_url || null, source: v.source, source_year: n(v.source_year), coverage: v.coverage };
        const res = r ? await sb.from('county_impact').update(row).eq('id', r.id) : await sb.from('county_impact').insert(row);
        if (res.error) throw res.error;
      } };
      if (await form(r ? 'Edit initiative' : 'Add initiative', [
        { name: 'title', label: 'Title', req: true, wide: true }, { name: 'category', label: 'Category', type: 'select', options: CATS }, { name: 'project_date', label: 'Date', type: 'date' },
        { name: 'description', label: 'Description', type: 'textarea', wide: true }, { name: 'photo_path', label: 'Photograph', type: 'file' }, { name: 'document_path', label: 'Supporting document (PDF)', type: 'file', pdf: true },
        { name: 'link_url', label: 'Link (https://)', wide: true }, ...common()], init)) { toast('Saved as draft.'); render(main); }
    });
    $('#ki-add', body).onclick = edit(null); $$('[data-ie]', body).forEach((b) => (b.onclick = edit(rows.find((x) => x.id === b.dataset.ie))));
  }

  P.modules.county = { render: (main) => guard(render)(main), watch: [] };
})();
