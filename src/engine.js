'use strict';
/* =====================================================================
   MISTER BOSS — o filtro final.
   Não tem modelo próprio de jogos: lê o trabalho de todos os Misters que
   vivem neste telemóvel (Tó, Vi, Gi, Lu, Ko e Zé), compara o que cada um
   promete com o que acontece, corta as zonas onde falham e monta o
   «Boletim do Boss» com o melhor do dia de todos os desportos.
   Não mexe em nenhum Mister: só lê o que eles guardam.
   ===================================================================== */
const APP_VER = '1.6.12';

/* ---------- utilitários ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = x => Math.round(x * 100) / 100;
const r3 = x => Math.round(x * 1000) / 1000;
const LS = {
  get(k, d) { try { const v = localStorage.getItem('boss_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v, quiet) { try { localStorage.setItem('boss_' + k, JSON.stringify(v)); return true; } catch (e) { if (!quiet) toast('⚠️ A memória do telemóvel está cheia'); return false; } }
};
const RAW = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const pct = v => Math.round(v * 100) + '%';
const sPts = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)) + ' pts';
const odd2 = v => v ? Number(v).toFixed(2).replace('.', ',') : '—';
const num = x => { const v = parseFloat(String(x == null ? '' : x).replace(',', '.').replace(/[^\d.+-]/g, '')); return isFinite(v) ? v : null; };
function toast(msg, ms) { const t = $('#toast'); if (!t) return; t.innerHTML = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms || 2800); }
const hhmm = iso => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
const dayLbl = iso => new Date(iso).toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const ymd = d => { const x = new Date(d); return x.getFullYear() + String(x.getMonth() + 1).padStart(2, '0') + String(x.getDate()).padStart(2, '0'); };
const DAY_CUT = 6;   // jogos entre as 00:00 e as 05:59 (NBA, NHL, NFL, UFC à noite) contam para o dia anterior
const dayOf = iso => ymd(new Date(iso).getTime() - DAY_CUT * 3600e3);
const dayKey = off => ymd(Date.now() - DAY_CUT * 3600e3 + (off || 0) * 864e5);
const dayName = off => off === 0 ? 'Hoje' : off === 1 ? 'Amanhã' : off === -1 ? 'Ontem' : '';
const dayDate = k => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12).toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const ago = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `há ${m} min` : m < 48 * 60 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dias`; };

/* ---------- os Misters (todos no mesmo site: juliomcm-tech.github.io/…) ---------- */
const MISTERS = [
  { k: 'ze', n: 'Mister Zé', s: 'Futebol', c: '#1f7a3f', ini: 'Zé', path: '../mister-ze/', run: false },
  { k: 'to', n: 'Mister Tó', s: 'Basquetebol · NBA', c: '#d9480f', ini: 'Tó', path: '../mister-to/', run: true },
  { k: 'vi', n: 'Mister Vi', s: 'Ténis · ATP/WTA', c: '#f08c00', ini: 'Vi', path: '../mister-vi/', run: true },
  { k: 'gi', n: 'Mister Gi', s: 'Hóquei · NHL', c: '#1c7ed6', ini: 'Gi', path: '../mister-gi/', run: true },
  { k: 'lu', n: 'Mister Lu', s: 'Futebol americano · NFL', c: '#343a40', ini: 'Lu', path: '../mister-lu/', run: true },
  { k: 'ko', n: 'Mister Ko', s: 'MMA · UFC', c: '#c92a2a', ini: 'Ko', path: '../mister-ko/', run: true }
];
const MI = Object.fromEntries(MISTERS.map(m => [m.k, m]));
let CFG = Object.assign({ target: 0.75, maxLegs: 5, perMister: 2, minLeg: 0.85, off: {} }, LS.get('cfg', {}));

/* ---------- Mister Zé: só lê o diário e o registo do boletim seguro (nada é alterado) ---------- */
const ZE_SAFE = ['1X', 'X2', '12', 'O1.5', 'U3.5', '1', '2'];
const ZE_COND = { '1': (i, j) => i > j, 'X': (i, j) => i === j, '2': (i, j) => i < j, '1X': (i, j) => i >= j, 'X2': (i, j) => i <= j, '12': (i, j) => i !== j, 'O1.5': (i, j) => i + j > 1.5, 'U3.5': (i, j) => i + j < 3.5, 'O2.5': (i, j) => i + j > 2.5 };
const zeLabel = (k, h, a) => ({ '1': h + ' ganha', '2': a + ' ganha', 'X': 'Empate', '1X': h + ' ou empate', 'X2': a + ' ou empate', '12': 'Não há empate', 'O1.5': 'Mais de 1,5 golos', 'U3.5': 'Menos de 3,5 golos' }[k] || k);
const zeFam = k => /^[12X]$/.test(k) ? 'Resultado (1X2)' : k.length === 2 ? 'Dupla hipótese' : 'Golos';
const zeRes = r => { const m = String(r || '').match(/(\d+)\s*[-–:]\s*(\d+)/); return m ? [+m[1], +m[2]] : null; };
function zeFeed() {
  const D = RAW('ze_diary_v1'), S = RAW('ze_safe_slip_v1');
  if (!D && !S) return null;
  const legs = {}; let tmax = 0;
  Object.values((D && D.items) || {}).forEach(it => {
    if (!it.mk || !it.kick || it.backfill) return;
    const res = zeRes(it.res); tmax = Math.max(tmax, it.t || 0);
    ZE_SAFE.forEach(k => {
      const p = it.mk[k]; if (!(p >= 0.80 && p <= 0.985)) return;
      const id = 'ze|' + it.key + '|' + k;
      legs[id] = { id, g: it.key, gl: it.home + ' – ' + it.away, d: it.kick, mk: k, mkn: zeFam(k), lb: zeLabel(k, it.home, it.away), p: r3(p), odd: null, est: true, seg: { lg: it.league || '—' }, st: res ? (ZE_COND[k](res[0], res[1]) ? 'won' : 'lost') : 'open', t: it.t || 0 };
      // v1.6.12: o Zé marca quem vem de jogo europeu (≤3 dias) — só nota, a confirmar até maio (estudo de 13/12)
      const eu = it.eu || null, lado = /^1/.test(k) ? 'h' : /^2|^X2$/.test(k) ? 'a' : null;
      if (eu && lado && eu[lado] != null) legs[id].eu = { eq: lado === 'h' ? it.home : it.away, dias: eu[lado] };
    });
  });
  Object.values((S && S.legs) || {}).forEach(l => {   // o boletim seguro do próprio Zé (também conta para a história dele)
    const id = 'zes|' + l.ev + '|' + l.k; if (legs[id]) return;
    legs[id] = { id, g: 'ev' + l.ev, gl: (l.h || '') + ' – ' + (l.a || ''), d: new Date(l.d || 0).toISOString(), mk: l.k, mkn: zeFam(l.k), lb: zeLabel(l.k, l.h, l.a), p: l.p, odd: null, est: true, seg: { lg: l.lg || '—' }, st: l.w == null ? 'open' : l.w ? 'won' : 'lost', t: l.d || 0, safeZe: 1 };
    tmax = Math.max(tmax, l.d || 0);
  });
  return { app: 'ze', name: 'Mister Zé', sport: 'Futebol', t: tmax, legs };
}
/* ---------- ler as fichas + o arquivo do Boss ---------- */
function feeds() {
  const out = {};
  MISTERS.forEach(M => { const F = M.k === 'ze' ? zeFeed() : RAW(M.k + '_boss'); if (F && F.legs) out[M.k] = F; });
  return archive(out);
}
/* o Boss guarda no seu arquivo cada seleção já decidida (até 3000): assim as estatísticas não se perdem quando
   um Mister limpa a ficha dele, e ficam a crescer com o tempo */
