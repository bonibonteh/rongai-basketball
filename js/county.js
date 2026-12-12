// Public "Know Your County": shows only PUBLISHED records (enforced by Supabase RLS). Nothing is invented: empty sections say so.
(function () {
  'use strict';
  const R = window.RBL; if (!R) return;
  const esc = R.esc, $ = (id) => document.getElementById(id);
  const num = (v) => (v == null ? null : Number(v).toLocaleString('en-KE'));
  const media = (p) => (p ? CFG_URL() + '/storage/v1/object/public/county-media/' + String(p).split('/').map(encodeURIComponent).join('/') : '');
  const CFG_URL = () => (window.RBT_CONFIG && window.RBT_CONFIG.SUPABASE_URL) || '';
  const PROFILE_COLS = 'county_code,description,photo_path,population,population_year,constituencies,wards,polling_stations,registered_voters,other_info,source,source_year,coverage';
  const STATS_COLS = 'id,county_code,constituency,ward,election_year,election_type,registered_voters,votes_cast,valid_votes,rejected_votes,polling_stations,document_path,notes,source,source_url,coverage';
  const IMPACT_COLS = 'id,county_code,category,title,description,project_date,photo_path,document_path,link_url,source,source_year,coverage';
  const DEFAULT_COUNTY = 13;   // Tharaka-Nithi opens first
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
  const ORDER = ['Governor', 'Senator', 'Woman Representative', 'Member of Parliament', 'Member of County Assembly', 'Other'];
  const sortL = (a, b) => ORDER.indexOf(a.office_level) - ORDER.indexOf(b.office_level) || (a.constituency || '').localeCompare(b.constituency || '') || a.full_name.localeCompare(b.full_name);   // by office, then alphabetical: never ranked
  function partyLine(r) {
    const pa = r.party;
    if (r.party_status === 'independent') return '<span class="text-[11px] font-bold text-gray-200">Independent</span>';
    if (r.party_status === 'confirmed' && pa) return '<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-black/40 border border-rbtBorder rounded-full pl-1 pr-2 py-0.5">' + (pa.logo_path ? '<img src="' + esc(media(pa.logo_path)) + '" alt="" class="w-5 h-5 object-contain rounded-full bg-white/10">' : '') + esc(pa.abbreviation) + '</span><span class="text-[10px] text-gray-500 ml-1">' + esc(pa.name) + (r.party_verified_at ? ' &middot; confirmed ' + esc(r.party_verified_at) : '') + '</span>';
    if (r.party_status === 'reported' && pa) return '<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-black/40 border border-rbtBorder rounded-full pl-1 pr-2 py-0.5">' + (pa.logo_path ? '<img src="' + esc(media(pa.logo_path)) + '" alt="" class="w-5 h-5 object-contain rounded-full bg-white/10">' : '') + esc(pa.abbreviation) + '</span><span class="text-[10px] text-amber-300 ml-1">' + esc(pa.name) + ' &middot; reported, official confirmation pending</span>';
    return '<span class="text-[11px] text-amber-300">Party affiliation awaiting official confirmation</span>';
  }
  function leaderCard(r, asp) {
    const link = (u, l) => (u ? '<a class="text-[11px] text-rbtGold underline mr-3" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + l + '</a>' : '');
    return '<article class="kyc-in bg-rbtCard border ' + (asp ? 'border-amber-500/30' : 'border-rbtBorder') + ' rounded-xl overflow-hidden flex flex-col sm:flex-row">' + (r.public_photo_path ? '<img src="' + esc(media(r.public_photo_path)) + '" alt="' + esc(r.full_name) + '" loading="lazy" class="w-full sm:w-36 h-44 sm:h-auto object-cover object-top">' : '')
      + '<div class="p-4 min-w-0"><span class="text-[10px] font-bold uppercase ' + (asp ? 'text-amber-300' : r.term_status === 'former' ? 'text-gray-400' : 'text-emerald-300') + '">' + (asp ? 'Aspirant for ' + (r.election_year || '') + ' &middot; not an office holder' : r.term_status === 'former' ? 'Former office holder' : 'Current office holder') + '</span>'
      + '<h5 class="font-heading font-bold text-white text-lg">' + esc(r.full_name) + '</h5><p class="text-xs text-rbtGold font-bold uppercase">' + esc(r.position) + (r.constituency ? ' &middot; ' + esc(r.constituency) : '') + (r.ward ? ' &middot; ' + esc(r.ward) + ' ward' : '') + '</p>'
      + '<p class="mt-1">' + partyLine(r) + '</p>' + (r.previous_parties ? '<p class="text-[11px] text-gray-500 mt-1">Previously (historical): ' + esc(r.previous_parties) + '</p>' : '')
      + (r.bio ? '<p class="text-sm text-gray-300 mt-2">' + esc(r.bio) + '</p>' : '') + (r.responsibilities ? '<p class="text-xs text-gray-400 mt-2"><b class="text-gray-200">Public responsibilities:</b> ' + esc(r.responsibilities) + '</p>' : '')
      + (r.public_statements ? '<p class="text-xs text-gray-400 mt-1"><b class="text-gray-200">Public statements and initiatives:</b> ' + esc(r.public_statements) + '</p>' : '') + (r.youth_contributions ? '<p class="text-xs text-gray-400 mt-1"><b class="text-gray-200">Youth and sport:</b> ' + esc(r.youth_contributions) + '</p>' : '') + (r.initiatives ? '<p class="text-xs text-gray-400 mt-1"><b class="text-gray-200">Initiatives:</b> ' + esc(r.initiatives) + '</p>' : '')
      + '<p class="mt-2">' + link(r.website_url, 'Official website') + link(r.social_url, 'Public profile') + link(r.source_url, 'Source') + link(r.party_source_url, 'Party source') + '</p><p class="text-[10px] text-gray-500">Source: ' + esc(r.source) + (r.verified_on ? ' &middot; Verified ' + esc(r.verified_on) : '') + (r.updated_at ? ' &middot; Updated ' + esc(String(r.updated_at).slice(0, 10)) : '') + '</p></div></article>';
  }
  function leaders(rows) {
    if (!rows.length) return head('Meet our leaders') + empty('No leader profiles have been published for this county yet.');
    const holders = rows.filter((r) => r.leader_type === 'office_holder' && r.term_status === 'current').sort(sortL), former = rows.filter((r) => r.leader_type === 'office_holder' && r.term_status === 'former').sort(sortL), asp = rows.filter((r) => r.leader_type === 'aspirant').sort(sortL);
    const county = holders.filter((r) => ['Governor', 'Senator', 'Woman Representative'].includes(r.office_level)), local = holders.filter((r) => ['Member of Parliament', 'Member of County Assembly'].includes(r.office_level)), other = holders.filter((r) => r.office_level === 'Other');
    const grid = (a, as) => '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + a.map((r) => leaderCard(r, as)).join('') + '</div>';
    return head('Meet our leaders', 'An information directory of public office holders and their publicly documented work. Listing is not an endorsement by the league, its teams or its players. Office holders may change after the 2027 election.')
      + (county.length ? '<h5 class="text-xs font-bold uppercase text-gray-300 mb-2">Current county leadership</h5>' + grid(county) : '')
      + (local.length ? '<h5 class="text-xs font-bold uppercase text-gray-300 mt-6 mb-2">Constituency and ward representatives</h5>' + grid(local) : '')
      + (other.length ? '<h5 class="text-xs font-bold uppercase text-gray-300 mt-6 mb-2">Other public office holders</h5>' + grid(other) : '')
      + (former.length ? '<h5 class="text-xs font-bold uppercase text-gray-300 mt-6 mb-2">Former office holders</h5>' + grid(former) : '')
      + (asp.length ? '<div class="mt-8 border border-amber-500/30 bg-amber-500/5 rounded-2xl p-4"><h5 class="font-heading font-black text-lg uppercase text-white">2027 aspirants and candidates</h5><p class="text-xs text-gray-300 mb-3">These people have stated an intention to seek office, shown with a traceable source. They do not hold the office, candidacy is not confirmed until cleared by the IEBC, and the order is alphabetical, never a ranking. The league does not endorse any aspirant, candidate or party.</p>' + grid(asp, true) + '</div>' : '');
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
      const get = (path) => R.rest(path).catch(() => null);
      const [p, e, l, i] = await Promise.all([get('county_profiles?' + f + '&select=' + PROFILE_COLS), get('election_stats?' + f + '&select=' + STATS_COLS + '&order=election_year.desc'), R.rest('county_leaders?' + f + '&select=id,county_code,constituency,ward,full_name,position,office_level,leader_type,term_status,election_year,public_photo_path,party_status,party_verified_at,previous_parties,bio,responsibilities,public_statements,youth_contributions,initiatives,website_url,social_url,source,source_url,party_source_url,source_year,verified_on,updated_at,party:political_parties!county_leaders_public_party_id_fkey(name,abbreviation,logo_path)&order=full_name').catch(() => null), get('county_impact?' + f + '&select=' + IMPACT_COLS + '&order=project_date.desc.nullslast')]);
      if (my !== seq) return;
      if (!p && !e && !l && !i) throw new Error('offline');
      const c = counties.find((x) => x.code === +code);
      body.innerHTML = '<h3 class="font-heading font-black text-2xl uppercase text-rbtOrange">' + esc(c ? c.name : '') + ' County</h3>' + (l ? leaders(l) : head('Meet our leaders') + empty('Leaders could not be loaded. Please refresh.')) + people((p || [])[0]) + history(e || []) + constituencies(e || []) + impact(i || []);
    } catch (err) { if (my === seq) body.innerHTML = empty('Could not load this county right now. Please try again.'); }
  }
  async function init() {
    const sel = $('kyc-select'); if (!sel) return;
    try { counties = await R.rest('counties?select=code,name&order=name'); } catch (e) { sel.innerHTML = '<option value="">Could not load counties</option>'; return; }
    sel.innerHTML = '<option value="">Select a county...</option>' + counties.map((c) => '<option value="' + c.code + '">' + esc(c.name) + '</option>').join('');
    sel.onchange = () => { show(sel.value); try { history.replaceState(null, '', sel.value ? '#county-' + sel.value : '#county'); } catch (x) { } };
    const m = /^#county-(\d+)/.exec(location.hash);
    if (m) { sel.value = m[1]; show(m[1]); if (window.switchPublicTab) switchPublicTab('county'); }
    else { sel.value = String(DEFAULT_COUNTY); show(DEFAULT_COUNTY); }   // leaders are on screen as soon as the tab opens
  }
  document.addEventListener('DOMContentLoaded', init);
})();
