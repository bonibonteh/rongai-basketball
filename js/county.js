// Public "Know Your County": shows only PUBLISHED records (enforced by Supabase RLS). Nothing is invented: empty sections say so.
(function () {
  'use strict';
  const R = window.RBL; if (!R) return;
  const esc = R.esc, $ = (id) => document.getElementById(id);
  const num = (v) => (v == null ? null : Number(v).toLocaleString('en-KE'));
  const media = (p) => (p ? CFG_URL() + '/storage/v1/object/public/county-media/' + String(p).split('/').map(encodeURIComponent).join('/') : '');
  const CFG_URL = () => (window.RBT_CONFIG && window.RBT_CONFIG.SUPABASE_URL) || '';
  let counties = [], seq = 0;
  const empty = (t) => '<div class="bg-rbtCard border border-dashed border-rbtBorder rounded-xl p-5 text-sm text-gray-400">' + esc(t) + '</div>';
  const head = (t, sub) => '<div class="mt-8 mb-3"><h4 class="font-heading font-black text-xl uppercase text-white">' + t + '</h4>' + (sub ? '<p class="text-xs text-gray-400">' + sub + '</p>' : '') + '</div>';
  const src = (r) => '<span class="block text-[10px] text-gray-500 mt-1">Source: ' + esc(r.source) + (r.source_year ? ' (' + r.source_year + ')' : '') + ' &middot; Verified</span>';
  const stat = (v, l, r) => v == null ? '' : '<div class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl p-4"><p class="font-heading font-black text-2xl md:text-3xl text-white">' + v + '</p><p class="text-[11px] uppercase font-bold text-rbtOrange">' + l + '</p>' + src(r) + '</div>';
  const turnout = (r) => (r.registered_voters && r.votes_cast != null ? r.votes_cast / r.registered_voters * 100 : null);

  function people(p) {
    if (!p) return head('Our people') + empty('The profile for this county has not been published yet.');
    return head('Our people') + '<div class="grid grid-cols-1 lg:grid-cols-3 gap-4"><div class="lg:col-span-1">' + (p.photo_path ? '<img src="' + esc(media(p.photo_path)) + '" alt="" loading="lazy" class="w-full h-52 object-cover rounded-xl border border-rbtBorder">' : '') + '</div><div class="lg:col-span-2"><p class="text-gray-200 leading-relaxed">' + esc(p.description || '') + '</p>' + (p.other_info ? '<p class="text-sm text-gray-400 mt-3">' + esc(p.other_info) + '</p>' : '') + '</div></div>'
      + '<div class="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-4">' + stat(num(p.population), 'People' + (p.population_year ? ' (' + p.population_year + ')' : ''), p) + stat(num(p.constituencies), 'Constituencies', p) + stat(num(p.wards), 'Wards', p) + stat(num(p.polling_stations), 'Polling stations', p) + stat(num(p.registered_voters), 'Registered voters', p) + '</div>';
  }
  function chart(rows) {
    const max = Math.max(...rows.map((r) => r.registered_voters || 0), 1);
    return '<div class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl p-4 mt-3"><div class="flex items-end gap-5 h-44 overflow-x-auto" role="img" aria-label="Registered voters and voters who voted, by election year">' + rows.map((r) => {
      const a = (r.registered_voters || 0) / max * 100, b = (r.votes_cast || 0) / max * 100;
      return '<div class="flex flex-col items-center shrink-0"><div class="flex items-end gap-1 h-36"><div style="height:' + a + '%" class="w-7 bg-rbtBorder rounded-t" title="Registered ' + num(r.registered_voters) + '"></div><div style="height:' + b + '%" class="w-7 bg-rbtOrange rounded-t" title="Voted ' + num(r.votes_cast) + '"></div></div><span class="text-[11px] text-gray-300 mt-1 font-bold">' + r.election_year + '</span></div>';
    }).join('') + '</div><p class="text-[11px] text-gray-400 mt-2"><span class="inline-block w-2.5 h-2.5 bg-rbtBorder rounded-sm"></span> Registered voters &nbsp; <span class="inline-block w-2.5 h-2.5 bg-rbtOrange rounded-sm"></span> Voters who voted</p></div>';
  }
  function history(rows) {
    const c = rows.filter((r) => !r.constituency && !r.ward).sort((a, b) => b.election_year - a.election_year);
    if (!c.length) return head('Election history') + empty('No election results have been published for this county yet.');
    return head('Election history', 'Historical results. Figures are from the sources shown, not predictions.') + '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' + c.map((r) => {
      const t = turnout(r);
      return '<div class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl p-4"><div class="flex justify-between items-baseline"><b class="font-heading text-lg text-white">' + r.election_year + '</b><span class="text-[11px] text-gray-400 uppercase">' + esc(r.election_type) + '</span></div>'
        + (t != null ? '<p class="text-3xl font-heading font-black text-rbtOrange mt-1">' + t.toFixed(1) + '%<span class="text-xs text-gray-400 font-normal"> turnout</span></p><div class="h-2 bg-black/50 rounded-full mt-1 overflow-hidden"><div class="h-full bg-rbtOrange" style="width:' + Math.min(100, t) + '%"></div></div>' : '')
        + '<dl class="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mt-3 text-gray-300"><dt>Registered voters</dt><dd class="text-right text-white">' + (num(r.registered_voters) || '-') + '</dd><dt>People who voted</dt><dd class="text-right text-white">' + (num(r.votes_cast) || '-') + '</dd><dt>Valid votes</dt><dd class="text-right text-white">' + (num(r.valid_votes) || '-') + '</dd><dt>Rejected ballots</dt><dd class="text-right text-white">' + (num(r.rejected_votes) || '-') + '</dd><dt>Polling stations</dt><dd class="text-right text-white">' + (num(r.polling_stations) || '-') + '</dd></dl>'
        + src(r) + (r.document_path ? '<a class="text-[11px] text-rbtGold underline" target="_blank" rel="noopener" href="' + esc(media(r.document_path)) + '">Read the source document (PDF)</a>' : '') + '</div>';
    }).join('') + '</div>' + (c.length > 1 ? chart(c.slice().reverse()) : '');
  }
  function constituencies(rows) {
    const cs = rows.filter((r) => r.constituency && !r.ward); if (!cs.length) return head('Our constituencies') + empty('Constituency figures have not been published for this county yet.');
    const years = [...new Set(cs.map((r) => r.election_year))].sort((a, b) => b - a), y = years[0], list = cs.filter((r) => r.election_year === y).sort((a, b) => a.constituency.localeCompare(b.constituency));
    const wards = rows.filter((r) => r.ward && r.election_year === y);
    return head('Our constituencies', 'Voter turnout by constituency in ' + y + '. A longer bar means a bigger share of registered voters took part.') + '<div class="space-y-2">' + list.map((r) => {
      const t = turnout(r), w = wards.filter((x) => x.constituency === r.constituency);
      return '<div class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl p-3"><div class="flex justify-between gap-2 text-sm"><b class="text-white">' + esc(r.constituency) + '</b><span class="text-rbtOrange font-bold">' + (t != null ? t.toFixed(1) + '%' : '-') + '</span></div>'
        + (t != null ? '<div class="h-2 bg-black/50 rounded-full mt-1 overflow-hidden"><div class="h-full bg-rbtOrange" style="width:' + Math.min(100, t) + '%"></div></div>' : '')
        + '<p class="text-[11px] text-gray-400 mt-1">Registered ' + (num(r.registered_voters) || '-') + ' &middot; Voted ' + (num(r.votes_cast) || '-') + ' &middot; Polling stations ' + (num(r.polling_stations) || '-') + '</p>' + src(r)
        + (w.length ? '<details class="mt-2"><summary class="text-[11px] text-rbtGold cursor-pointer">Ward details (' + w.length + ')</summary><ul class="mt-1 text-[11px] text-gray-300 space-y-0.5">' + w.map((x) => '<li>' + esc(x.ward) + ': ' + (num(x.votes_cast) || '-') + ' of ' + (num(x.registered_voters) || '-') + ' voted' + (turnout(x) != null ? ' (' + turnout(x).toFixed(1) + '%)' : '') + '</li>').join('') + '</ul></details>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function leaders(rows) {
    if (!rows.length) return head('Meet our leaders') + empty('No leader profiles have been published for this county yet.');
    const link = (u, l) => (u ? '<a class="text-[11px] text-rbtGold underline mr-3" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + l + '</a>' : '');
    return head('Meet our leaders', 'Leaders and their work with young people, sport, education and communities. Listing is informational and is not an endorsement by the league, its teams or its players.') + '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + rows.map((r) => '<article class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl overflow-hidden flex flex-col sm:flex-row">' + (r.public_photo_path ? '<img src="' + esc(media(r.public_photo_path)) + '" alt="' + esc(r.full_name) + '" loading="lazy" class="w-full sm:w-36 h-44 sm:h-auto object-cover object-top">' : '') + '<div class="p-4 min-w-0"><h5 class="font-heading font-bold text-white text-lg">' + esc(r.full_name) + '</h5><p class="text-xs text-rbtGold font-bold uppercase">' + esc(r.position) + (r.constituency ? ' &middot; ' + esc(r.constituency) : '') + '</p>'
      + (r.bio ? '<p class="text-sm text-gray-300 mt-2">' + esc(r.bio) + '</p>' : '') + (r.youth_contributions ? '<p class="text-xs text-gray-400 mt-2"><b class="text-gray-200">Youth and sport:</b> ' + esc(r.youth_contributions) + '</p>' : '') + (r.initiatives ? '<p class="text-xs text-gray-400 mt-1"><b class="text-gray-200">Initiatives:</b> ' + esc(r.initiatives) + '</p>' : '')
      + '<p class="mt-2">' + link(r.website_url, 'Official website') + link(r.social_url, 'Verified social media') + '</p><p class="text-[10px] text-gray-500">Source: ' + esc(r.source) + '</p></div></article>').join('') + '</div>';
  }
  function impact(rows) {
    if (!rows.length) return head('Community impact') + empty('No community projects have been published for this county yet.');
    return head('Community impact', 'Programmes and projects supporting young people and communities.') + '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' + rows.map((r) => '<article class="kyc-in bg-rbtCard border border-rbtBorder rounded-xl overflow-hidden">' + (r.photo_path ? '<img src="' + esc(media(r.photo_path)) + '" alt="" loading="lazy" class="w-full h-36 object-cover">' : '') + '<div class="p-4"><span class="text-[10px] uppercase font-bold text-rbtGold">' + esc(r.category) + (r.project_date ? ' &middot; ' + esc(r.project_date) : '') + '</span><h5 class="font-heading font-bold text-white mt-1">' + esc(r.title) + '</h5>' + (r.description ? '<p class="text-xs text-gray-300 mt-1">' + esc(r.description) + '</p>' : '')
      + '<p class="mt-2 text-[11px]">' + (r.link_url ? '<a class="text-rbtGold underline mr-3" target="_blank" rel="noopener noreferrer" href="' + esc(r.link_url) + '">Learn more</a>' : '') + (r.document_path ? '<a class="text-rbtGold underline" target="_blank" rel="noopener" href="' + esc(media(r.document_path)) + '">Document (PDF)</a>' : '') + '</p><p class="text-[10px] text-gray-500 mt-1">Source: ' + esc(r.source) + '</p></div></article>').join('') + '</div>';
  }

  async function show(code) {
    const body = $('kyc-body'), my = ++seq; if (!code) { body.innerHTML = ''; return; }
    body.innerHTML = '<div class="rbl-skel" style="height:200px"></div>';
    try {
      const f = 'county_code=eq.' + code;
      const [p, e, l, i] = await Promise.all([R.rest('county_profiles?' + f + '&select=*'), R.rest('election_stats?' + f + '&select=*&order=election_year.desc'), R.rest('county_leaders?' + f + '&select=id,county_code,constituency,full_name,position,public_photo_path,bio,youth_contributions,initiatives,website_url,social_url,source,source_year&order=full_name'), R.rest('county_impact?' + f + '&select=*&order=project_date.desc.nullslast')]);
      if (my !== seq) return;
      const c = counties.find((x) => x.code === +code);
      body.innerHTML = '<h3 class="font-heading font-black text-2xl uppercase text-rbtOrange">' + esc(c ? c.name : '') + ' County</h3>' + people(p[0]) + history(e) + constituencies(e) + leaders(l) + impact(i);
    } catch (err) { if (my === seq) body.innerHTML = empty('Could not load this county right now. Please try again.'); }
  }
  async function init() {
    const sel = $('kyc-select'); if (!sel) return;
    try { counties = await R.rest('counties?select=code,name&order=name'); } catch (e) { sel.innerHTML = '<option value="">Could not load counties</option>'; return; }
    sel.innerHTML = '<option value="">Select a county...</option>' + counties.map((c) => '<option value="' + c.code + '">' + esc(c.name) + '</option>').join('');
    sel.onchange = () => { show(sel.value); try { history.replaceState(null, '', sel.value ? '#county-' + sel.value : '#county'); } catch (x) { } };
    const m = /^#county-(\d+)/.exec(location.hash); if (m) { sel.value = m[1]; show(m[1]); if (window.switchPublicTab) switchPublicTab('county'); }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