function archive(F) {
  const H = LS.get('hist', {}); let ch = false;
  Object.entries(F).forEach(([mi, f]) => Object.values(f.legs).forEach(l => {
    if (l.st === 'open') return; const k = mi + '|' + l.id;
    if (!H[k]) { H[k] = { mi, id: l.id, p: l.p, st: l.st, mkn: l.mkn, sb: subOf(mi, l) || undefined, seg: l.seg, d: l.d, val: l.val != null ? l.val : undefined, z: l.safeZe ? 1 : undefined }; ch = true; }
  }));
  const ks = Object.keys(H); if (ks.length > 3000) { ks.sort((a, b) => H[a].d < H[b].d ? -1 : 1).slice(0, ks.length - 3000).forEach(k => delete H[k]); ch = true; }
  if (ch) LS.set('hist', H);
  Object.values(H).forEach(h => {
    if (!MI[h.mi]) return;
    const f = F[h.mi] || (F[h.mi] = { app: h.mi, name: MI[h.mi].n, t: 0, legs: {}, arch: true });
    if (!f.legs[h.id]) f.legs[h.id] = { id: h.id, p: h.p, st: h.st, mkn: h.mkn, sb: h.sb, seg: h.seg, d: h.d, val: h.val, safeZe: h.z, lb: '', gl: '', arch: 1 };
  });
  return F;
}
function lsUse() { const by = {}; let tot = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (k.length + ((window.__lzRawGet ? window.__lzRawGet(k) : localStorage.getItem(k)) || '').length) * 2; tot += n; const p = (k.match(/^([a-z]+)_/) || [, 'outros'])[1]; by[p] = (by[p] || 0) + n; } } catch (e) {} return { tot, by }; }
const archCount = () => Object.keys(LS.get('hist', {})).length;
const segKey = s => !s ? '—' : [s.lg, s.cat].filter(Boolean).join(' · ');
const graded = l => l.st === 'won' || l.st === 'lost';
/* sub-mercado: dentro do mesmo tipo há apostas muito diferentes (no Zé, «casa ou empate» acerta 85% e «fora ou empate» 67%;
   no hóquei, +1,5 e +2,5 não são a mesma coisa). O Boss passa a medi-las em separado. */
const ZE_SUB = { '1X': 'casa ou empate', 'X2': 'fora ou empate', '12': 'sem empate', '1': 'vitória da casa', '2': 'vitória de fora', X: 'empate' };
function subOf(mi, l) {
  if (l.sb) return l.sb;
  if (mi === 'ze') return ZE_SUB[l.mk] || l.mk || '';
  if (l.line != null && l.line !== '') { const L = +l.line; if (l.sel === 'o' || l.sel === 'u') return (l.sel === 'o' ? 'mais de ' : 'menos de ') + Math.abs(L); return (L > 0 ? '+' : '−') + Math.abs(L); }
  return '';
}

/* =====================================================================
   O FILTRO SOBRE O FILTRO
   Para cada Mister, cada tipo de aposta e cada liga/torneio/categoria:
   quantas seleções prometeu (soma das probabilidades) e quantas acertou.
   Fiabilidade = (acertos + 25) ÷ (prometido + 25): começa em 1 (confia no
   Mister) e só se afasta quando há resultados que cheguem.
   Usa o nível mais fino com 15+ seleções decididas; corta as zonas fracas
   (25+ decididas e a falhar 6+ pontos abaixo do que prometem).
   ===================================================================== */
const PRIOR = 25, MIN_LEVEL = 15, WEAK_N = 25, WEAK_GAP = 0.06;
/* ---------- 🧠 APRENDER ----------
   1) memória fresca: cada resultado pesa metade a cada HALF dias (o que aconteceu ontem conta mais do que há 3 meses)
   2) auto-afinação: o Boss confere as suas próprias seleções de 85%+ e corrige-se (×cal)
   3) corte que se corrige: se as zonas cortadas afinal acertam, o corte fica mais brando; se falham, mais duro */
const HALF = 60, CAL_K = 30, CUT_K = 30;
const ageW = d => { const a = (Date.now() - new Date(d).getTime()) / 864e5; return a <= 0 ? 1 : Math.pow(0.5, a / HALF); };
let PASS = LS.get('pass', {});
let LEARN = { cal: 1, calN: 0, calHit: null, calP: null, gap: WEAK_GAP, cutN: 0, cutHit: null, cutP: null };
function learn(F) {
  // 2) as seleções que passaram no filtro (antes da auto-afinação) contra o que aconteceu
  let W = 0, P = 0, n = 0, rw = 0, rp = 0;
  Object.values(PASS).forEach(x => { const st = legSt(F, x.mi, x.id); if (st !== 'won' && st !== 'lost') return; const a = ageW(x.d); n++; W += a * (st === 'won'); P += a * x.pb0; rw += st === 'won'; rp += x.pb0; });
  const cal = clamp((W + CAL_K) / (P + CAL_K), 0.90, 1.02);
  // 3) cortes por «zona fraca»: acertaram menos do que o Mister prometia? então o corte ajuda
  let cw = 0, cp = 0, cn = 0, cr = 0, crp = 0;
  Object.values(CUTS).forEach(c => { if (!/^zona fraca/.test(c.why || '')) return; const st = legSt(F, c.mi, c.id); if (st !== 'won' && st !== 'lost') return; const a = ageW(c.d); cn++; cw += a * (st === 'won'); cp += a * c.p; cr += st === 'won'; crp += c.p; });
  const diff = (cw - cp) / (cn ? cn : 1) * (cn / (cn + CUT_K));        // <0: as cortadas falham mais do que o prometido → o corte ajuda
  const gap = clamp(WEAK_GAP + 0.5 * diff, 0.04, 0.10);
  LEARN = { cal, calN: n, calHit: n ? rw / n : null, calP: n ? rp / n : null, gap, cutN: cn, cutHit: cn ? cr / cn : null, cutP: cn ? crp / cn : null };
  return LEARN;
}
function groupStats(F) {
  const G = {};
  const add = (key, l) => { const g = G[key] = G[key] || { n: 0, e: 0, w: 0, P: 0 }; const a = ageW(l.d); g.n++; g.e += a; g.P += a * l.p; if (l.st === 'won') g.w += a; };
  Object.entries(F).forEach(([mk, f]) => Object.values(f.legs).forEach(l => {
    if (!graded(l)) return;
    add(mk, l); add(mk + '|' + l.mkn, l); add(mk + '|' + l.mkn + '|' + segKey(l.seg), l);
    const sb = subOf(mk, l); if (sb) add(mk + '#' + l.mkn + '#' + sb, l);
  }));
  return G;
}
function judge(G, mk, l) {
  const sb = subOf(mk, l), subK = sb ? mk + '#' + l.mkn + '#' + sb : null;
  // do mais fino para o mais largo: tipo+liga → sub-mercado (ex. «fora ou empate») → tipo → Mister
  const keys = [mk + '|' + l.mkn + '|' + segKey(l.seg)].concat(subK ? [subK] : [], [mk + '|' + l.mkn, mk]);
  let used = null;
  for (const k of keys) { const g = G[k]; if (g && g.n >= MIN_LEVEL && g.e >= MIN_LEVEL / 2) { used = { k, g }; break; } }
  const g = used ? used.g : { n: 0, e: 0, w: 0, P: 0 };
  const r = clamp((g.w + PRIOR) / (g.P + PRIOR), 0.8, 1.03);   // para cima, no máximo +3%: confiança a mais é o erro mais caro
  const fine = G[keys[0]], sub = subK ? G[subK] : null;
  const isWeak = x => !!(x && x.n >= WEAK_N && x.e >= WEAK_N / 2 && x.w / x.e < x.P / x.e - LEARN.gap);
  const weak = isWeak(fine) || isWeak(sub);
  const pb0 = Math.min(0.985, l.p * r);
  return { r, n: g.n, lvl: used ? used.k : '', weak, pb0, cal: LEARN.cal, pb: Math.min(0.985, pb0 * LEARN.cal) };
}
/* candidatos de um dia: seleções por decidir desse dia (que ainda não começaram) */
const STALE_H = 18;
const staleF = f => !!(f && f.t && Date.now() - f.t > STALE_H * 3600e3);
function dayCands(F, G, key) {
  const now = Date.now(), out = [];
  Object.entries(F).forEach(([mk, f]) => {
    if (CFG.off[mk]) return;
    Object.values(f.legs).forEach(l => {
      if (l.st !== 'open' || l.safeZe || /\bTBD\b/i.test((l.gl || '') + ' ' + (l.lb || ''))) return;   // jogo com jogadores ainda por definir
      const t0 = new Date(l.d).getTime(); if (!(t0 > now + 10 * 60e3) || dayOf(l.d) !== key) return;
      const J = judge(G, mk, l), old = f.t && now - f.t > STALE_H * 3600e3;
      const PJ = pmJudge(l, mk, J.pb); J.pb = PJ.pb; J.pm = PJ.pm;
      out.push(Object.assign({}, l, J, { mi: mk, M: MI[mk], why: old ? `dados do ${MI[mk].n} com mais de ${STALE_H} h: toca em ↻ para atualizar` : J.weak ? 'zona fraca: este Mister falha aqui mais do que promete' : J.pm && J.pm.cut ? `mercado discorda: ${J.pm.src === 'k' ? 'o Kalshi' : 'o Polymarket'} dá ${pct(J.pm.p)} e o ${MI[mk].n} ${pct(l.p)}${J.pm.hb ? ' (a casa dá mais: ver observação)' : ''}` : J.pb < CFG.minLeg ? `abaixo de ${pct(CFG.minLeg)} depois do filtro` : null }));
    });
  });
  return out.sort((a, b) => b.pb - a.pb);
}
/* o boletim: 1 seleção por jogo, no máximo 2 por Mister, junta enquanto a promessa (com 1 ponto de folga por seleção) fica ≥ alvo */
function buildSlip(C) {
  const byGame = {}, per = {}, legs = []; let P = 1;
  C.filter(c => !c.why).forEach(c => {
    c.out = null;
    const gk = c.mi + '|' + c.g; if (byGame[gk]) { c.out = 'já há outra seleção deste jogo no boletim'; return; }
    if ((per[c.mi] || 0) >= CFG.perMister) { c.out = `já há ${CFG.perMister} do ${MI[c.mi].n} (para não depender só de um)`; return; }
    if (legs.length >= CFG.maxLegs) { c.out = `o boletim já tem ${CFG.maxLegs} seleções`; return; }
    const q = c.pb - 0.01; if (legs.length && P * q < CFG.target) { c.out = `juntá-la baixava a promessa para ${pct(P * q)} (mínimo ${pct(CFG.target)})`; return; }
    byGame[gk] = 1; per[c.mi] = (per[c.mi] || 0) + 1; legs.push(c); P *= q;
  });
  return { legs, p: legs.length ? P : 0 };
}
/* registo dos boletins do Boss (fica congelado quando começa o 1.º jogo) e das seleções que cortou */
let SLIPS = LS.get('slips', {}), CUTS = LS.get('cuts', {});
const LOCK_MIN = 15;
const slipLocked = d => { const s = SLIPS[d]; return !!(s && (s.played || s.legs.some(l => new Date(l.d).getTime() <= Date.now() + LOCK_MIN * 60e3))); };
function playSlip(d, on) { const s = SLIPS[d]; if (!s) return; if (on) s.played = Date.now(); else delete s.played; LS.set('slips', SLIPS); }
function snapshot(C, S, d) {
  const now = Date.now();
  if (!slipLocked(d) && S.legs.length) SLIPS[d] = { t: now, p: r3(S.p), legs: S.legs.map(c => ({ mi: c.mi, id: c.id, lb: c.lb, gl: c.gl, d: c.d, p: c.p, pb: r3(c.pb), odd: c.odd, est: c.est })) };
  const inSlip = new Set(((SLIPS[d] && SLIPS[d].legs) || []).map(l => l.mi + '|' + l.id));
  const info = c => ({ mi: c.mi, id: c.id, g: c.g, lb: c.lb, gl: c.gl, mkn: c.mkn, mk: c.mk, sel: c.sel != null ? c.sel : null, line: c.line != null ? c.line : null, lg: segKey(c.seg), d: c.d, p: c.p, odd: c.odd || null });
  const m0 = (c, old) => old && old.m0 != null ? old.m0 : c.pm && c.pm.q ? c.pm.p : null;   // 1.º preço de mercado fiável visto
  // a decisão que conta é a ÚLTIMA antes do jogo: se uma seleção passou e depois o mercado a cortou (ou o contrário), muda de lista
  C.filter(c => !c.why).forEach(c => { const k = c.mi + '|' + c.id; if (new Date(c.d).getTime() <= now) return;
    const old = PASS[k]; PASS[k] = Object.assign(info(c), { pb0: r3(c.pb0), p0: c.p, pb: r3(c.pb), pm: c.pm || (old && old.pm) || null, m0: m0(c, old || CUTS[k]), slip: inSlip.has(k) ? 1 : 0, t: old ? old.t : now, u: now }); delete CUTS[k]; });
  C.filter(c => c.why).forEach(c => { const k = c.mi + '|' + c.id; if (new Date(c.d).getTime() <= now || (slipLocked(d) && inSlip.has(k))) return;
    if (/^abaixo de/.test(c.why) && c.pb < 0.80) { delete CUTS[k]; delete PASS[k]; return; }   // muito abaixo do mínimo: não interessa para análise
    const old = CUTS[k]; CUTS[k] = Object.assign(info(c), { pb: r3(c.pb), why: c.why, pm: c.pm || null, m0: m0(c, old || PASS[k]), t: old ? old.t : now, u: now }); delete PASS[k]; });
  const trim = (O, max) => { const ks = Object.keys(O); if (ks.length > max) ks.sort((a, b) => O[a].t - O[b].t).slice(0, ks.length - max).forEach(k => delete O[k]); };
  trim(PASS, 2500); trim(CUTS, 2500);
  const ss = Object.keys(SLIPS).sort(); if (ss.length > 200) ss.slice(0, ss.length - 200).forEach(k => delete SLIPS[k]);
  // memória cheia: em vez de perder tudo, tira os 20% mais antigos e tenta outra vez
  [['pass', PASS], ['cuts', CUTS], ['slips', SLIPS]].forEach(([k, O]) => { for (let i = 0; i < 4 && !LS.set(k, O, true); i++) { if (k === 'slips') { const s = Object.keys(O).sort(); s.slice(0, Math.ceil(s.length / 5)).forEach(x => delete O[x]); } else trim(O, Math.floor(Object.keys(O).length * 0.8)); } });
}
const legSt = (F, mk, id) => { const f = F[mk]; const l = f && f.legs[id]; return l ? l.st : 'open'; };
function slipResult(F, S) {
  let lost = false, pend = false, w = 0;
  S.legs.forEach(l => { const st = legSt(F, l.mi, l.id); l.st = st; if (st === 'lost') lost = true; else if (st === 'open') pend = true; else w++; });
  return { st: lost ? 'lost' : pend ? 'open' : 'won', w, n: S.legs.length };
}

/* ---------- tudo calculado de uma vez ---------- */
let STATE = null;
/* =====================================================================
   🏛️ FILTRO FINAL · POLYMARKET
   O preço no Polymarket é a probabilidade que o dinheiro apostado dá a cada resultado. O Mister Mi lê-o de 25 em
   25 minutos e publica-o (polymarket.json). Estudo às cegas com 264 palpites do Zé (21/11–03/12):
     · Zé de acordo ou abaixo do mercado → acertou 84–89%
     · Zé 3+ pontos acima do mercado     → acertou ~59% (prometia 78%)
     · jogos com menos de 50 mil $ apostados → 67% (prometia 76%)
   Regras: 3+ pontos acima do mercado = fora do boletim; pouco volume = −3 pontos na confiança; a promessa nunca
   passa o mercado + 3 pontos. Sem dados do Polymarket, nada muda.
   ===================================================================== */
const PM_URL = 'https://raw.githubusercontent.com/juliomcm-tech/mister-mi/data/polymarket.json';
const PM_GAP = 0.03, PM_LOWVOL = 50000, PM_MAXAGE_H = 3;
let PM = LS.get('pm', null);
const MI_SPORT = { ze: 'football', to: 'basketball', gi: 'hockey', lu: 'american_football', ko: 'mma', vi: 'tennis' };

/* ---------- Símbolos das equipas (lista semanal da ESPN gravada pelo robô do Mister Pro; igual em todos os Misters) ---------- */
const SIM_URL = 'https://raw.githubusercontent.com/juliomcm-tech/mister-pro/dados/simbolos.json';
const SIM_STOP = new Set('fc cf sc ac as cd sd ud sad club clube de da do del la le the afc ssc us rc rcd ca cp sl vfb vfl tsg sv fk bk if calcio futebol football futbol 1 04 05 sk cs hsc ss uc ce usl fsv gf bc sfk fco foot'.split(' '));
const SIM_ALIAS = { man: 'manchester', utd: 'united' };
const SIM_GEN = new Set('united city real athletic atletico sporting town county rovers wanderers albion deportivo sport racing olympique stade union inter internacional nacional dynamo dinamo lisboa'.split(' '));
const simNorm = s => { const t = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => SIM_ALIAS[w] || w);
  const k = t.filter(w => !SIM_STOP.has(w) && !/^(18|19|20)\d\d$/.test(w)); return (k.length ? k : t).join(' '); };
let SIM = null, SIM_C = {};
function simLoad(onNew) {
  try { const c = JSON.parse(localStorage.getItem('sim_v1')); if (c && c.t) { SIM = c; if (Date.now() - (c._at || 0) < 3 * 864e5) return; } } catch (e) {}
  fetch(SIM_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !j.t) return; j._at = Date.now(); SIM = j; SIM_C = {};
    try { localStorage.setItem('sim_v1', JSON.stringify(j)); } catch (e) {}
    if (onNew) onNew();
  }).catch(() => {});
}
/* endereço do símbolo (ou null). Regras: nome exato; senão todas as palavras do nome batem e o nome da lista tem no máximo mais 1;
   senão todas as palavras do nome da lista (com 2 ou mais) batem e o nosso tem no máximo mais 1. Nunca adivinha com uma palavra genérica. */
function simLogo(name, sport) {
  if (!SIM || !name) return null;
  const sp = sport || 'football', ck = sp + '|' + name; if (ck in SIM_C) return SIM_C[ck];
  const T = SIM.t[sp] || {}, n = simNorm(name); let p = T[n] || null;
  if (!p) {
    const A = n.split(' '), eq = (w, x) => w === x || (w.length >= 5 && x.length >= 5 && (x.startsWith(w) || w.startsWith(x)));
    let best = 9;
    for (const key in T) {
      const B = key.split(' ');
      const allA = A.every(w => B.some(x => eq(w, x))), allB = B.every(x => A.some(w => eq(w, x)));
      let extra = 9;
      if (allA && B.length - A.length <= 1 && !(A.length === 1 && SIM_GEN.has(A[0]))) extra = B.length - A.length;
      else if (allB && B.length >= 2 && A.length - B.length <= 1) extra = A.length - B.length + 0.5;
      if (extra < best) { best = extra; p = T[key]; }
    }
    // último recurso: uma palavra própria do nome (≥5 letras, não genérica) que seja sozinha o nome de um único clube da lista
    if (!p) { const H = [...new Set(A.filter(w => w.length >= 5 && !SIM_GEN.has(w) && T[w]).map(w => T[w]))]; if (H.length === 1) p = H[0]; }
  }
  return (SIM_C[ck] = p ? SIM.base + p + '&w=80&h=80' : null);
}

/* os dois símbolos de um jogo (só desportos de equipas; se não houver símbolo, não mostra nada) */
function miniCrests(c) {
  const sp = MI_SPORT[c.mi]; if (!sp || sp === 'tennis' || sp === 'mma') return '';
  const nm = String(c.gl || '').split(/\s+[–-]\s+/); if (nm.length !== 2) return '';
  const im = nm.map(n => simLogo(n, sp)).map(u => u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : '').join('');
  return im ? `<span class="mc">${im}</span>` : '';
}

const pmCompact = g => ({ s: g.sport, t: g.teams, d: g.start, v: g.volume, ml: g.ml, sp: (g.spreads || []).slice().sort((a, b) => (b.vol || 0) - (a.vol || 0)).slice(0, 40), tt: g.totals || [], b: g.btts, k: g.kalshi ? { ml: g.kalshi.ml, q: g.kalshi.q, v: g.kalshi.vol } : null });
async function fetchPM() {
  try {
    const r = await fetch(PM_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!j || !Array.isArray(j.games)) throw new Error('formato');
    const now = Date.now();
    const games = j.games.filter(g => { const t = Date.parse(g.start); return t > now - 6 * 3600e3 && t < now + 48 * 3600e3; }).map(pmCompact);
    PM = { at: j.updated_at, st: j.status, fetched: now, games, ks: j.kalshi ? j.kalshi.status : null };
    try { LS.set('pm', PM); } catch (e) { PM.games = games.slice(0, 400); try { LS.set('pm', PM); } catch (e2) {} }
    return true;
  } catch (e) { if (PM) PM.err = String(e.message || e); return false; }
}
/* 📈 o mercado deu-nos razão? último preço antes do jogo (fecho.json do robô do Mi) contra o preço que o Boss viu
   quando decidiu. Se o preço da seleção subiu até ao início, o dinheiro foi para o nosso lado: é o sinal mais rápido
   de que as escolhas são boas (não depende da sorte de cada jogo). */
const CLOSE_URL = 'https://raw.githubusercontent.com/juliomcm-tech/mister-mi/data/fecho.json';
const mktOf = m => !m ? null : m.q ? m.p : m.k && m.k.q ? m.k.p : m.p;   // preço que conta: Polymarket fiável, senão Kalshi
async function fetchClose() {
  const need = [PASS, CUTS].some(O => Object.values(O).some(x => x.cl == null && x.sel !== undefined && Date.parse(x.d) < Date.now() && Date.parse(x.d) > Date.now() - 3 * 864e5));
  if (!need) return false;
  try {
    const r = await fetch(CLOSE_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (!j || !Array.isArray(j.games)) throw new Error('formato');
    const SRC = { at: j.updated_at, games: j.games.map(pmCompact) }; let n = 0;
    [PASS, CUTS].forEach(O => Object.values(O).forEach(x => {
      if (x.cl != null || x.sel === undefined || !(Date.parse(x.d) < Date.now())) return;
      const m = pmProb(x, x.mi, SRC); if (!m) return;
      x.cl = r3(mktOf(m)); n++;
    }));
    if (n) { LS.set('pass', PASS, true); LS.set('cuts', CUTS, true); }
    return n > 0;
  } catch (e) { return false; }
}
/* para cada seleção já começada: preço quando o Boss a viu pela 1.ª vez → preço final */
function clvStats(F) {
  const g = () => ({ n: 0, up: 0, dn: 0, mv: 0, w: 0, d: 0 });
  const S = { slip: g(), out: g(), cut: g(), mi: {} };
  const add = (G, x) => { const mv = x.cl - x.m0; G.n++; G.mv += mv; if (mv >= 0.01) G.up++; else if (mv <= -0.01) G.dn++; const st = legSt(F, x.mi, x.id); if (st === 'won' || st === 'lost') { G.d++; if (st === 'won') G.w++; } };
  Object.values(PASS).forEach(x => { if (x.cl == null || x.m0 == null) return; add(x.slip ? S.slip : S.out, x); add(S.mi[x.mi] = S.mi[x.mi] || g(), x); });
  Object.values(CUTS).forEach(c => { if (c.cl == null || c.m0 == null || !(c.pm && c.pm.cut)) return; add(S.cut, c); });
  return S;
}
/* odds da casa (Bet365, senão DraftKings) para os jogos do Zé — o robô do Zé publica-as (só leitura) */
const ZE_ODDS_URL = 'https://raw.githubusercontent.com/juliomcm-tech/mister-ze/dados/odds.json';
let HOUSE = LS.get('house', null);
async function fetchHouse() {
  try {
    const r = await fetch(ZE_ODDS_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), ev = {};
    Object.entries((j && j.ev) || {}).forEach(([id, e]) => {
      const pick = b => { const s = e.s && e.s[b]; return s && s.length ? s[s.length - 1][1] : null; };   // último preço dessa casa
      const o = pick('Bet365') || pick('DraftKings'); if (o) ev[id] = o;
    });
    HOUSE = { at: j.at, ev }; try { LS.set('house', HOUSE); } catch (e) {}
    return true;
  } catch (e) { return false; }
}
/* probabilidade da casa, sem a margem, para uma seleção do Zé (null se não houver odds desse mercado) */
function houseProb(l) {
  const id = String(l.g || '').replace(/^ev/, ''), o = HOUSE && HOUSE.ev[id]; if (!o) return null;
  const k = String(l.mk);
  if (/^(1|X|2|1X|X2|12)$/.test(k)) {
    if (!(o['1'] > 1 && o.X > 1 && o['2'] > 1)) return null;
    const s = 1 / o['1'] + 1 / o.X + 1 / o['2'], P = { '1': 1 / o['1'] / s, X: 1 / o.X / s, '2': 1 / o['2'] / s };
    return r3(k.split('').reduce((a, c) => a + P[c], 0));
  }
  const m = k.match(/^([OU])(\d+(?:\.\d+)?)$/); if (!m) return null;
  const ov = o['O' + m[2]], un = o['U' + m[2]]; if (!(ov > 1 && un > 1)) return null;
  const po = (1 / ov) / (1 / ov + 1 / un); return r3(m[1] === 'O' ? po : 1 - po);
}
const pmFresh = () => !!(PM && PM.at && Date.now() - Date.parse(PM.at) < PM_MAXAGE_H * 3600e3);
const NAME_AB = { man: 'manchester', utd: 'united', spurs: 'tottenham', nottm: 'nottingham', wolves: 'wolverhampton', sheff: 'sheffield', qpr: 'queens park rangers', psg: 'paris saint germain', gladbach: 'monchengladbach', bayern: 'bayern munchen', inter: 'internazionale', boro: 'middlesbrough', brom: 'bromwich', wednesday: 'wednesday', palace: 'crystal palace', atleti: 'atletico madrid', leverkusen: 'bayer leverkusen' };
const NAME_STOP = new Set('fc afc cf sc ac ssc as ss us fk sk bk club de cd ud sd rc rcd sv vfl vfb tsg fsv hsc ca cs aj ogc the and calcio 1'.split(' '));
function nameToks(s) {
  const t = String(s || '').replace(/[łŁ]/g, 'l').replace(/[øØ]/g, 'o').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(x => NAME_AB[x] || x).join(' ').split(' ');
  const k = t.filter(x => x && !NAME_STOP.has(x));
  return k.length ? k : t.filter(Boolean);                            // «Club América»: sem palavras próprias, fica tudo
}
function nameSim(a, b) {
  const A = nameToks(a), B = nameToks(b); if (!A.length || !B.length) return 0;
  const sa = A.join(' '), sb = B.join(' ');
  if (sa === sb) return 1;
  if ((' ' + sb + ' ').includes(' ' + sa + ' ') || (' ' + sa + ' ').includes(' ' + sb + ' ')) return 0.95;
  const la = A[A.length - 1], lb = B[B.length - 1];
  if (la === lb && la.length >= 4) return 0.9;                      // «Celtics» / «Boston Celtics»; «C. Alcaraz» / «Carlos Alcaraz»
  if (A.length && B.length && A[0].length >= 4 && A[0] === B[0]) return 0.8;
  const bg = s => { const o = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); o.set(k, (o.get(k) || 0) + 1); } return o; };
  const x = bg(sa.replace(/ /g, '')), y = bg(sb.replace(/ /g, '')); let inter = 0, tot = 0;
  x.forEach((v, k) => { inter += Math.min(v, y.get(k) || 0); tot += v; }); y.forEach(v => tot += v);
  return tot ? 2 * inter / tot : 0;
}
/* jogo do Polymarket para uma seleção: mesmo desporto, mesma hora (±20 min; ténis/MMA ±6 h) e as duas equipas */
function pmGame(l, mi, SRC) {
  const close = !!SRC, S = SRC || PM;                                 // SRC = fecho (último preço antes do jogo)
  if (!S || !S.games || (!close && !pmFresh())) return null;
  const sport = MI_SPORT[mi], names = String(l.gl || '').split(/\s+[–-]\s+/); if (!sport || names.length !== 2) return null;
  const t0 = Date.parse(l.d), tol = (sport === 'tennis' || sport === 'mma' ? 6 * 60 : 20) * 60e3;
  let best = null;
  S.games.forEach(g => {
    if (g.s !== sport || !g.t || g.t.length !== 2 || Math.abs(Date.parse(g.d) - t0) > tol) return;
    if (!close && Date.parse(g.d) <= Date.parse(PM.at)) return;        // já tinha começado na leitura: preço «ao vivo», não serve
    const d = Math.min(nameSim(names[0], g.t[0]), nameSim(names[1], g.t[1])), s = Math.min(nameSim(names[0], g.t[1]), nameSim(names[1], g.t[0]));
    const sc = Math.max(d, s); if (sc < 0.75) return;
    if (!best || sc > best.sc) best = { g, sc, flip: s > d };
  });
  return best;
}
/* probabilidade do Polymarket para a seleção (ou null se esse mercado não existir lá) */
function pmProb(l, mi, SRC) {
  const B = pmGame(l, mi, SRC); if (!B) return null;
  const g = B.g, side = i => g.t[B.flip ? 1 - i : i];                 // nome no Polymarket da equipa 0 (casa/A) ou 1 (fora/B)
  const mlP = (name, ML = g.ml) => { if (!ML) return null; const k = Object.keys(ML).find(k => k !== 'q' && k !== 'vol' && k !== 'draw' && nameSim(k, name) >= 0.75); return k ? ML[k] : null; };
  const out = (p, q, vol, kp) => p == null ? null : { p: Math.max(0.001, Math.min(0.999, p)), q: q ? 1 : 0, vol: g.v || vol || 0, title: g.t.join(' – '),
    k: kp == null || !g.k ? null : { p: Math.max(0.001, Math.min(0.999, kp)), q: g.k.q ? 1 : 0, vol: g.k.v || 0 } };
  const mlQ = g.ml ? g.ml.q : 0, K = g.k ? g.k.ml : null;            // K: o mesmo jogo no Kalshi (só vencedor/empate)
  const sum = v => v.some(x => x == null) ? null : v.reduce((a, b) => a + b, 0);
  if (mi === 'ze') {
    const k = l.mk, h = mlP(side(0)), a = mlP(side(1)), x = g.ml ? g.ml.draw : null;
    const P = { '1': h, '2': a, 'X': x }, KP = K ? { '1': mlP(side(0), K), '2': mlP(side(1), K), 'X': K.draw } : {};
    if (/^[12X]$/.test(k)) return out(P[k], mlQ, 0, KP[k]);
    if (/^(1X|X2|12)$/.test(k)) { const c = k.split(''), v = sum(c.map(x => P[x])); return v == null ? null : out(v, mlQ, 0, K ? sum(c.map(x => KP[x])) : null); }
    const t = String(k).match(/^([OU])(\d+(?:\.\d+)?)$/);
    if (t) { const m = (g.tt || []).find(x => Math.abs(x.line - +t[2]) < 1e-6); return m ? out(t[1] === 'O' ? m.over : 1 - m.over, m.q) : null; }
    if (k === 'BTTS' && g.b) return out(g.b.yes, g.b.q);
    return null;
  }
  const sel = String(l.sel || ''), idx = mi === 'ko' ? (sel === 'A' ? 0 : sel === 'B' ? 1 : -1) : mi === 'vi' ? (sel === 'a' ? 0 : sel === 'b' ? 1 : -1) : (sel === 'h' ? 0 : sel === 'a' ? 1 : -1);
  const twoWay = { ze: 0, to: 1, gi: 1, lu: 1, ko: 1, vi: 1 }[mi];
  if (l.mk === 'ml' && idx >= 0 && twoWay && !(g.ml && g.ml.draw != null)) return out(mlP(side(idx)), mlQ, 0, K ? mlP(side(idx), K) : null);
  const spreadMk = { to: 'sp', lu: 'sp', gi: 'pl', vi: 'hg' }[mi];
  if (l.mk === spreadMk && idx >= 0 && l.line != null) {
    const team = side(idx), other = side(1 - idx), L = +l.line;
    const m = L < 0 ? (g.sp || []).find(s => Math.abs(s.line - L) < 1e-6 && nameSim(s.team, team) >= 0.75) : (g.sp || []).find(s => Math.abs(s.line + L) < 1e-6 && nameSim(s.team, other) >= 0.75);
    return m ? out(L < 0 ? m.p : 1 - m.p, m.q) : null;
  }
  const totMk = { to: 'tot', lu: 'tot', gi: 'tto', ko: 'tr', vi: 'tg' }[mi];
  if (l.mk === totMk && (sel === 'o' || sel === 'u') && l.line != null) {
    const m = (g.tt || []).find(x => Math.abs(x.line - +l.line) < 1e-6);
    return m ? out(sel === 'o' ? m.over : 1 - m.over, m.q) : null;
  }
  return null;                                                         // mercados de 60 min (hóquei), método (MMA)… não existem lá
}
function pmJudge(l, mi, pb) {
  const m = pmProb(l, mi); if (!m) return { pm: null, pb };
  // preço de mercado: o Polymarket quando é fiável; senão o Kalshi (reserva). Estudo de 03/12 (4800 jogos): os dois andam
  // colados (97,5% a menos de 2 pts), por isso a «dupla confirmação» não acrescenta nada — o Kalshi só tapa buracos.
  const useK = !m.q && m.k && m.k.q, mp = useK ? m.k.p : m.p, q = m.q || useK ? 1 : 0;
  const gap = l.p - mp, low = false;   // o filtro de «pouco volume» saiu: o volume total inclui o jogo ao vivo e enganava (estudo de 03/12)
  const nb = q ? Math.min(pb, mp + PM_GAP) : pb;                      // preço pouco fiável não puxa a confiança para baixo
  const split = m.k && m.q && m.k.q ? r3(Math.abs(m.p - m.k.p)) : null;
  // observação (só futebol): a casa de apostas dá MAIS do que o Polymarket a esta seleção. No estudo, nos cortes assim o Zé
  // acertou 13 em 14 — pode ser corte injusto por ruído do Polymarket. Ainda corta; fica marcado para confirmar com mais casos.
  const house = mi === 'ze' ? houseProb(l) : null;                    // Bet365 sem margem
  const hb = house != null && house >= mp + 0.02;
  return { pm: { p: r3(mp), pp: r3(m.p), kp: m.k ? r3(m.k.p) : null, src: useK ? 'k' : 'p', split, q, vol: Math.round(m.vol), gap: r3(gap), low, hb, house: house != null ? r3(house) : null, cut: !!q && gap >= PM_GAP }, pb: Math.max(0, nb) };
}
function pmStats() {
  const F = STATE ? STATE.F : feeds(), cut = [], ok = [];
  const hb = [];
  Object.values(CUTS).forEach(c => { if (!c.pm || !c.pm.cut) return; const st = legSt(F, c.mi, c.id); if (st === 'won' || st === 'lost') { const r = { w: st === 'won', p: c.p, m: c.pm.p }; cut.push(r); if (c.pm.hb) hb.push(r); } });
  Object.values(PASS).forEach(x => { if (!x.pm) return; const st = legSt(F, x.mi, x.id); if (st === 'won' || st === 'lost') ok.push({ w: st === 'won', p: x.p0 || x.pb0, m: x.pm.p }); });
  const agg = a => a.length ? { n: a.length, hit: a.filter(x => x.w).length / a.length, prom: a.reduce((s, x) => s + x.p, 0) / a.length, mkt: a.reduce((s, x) => s + x.m, 0) / a.length } : { n: 0 };
  return { cut: agg(cut), ok: agg(ok), hb: agg(hb) };
}
function compute() {
  const F = feeds(); learn(F); const G = groupStats(F), D = {};
  [0, 1].forEach(off => { const k = dayKey(off), C = dayCands(F, G, k), S = buildSlip(C); snapshot(C, S, k); D[off] = { k, C, S }; });
  STATE = { F, G, D, t: Date.now() };
  return STATE;
}

/* =====================================================================
   ATUALIZAR TUDO: abre cada Mister escondido, aqui dentro, e manda-o
   atualizar (como se carregasses no ↻ dele). Assim nem precisas de os ter
   instalados: o código deles vem do site e os dados ficam neste telemóvel.
   O Mister Zé não é tocado: o Boss só lê o que ele guardou.
   ===================================================================== */
let BUSY = false;
function runMister(M, onStep) {
  return new Promise(resolve => {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;width:390px;height:700px;left:-2000px;top:0;opacity:0;pointer-events:none;border:0';
    fr.setAttribute('aria-hidden', 'true');
    let done = false, t0 = Date.now();
    const finish = (ok, msg) => { if (done) return; done = true; clearInterval(iv); setTimeout(() => fr.remove(), 300); resolve({ ok, msg }); };
    const iv = setInterval(async () => {
      if (Date.now() - t0 > 150000) return finish(false, 'demorou demais');
      let w; try { w = fr.contentWindow; if (!w || !w.document || w.document.readyState !== 'complete') return; } catch (e) { return finish(false, 'sem acesso'); }
      if (fr._started) return;
      let ready = false;
      try { ready = typeof w.refresh === 'function' && w.eval("typeof SEED === 'undefined' || !!SEED"); } catch (e) {}
      if (!ready) return;
      fr._started = true; onStep && onStep('a atualizar');
      try { await w.refresh(); try { w.bossFeed && w.bossFeed(); } catch (e) {} finish(true, 'ok'); } catch (e) { finish(false, e && e.message || 'falhou'); }
    }, 400);
    fr.onerror = () => finish(false, 'não abriu');
    fr.src = M.path + 'index.html?boss=1';
    document.body.appendChild(fr);
  });
}
async function refreshAll() {
  if (BUSY) return; BUSY = true; document.body.classList.add('busy');
  try { betLoad(true); } catch (e) {}   // endereços Betano (robô do Pro)
  const btn = $('#btnRefresh'); if (btn) btn.classList.add('spin');
  const res = {};
  try {
    for (const M of MISTERS.filter(m => m.run && !CFG.off[m.k])) {
      setUpd(`⏳ ${M.n}: a abrir…`);
      const r = await runMister(M, s => setUpd(`⏳ ${M.n}: ${s}…`));
      res[M.k] = r; LS.set('run_' + M.k, { t: Date.now(), ok: r.ok, msg: r.msg });
    }
    setUpd('⏳ Polymarket: a ler o mercado…');
    const [pmOk] = await Promise.all([fetchPM(), fetchHouse(), fetchClose()]); res.pm = { ok: pmOk };
    LS.set('last', Date.now());
    compute();
    const ok = Object.entries(res).filter(([k, r]) => k !== 'pm' && r.ok).length, n = Object.keys(res).filter(k => k !== 'pm').length;
    toast(`Atualizado: ${ok} de ${n} Misters${ok < n ? ' (vê em «Misters» quais falharam)' : ''} · hoje ${STATE.D[0].C.length} seleções, amanhã ${STATE.D[1].C.length}`, 4500);
  } catch (e) { toast('❌ ' + esc(e.message || e)); }
  finally { BUSY = false; document.body.classList.remove('busy'); if (btn) btn.classList.remove('spin'); render(); }
}

/* ---------- estatísticas (para os ecrãs e para o feedback) ---------- */
function misterStats(F, mk) {
  const f = F[mk]; if (!f) return null;
  const L = Object.values(f.legs).filter(graded);
  const n = L.length, w = L.filter(l => l.st === 'won').length, P = L.reduce((s, l) => s + l.p, 0);
  const by = (fn) => { const o = {}; L.forEach(l => { const k = fn(l); const g = o[k] = o[k] || { n: 0, w: 0, P: 0 }; g.n++; g.P += l.p; if (l.st === 'won') g.w++; }); return o; };
  const bucket = l => l.p < 0.85 ? '80-85%' : l.p < 0.9 ? '85-90%' : l.p < 0.95 ? '90-95%' : '95%+';
  return { n, w, P, hit: n ? w / n : null, prom: n ? P / n : null, gap: n ? w / n - P / n : null, open: Object.values(f.legs).filter(l => l.st === 'open').length,
    mk: by(l => l.mkn), seg: by(l => segKey(l.seg)), mseg: by(l => l.mkn + ' · ' + segKey(l.seg)), bk: by(bucket), val: L.filter(l => l.val != null) };
}
function feedback(F) {
  const out = [];
  Object.keys(F).forEach(mk => {
    const S = misterStats(F, mk); if (!S || !S.n) return;
    Object.entries(S.mseg).forEach(([k, g]) => {
      if (g.n < 15) return;
      const gap = g.w / g.n - g.P / g.n;
      if (Math.abs(gap) < 0.04) return;
      out.push({ mk, k, n: g.n, hit: g.w / g.n, prom: g.P / g.n, gap, strong: g.n >= WEAK_N && gap < -WEAK_GAP });
    });
  });
  return out.sort((a, b) => a.gap - b.gap);
}
/* as seleções que passaram o filtro (≥ mínimo do boletim), por faixa de confiança do Boss: dentro e fora do boletim;
   e as que ficaram logo abaixo do mínimo — para saber até onde vale a pena seguir fora do boletim */
const BANDS = [[0.94, 1, '94%+'], [0.91, 0.94, '91–94%'], [0.88, 0.91, '88–91%'], [0.85, 0.88, '85–88%'], [0.80, 0.85, '80–85% (abaixo do mínimo)']];
function bandStats(F) {
  const rows = BANDS.map(([lo, hi, lab]) => ({ lab, lo, hi, in: { n: 0, w: 0, P: 0 }, out: { n: 0, w: 0, P: 0 } }));
  const put = (pb, w, slip) => { const r = rows.find(r => pb >= r.lo && pb < r.hi); if (!r) return; const g = slip ? r.in : r.out; g.n++; g.P += pb; if (w) g.w++; };
  Object.values(PASS).forEach(x => { const st = legSt(F, x.mi, x.id); if (st === 'won' || st === 'lost') put(x.pb != null ? x.pb : x.pb0, st === 'won', x.slip); });
  Object.values(CUTS).forEach(c => { if (!/^abaixo de/.test(c.why || '')) return; const st = legSt(F, c.mi, c.id); if (st === 'won' || st === 'lost') put(c.pb, st === 'won', 0); });
  const byMi = {}; Object.values(PASS).forEach(x => { const st = legSt(F, x.mi, x.id); if (st !== 'won' && st !== 'lost') return; const g = byMi[x.mi] = byMi[x.mi] || { n: 0, w: 0, P: 0 }; g.n++; g.P += x.pb != null ? x.pb : x.pb0; if (st === 'won') g.w++; });
  return { rows, byMi };
}
/* 📤 tudo o que o Boss decidiu, numa tabela só (para análise fora da app) */
function decisionRows(F) {
  const rows = [], slipDay = {}; Object.entries(SLIPS).forEach(([d, s]) => s.legs.forEach(l => { slipDay[l.mi + '|' + l.id] = d; }));
  const base = (x, dec, why) => { const st = legSt(F, x.mi, x.id), pm = x.pm || {};
    return { dia: dayOf(x.d), hora: x.d, mister: x.mi, jogo: x.gl || '', selecao: x.lb || '', mercado: x.mkn || '', liga: x.lg || '', p_mister: x.p != null ? x.p : x.p0, conf_boss: x.pb != null ? x.pb : x.pb0,
      odd: x.odd || '', decisao: dec, motivo: why || '', no_boletim: slipDay[x.mi + '|' + x.id] ? 1 : 0, mercado_p: pm.p != null ? pm.p : '', polymarket: pm.pp != null ? pm.pp : '', kalshi: pm.kp != null ? pm.kp : '',
      casa: pm.house != null ? pm.house : '', fonte: pm.src || '', mercado_fiavel: pm.q != null ? pm.q : '', mercado_corta: pm.cut ? 1 : 0, casa_a_favor: pm.hb ? 1 : 0, mercado_inicio: x.m0 != null ? x.m0 : '', mercado_fecho: x.cl != null ? x.cl : '', movimento: x.m0 != null && x.cl != null ? r3(x.cl - x.m0) : '', resultado: st === 'won' ? 'certa' : st === 'lost' ? 'errada' : 'por decidir', id: x.mi + '|' + x.id }; };
  Object.values(PASS).forEach(x => rows.push(base(x, 'passou', '')));
  Object.values(CUTS).forEach(c => rows.push(base(c, 'cortada', c.why)));
  return rows.sort((a, b) => a.hora < b.hora ? -1 : 1);
}
function analysisPack(F) {
  const mi = {}; Object.keys(F).forEach(k => { const s = misterStats(F, k); if (s) mi[k] = { n: s.n, acerto: s.hit, prometia: s.prom, por_mercado: s.mk, por_liga: s.seg, por_mercado_liga: s.mseg, por_faixa: s.bk }; });
  const slips = Object.entries(SLIPS).map(([d, s]) => { const r = slipResult(F, s); return { dia: d, promessa: s.p, jogado: !!s.played, resultado: r.st, certas: r.w, n: r.n, selecoes: s.legs.map(l => ({ mister: l.mi, jogo: l.gl, selecao: l.lb, conf: l.pb, odd: l.odd, resultado: legSt(F, l.mi, l.id) })) }; });
  return { app: 'mister-boss', tipo: 'analise', ver: APP_VER, criado: new Date().toISOString(), cfg: CFG, aprender: LEARN, boss: bossStats(F), filtro_mercado: pmStats(), faixas: bandStats(F), movimento_mercado: clvStats(F), misters: mi,
    decisoes: decisionRows(F), boletins: slips, arquivo: LS.get('hist', {}) };
}
function toCSV(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]), q = v => { const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const num = v => typeof v === 'number' ? String(v).replace('.', ',') : v;          // Excel em português: vírgula decimal e «;»
  return '\ufeff' + [cols.join(';')].concat(rows.map(r => cols.map(c => q(num(r[c]))).join(';'))).join('\n');
}
function bossStats(F) {
  const S = Object.values(SLIPS).map(s => Object.assign({ r: slipResult(F, s) }, s)).filter(s => s.r.st !== 'open');
  const legs = []; Object.values(SLIPS).forEach(s => s.legs.forEach(l => { const st = legSt(F, l.mi, l.id); if (st === 'won' || st === 'lost') legs.push({ pb: l.pb, w: st === 'won' }); }));
  const cuts = Object.values(CUTS).map(c => ({ c, st: legSt(F, c.mi, c.id) })).filter(x => x.st === 'won' || x.st === 'lost');
  const Pl = S.filter(s => s.played);
  return { played: Pl.length, playedW: Pl.filter(s => s.r.st === 'won').length, playedP: Pl.length ? Pl.reduce((a, s) => a + s.p, 0) / Pl.length : null,
    slips: S.length, won: S.filter(s => s.r.st === 'won').length, prom: S.length ? S.reduce((a, s) => a + s.p, 0) / S.length : null,
    legs: legs.length, legW: legs.filter(l => l.w).length, legP: legs.length ? legs.reduce((a, l) => a + l.pb, 0) / legs.length : null,
    cuts: cuts.length, cutLost: cuts.filter(x => x.st === 'lost').length, cutP: cuts.length ? cuts.reduce((a, x) => a + x.c.p, 0) / cuts.length : null };
}
