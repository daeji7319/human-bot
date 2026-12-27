/* ════════════════════════════════════════════════════════════
   《인간봇》 app.js
   질문하기(질문 모드) · 인간봇 근무(답변 모드) · 랭킹 & 설정
   Supabase REST(PostgREST) + publishable key · 순수 바닐라 ES module
   ════════════════════════════════════════════════════════════ */

const CFG = {
  url: 'https://etgliarqjycklufspmve.supabase.co',
  key: 'sb_publishable_0XJMvXWklNfKZVHJwyCbqg_N0tiSvXB',
};

const LIMITS = {
  question: 300,
  answer: 600,
  waitTtlMs: 180000,        // 대기 질문 유효 시간 3분
  answerWindowMs: 60000,    // 답변 카운트다운 60초
  cooldownMs: 8000,         // 질문 간 쿨다운 8초
  onlineTtlMs: 32000,       // 출근 하트비트 유효 시간
  heartbeatMs: 8000,
};

const STORE = {
  identity: 'humanbot.v1.identity',
  hidden: 'humanbot.v1.hidden',
  theme: 'humanbot.v1.theme',
  lastAsk: 'humanbot.v1.lastAsk',
};

const ME_COLS = 'id,nickname,status,last_seen,score,answers,speed_sum,rating_sum,rating_count,created_at';

const TIERS = [
  { name: '수습 봇', cls: 't0', min: 0, next: 100 },
  { name: '정식 봇', cls: 't1', min: 100, next: 300 },
  { name: '수석 봇', cls: 't2', min: 300, next: 700 },
  { name: '전설의 인간봇', cls: 't3', min: 700, next: null },
];

const REACTIONS = [
  { key: 'ai', label: '진짜 AI 같았어요!', defaultStars: 5 },
  { key: 'human', label: '사람 티 남', defaultStars: 2 },
  { key: 'sense', label: '센스 최고', defaultStars: 4 },
];
const REACTION_LABEL = { ai: '진짜 AI 같았어요!', human: '사람 티 남', sense: '센스 최고' };
const REPORT_REASONS = ['부적절한 답변', '욕설·비하', '개인정보 노출', '성적·불쾌한 내용', '기타'];
const SUGGESTIONS = [
  '오늘 저녁 메뉴 추천해 줘',
  '수학 문제 하나만 내 줘',
  '내일 기분을 상상해서 시 한 편 써 줘',
];
const HINT_CHIPS = [
  { label: '물론입니다!', insert: '물론입니다! ' },
  { label: '정리해 드리면', insert: '정리해 드리면,\n' },
  { label: '1. ~ 2. ~', insert: '1. \n2. ' },
  { label: '추가로 궁금하시면', insert: '\n추가로 궁금하신 점이 있으면 편하게 물어보세요.' },
  { label: '결론부터 말씀드리면', insert: '결론부터 말씀드리면, ' },
  { label: '도움이 되셨길 바랍니다', insert: '\n도움이 되셨길 바랍니다.' },
  { label: '예시를 들어 보면', insert: '\n예를 들어 보면, ' },
];

const ICONS = {
  bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v2.4"/><circle cx="12" cy="2.6" r="1" fill="currentColor" stroke="none"/><rect x="4.5" y="5.6" width="15" height="12" rx="4.2"/><path d="M9.3 11v1.4"/><path d="M14.7 11v1.4"/><path d="M9.6 14.6c1.4.9 3.4.9 4.8 0"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M9.6 9.4a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9"/><path d="M12 16.6h.01"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95L12 2.6z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
};

/* ───────────── DOM helpers ───────────── */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function setText(sel, value) {
  const node = typeof sel === 'string' ? $(sel) : sel;
  if (!node) return;
  const text = String(value);
  if (node.textContent !== text) node.textContent = text;
}

function appendChildren(node, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) { appendChildren(node, c); continue; }
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'on') { for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn); }
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  appendChildren(node, children);
  return node;
}

function icon(name) {
  const span = document.createElement('span');
  span.className = 'ic';
  span.setAttribute('aria-hidden', 'true');
  span.style.display = 'inline-flex';
  span.style.alignItems = 'center';
  span.style.justifyContent = 'center';
  span.innerHTML = ICONS[name] || '';
  return span;
}

/* ───────────── storage & utils ───────────── */

function storeGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function storeSet(key, value) { try { localStorage.setItem(key, value); } catch { /* ignore */ } }
function storeRemove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randChars(n) {
  let out = '';
  try {
    const buf = new Uint32Array(n);
    crypto.getRandomValues(buf);
    for (let i = 0; i < n; i++) out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  } catch {
    out = '';
    for (let i = 0; i < n; i++) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

function fmtElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function fmtHMS(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return (hh ? String(hh).padStart(2, '0') + ':' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
function fmtAgo(iso) {
  const t = Date.parse(iso);
  if (!isFinite(t)) return '';
  const d = Math.max(0, Date.now() - t);
  if (d < 5000) return '방금 전';
  if (d < 60000) return Math.floor(d / 1000) + '초 전';
  if (d < 3600000) return Math.floor(d / 60000) + '분 전';
  return Math.floor(d / 3600000) + '시간 전';
}
function fmtHM(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function fmtSpeed(sec) {
  if (sec == null || !isFinite(sec)) return '–';
  if (sec < 60) return sec + '초';
  return Math.floor(sec / 60) + '분 ' + (sec % 60) + '초';
}

function tierFor(score) {
  const s = Number(score) || 0;
  for (let i = TIERS.length - 1; i >= 0; i--) if (s >= TIERS[i].min) return TIERS[i];
  return TIERS[0];
}
function avgSpeedOf(u) {
  if (!u || !u.answers) return null;
  return Math.round((u.speed_sum || 0) / u.answers);
}
function syncPctOf(u) {
  if (!u || !u.rating_count) return null;
  return Math.round((u.rating_sum || 0) / (u.rating_count * 5) * 100);
}
function ratePoints(rating, reaction, responseMs) {
  const sp = Math.round((responseMs == null ? 600000 : responseMs) / 1000);
  const bonus = reaction === 'ai' ? 15 : reaction === 'sense' ? 10 : reaction === 'human' ? 3 : 0;
  return rating * 10 + bonus + Math.max(0, Math.min(10, Math.floor((60 - sp) / 6)));
}

/* ───────────── text filters ───────────── */

const PROFANITY_PATTERNS = [
  /시+발(?!점)/, /씨+발/, /시팔/, /씨팔/, /ㅅㅂ/, /ㅆㅂ/,
  /병신/, /ㅂㅅ/, /개새끼/, /개색/, /좆/, /좃/, /존나/, /ㅈㄴ/, /엿먹/,
  /닥쳐/, /꺼져/, /지랄/, /ㅈㄹ/, /미친놈/, /미친년/, /미친새끼/, /빡대가리/,
  /느금마/, /애미/, /애비/, /창녀/, /걸레/, /섹스/, /야동/, /포르노/,
  /자위(?!대)/, /강간/, /성폭행/, /죽여버/, /패죽/, /뒤져라/,
  /멍청이/, /찐따/, /급식충/, /틀딱/, /한남충/, /김치녀/, /맘충/, /일베/, /메갈/,
];
const PROFANITY_EN = /(?:^|[^a-z])(fuck|fucking|shit|bitch|asshole|porn|nigga)(?:[^a-z]|$)/i;

function normalizeForFilter(s) {
  return String(s).toLowerCase().replace(/[\s._\-*~!@#$%^&()[\]{}<>+='",:;/?\\|`]+/g, '');
}
function hasProfanity(text) {
  const norm = normalizeForFilter(text);
  for (const re of PROFANITY_PATTERNS) if (re.test(norm)) return true;
  return PROFANITY_EN.test(String(text));
}
function hasPII(text) {
  const s = String(text);
  const rrn = /\d{6}[-\s]?\d{7}/;
  const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const phone = /(?:\+?82[-\s.]?)?0?(?:1[016789]|2|[3-6]\d|70)[-\s.]?\d{3,4}[-\s.]?\d{4}/;
  const longDigits = /(?:^|\D)\d{8,}(?:\D|$)/;
  return rrn.test(s) || email.test(s) || phone.test(s) || longDigits.test(s);
}
function checkFilter(text) {
  if (hasPII(text)) return { ok: false, message: '전화번호·이메일·계좌번호 같은 개인정보가 들어 있어 보낼 수 없어요.' };
  if (hasProfanity(text)) return { ok: false, message: '욕설·비하 표현이 들어 있어 보낼 수 없어요.' };
  return { ok: true };
}
const CRISIS_RE = /(자살|자해|죽고\s*싶|죽고싶|살기\s*싫|살고\s*싶지\s*않|극단적|목숨|유서|투신|번개탄)/;

/* ───────────── API ───────────── */

async function api(path, opts = {}) {
  const { method = 'GET', body, prefer, timeout = 9000 } = opts;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  const headers = {
    apikey: CFG.key,
    Authorization: `Bearer ${CFG.key}`,
    Accept: 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  try {
    const res = await fetch(`${CFG.url}/rest/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = text; } }
    if (!res.ok) {
      const err = new Error((data && data.message) || `HTTP ${res.status}`);
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
function rpc(name, body) {
  return api(`/rpc/${name}`, { method: 'POST', body });
}

/* ───────────── state ───────────── */

const state = {
  identity: null,
  me: null,
  tab: 'ask',

  // 질문 모드
  questions: [],
  activeQId: null,
  typing: null,
  animatedIds: new Set(),
  evalDraft: new Map(),
  hiddenLocal: new Set(),
  cooldownUntil: 0,
  scrollToBottom: false,
  crisisTimer: 0,

  // 근무 모드
  working: false,
  workStartedAt: 0,
  activeAssignment: null,
  assignmentExpired: false,
  draftAnswer: '',
  queue: [],
  autoAccept: false,
  lastHeartbeat: 0,
  lastRatedCheck: null,

  // 현황
  onlineBots: 0,
  waitingCount: 0,
  ranking: [],
  rankingFetchedAt: 0,
  rankBusy: false,

  // 설정/오버레이
  theme: 'system',
  codeRevealed: false,
  overlayOpen: false,
  pendingRestore: null,
  reportDraft: null,
  netFails: 0,

  busy: { ask: false, work: false, accept: false, submit: false, rate: false, cancel: false, report: false, restore: false, nick: false },
  pollQBusy: false,
  pollWorkBusy: false,
  presenceBusy: false,
};

/* ───────────── toast / net ───────────── */

function toast(msg, kind = 'info') {
  const root = $('#toastRoot');
  if (!root) return;
  const el = h('div', { class: 'toast ' + kind, role: 'status' }, msg);
  root.append(el);
  setTimeout(() => { if (el.parentNode) el.remove(); }, 3600);
  while (root.children.length > 3) root.firstChild.remove();
}

function netFail() {
  state.netFails += 1;
  const b = $('#netBanner');
  if (b && state.netFails >= 2) b.classList.remove('hidden');
}
function netOk() {
  if (state.netFails) {
    state.netFails = 0;
    const b = $('#netBanner');
    if (b) b.classList.add('hidden');
  }
}
function handleApiError(e, fallback) {
  const isNet = !e || !e.status;
  if (isNet) netFail();
  const msg = isNet ? `${fallback} 잠시 후 다시 시도해 주세요.` : fallback;
  toast(msg, 'warn');
}

/* ───────────── identity ───────────── */

function loadIdentity() {
  try {
    const raw = storeGet(STORE.identity);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (obj && typeof obj.id === 'string' && typeof obj.code === 'string') return obj;
    return null;
  } catch { return null; }
}
function saveIdentity() {
  if (state.identity) storeSet(STORE.identity, JSON.stringify(state.identity));
}

async function ensureIdentity() {
  const saved = loadIdentity();
  if (saved) { state.identity = saved; return; }
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = 'HB-' + randChars(4) + '-' + randChars(4);
    const nickname = '인간_' + randChars(4);
    try {
      const rows = await api('/humanbot_users?select=' + ME_COLS, {
        method: 'POST',
        body: { nickname, recovery_code: code },
        prefer: 'return=representation',
      });
      if (!rows || !rows.length) throw new Error('empty_insert');
      state.identity = { id: rows[0].id, code, nickname: rows[0].nickname };
      state.me = rows[0];
      saveIdentity();
      return;
    } catch (e) {
      if (e && e.code === '23505') continue; // 닉네임 충돌 → 다시 시도
      throw e;
    }
  }
  throw new Error('identity_failed');
}

async function refreshMe() {
  if (!state.identity) return false;
  const rows = await api(`/humanbot_users?id=eq.${state.identity.id}&select=${ME_COLS}`);
  if (!rows || !rows.length) {
    // 서버에서 사라진 경우: 복구 코드로 다시 찾고, 없으면 새 프로필
    const r = await rpc('humanbot_login', { p_code: state.identity.code });
    if (r && r.length) { state.me = r[0]; return true; }
    await createFreshIdentity();
    return true;
  }
  const before = JSON.stringify(state.me);
  state.me = rows[0];
  if (state.identity.nickname !== rows[0].nickname) {
    state.identity.nickname = rows[0].nickname;
    saveIdentity();
  }
  return before !== JSON.stringify(state.me);
}

async function createFreshIdentity() {
  storeRemove(STORE.identity);
  state.identity = null;
  state.questions = []; state.activeQId = null; state.typing = null; state.animatedIds = new Set(); state.evalDraft = new Map();
  await ensureIdentity();
  await loadHistory();
  renderAll();
}

/* ───────────── loops ───────────── */

function startLoops() {
  setInterval(tick, 60);
  setInterval(() => { if (!document.hidden) pollActiveQuestion(); }, 1500);
  setInterval(() => { if (!document.hidden) pollWork(); }, 2200);
  setInterval(() => { if (!document.hidden) pollPresence(); }, 4000);
  setInterval(() => { if (!document.hidden && state.tab === 'rank') fetchRanking(); }, 5000);
}

let lastTypingElText = '';
function tick() {
  updateLiveUI();
  typingTick();
}

function updateLiveUI() {
  // 질문 대기 경과 시간
  if (state.activeQId) {
    const el = document.getElementById(`waitElapsed-${state.activeQId}`);
    if (el) {
      const q = state.questions.find(x => x.id === state.activeQId);
      if (q) {
        const txt = fmtElapsed(Date.now() - Date.parse(q.created_at));
        if (el.textContent !== txt) el.textContent = txt;
      }
    }
  }
  // 근무 경과
  const we = $('#workElapsed');
  if (we) {
    const txt = state.working ? `근무 ${fmtHMS(Date.now() - state.workStartedAt)}` : '';
    if (we.textContent !== txt) we.textContent = txt;
  }
  // 답변 카운트다운
  if (state.activeAssignment && state.activeAssignment.deadline_at) {
    const card = document.getElementById('activeCard');
    if (card) {
      const remaining = Math.max(0, Date.parse(state.activeAssignment.deadline_at) - Date.now());
      const sec = Math.min(60, Math.ceil(remaining / 1000));
      const num = document.getElementById('cdNum');
      if (num && num.textContent !== String(sec)) num.textContent = String(sec);
      const ring = document.getElementById('cdRing');
      if (ring) {
        const C = 2 * Math.PI * 38;
        ring.style.strokeDashoffset = String(C * (1 - Math.min(1, remaining / LIMITS.answerWindowMs)));
      }
      if (remaining <= 0 && !state.assignmentExpired) {
        state.assignmentExpired = true;
        card.classList.remove('is-warn');
        card.classList.add('is-over');
        setText('#cdTitle', '시간 초과!');
        setText('#cdSub', '60초가 지났어요. 늦게라도 보내거나 패스해 주세요.');
        setText('#submitAnswerBtn', '늦게라도 보내기');
      } else if (remaining > 0) {
        const warn = remaining <= 15000;
        if (card.classList.contains('is-warn') !== warn) card.classList.toggle('is-warn', warn);
      }
    }
  }
  // 질문 쿨다운 카운트다운
  if (state.tab === 'ask' && !state.activeQId) {
    const hint = $('#askHint');
    if (hint && hint.textContent.startsWith('다음 질문까지')) {
      const cd = state.cooldownUntil - Date.now();
      if (cd <= 0) updateComposerUI();
      else setText(hint, `다음 질문까지 ${Math.ceil(cd / 1000)}초`);
    }
  }
}

function typingTick() {
  const t = state.typing;
  if (!t) return;
  const now = Date.now();
  if (t.phase === 'think') {
    if (now >= t.thinkUntil) {
      t.phase = 'type';
      if (state.tab === 'ask') renderHistory();
    }
    return;
  }
  const len = t.text.length;
  const dur = Math.min(5200, Math.max(1100, 800 + len * 26));
  const perTick = Math.max(1, Math.ceil(len * 60 / dur));
  t.shown = Math.min(len, t.shown + perTick);
  const el = document.getElementById('typingText');
  if (el) {
    const txt = t.text.slice(0, t.shown);
    if (el.textContent !== txt) el.textContent = txt;
  }
  if (t.shown >= len) {
    state.animatedIds.add(t.qid);
    state.typing = null;
    state.scrollToBottom = true;
    if (state.tab === 'ask') renderHistory();
  }
}

function startTyping(q) {
  state.typing = { qid: q.id, text: q.answer_body || '', shown: 0, phase: 'think', thinkUntil: Date.now() + 650 };
  lastTypingElText = '';
}

/* ───────────── presence ───────────── */

async function pollPresence() {
  if (state.presenceBusy) { state.presenceAgain = true; return; }
  state.presenceBusy = true;
  try {
    const onlineCut = new Date(Date.now() - LIMITS.onlineTtlMs).toISOString();
    const waitCut = new Date(Date.now() - LIMITS.waitTtlMs).toISOString();
    const [online, waiting] = await Promise.all([
      api(`/humanbot_users?status=eq.online&last_seen=gt.${encodeURIComponent(onlineCut)}&select=id`),
      api(`/humanbot_questions?status=eq.waiting&hidden=eq.false&created_at=gt.${encodeURIComponent(waitCut)}&select=id`),
    ]);
    state.onlineBots = online.length;
    state.waitingCount = waiting.length;
    netOk();
    updatePresenceUI();
  } catch (e) {
    netFail(e);
  } finally {
    state.presenceBusy = false;
    if (state.presenceAgain) { state.presenceAgain = false; setTimeout(pollPresence, 120); }
  }
}

function updatePresenceUI() {
  setText('#askOnline', state.onlineBots);
  setText('#askWaiting', state.waitingCount);
  setText('#workOnline', state.onlineBots);
  setText('#workWaiting', state.waitingCount);
  if (!state.working) setText('#workQueueCount', state.waitingCount);
}

/* ═══════════════════════════════════════════
   질문 모드
   ═══════════════════════════════════════════ */

function upsertQuestion(q) {
  const i = state.questions.findIndex(x => x.id === q.id);
  if (i >= 0) state.questions[i] = q;
  else state.questions.push(q);
  state.questions.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

function loadHiddenLocal() {
  try {
    const raw = storeGet(STORE.hidden);
    const arr = raw ? JSON.parse(raw) : [];
    state.hiddenLocal = new Set(Array.isArray(arr) ? arr.filter(x => typeof x === 'string') : []);
  } catch { state.hiddenLocal = new Set(); }
}
function saveHiddenLocal() {
  storeSet(STORE.hidden, JSON.stringify(Array.from(state.hiddenLocal)));
}
function addHiddenLocal(id) { state.hiddenLocal.add(id); saveHiddenLocal(); }

async function loadHistory() {
  if (!state.identity) return;
  const rows = await api(`/humanbot_questions?questioner_id=eq.${state.identity.id}&order=created_at.asc&limit=40&select=*`);
  state.questions = rows || [];
  for (const q of state.questions) {
    if (q.status === 'answered' && !(state.typing && state.typing.qid === q.id)) state.animatedIds.add(q.id);
  }
  const pending = [...state.questions].reverse().find(q => (q.status === 'waiting' || q.status === 'assigned') && !q.hidden);
  state.activeQId = pending ? pending.id : null;
  if (pending) state.scrollToBottom = true;
  if (state.tab === 'ask') { renderHistory(); updateComposerUI(); }
}

async function refreshHistory() {
  if (!state.identity) return;
  const rows = await api(`/humanbot_questions?questioner_id=eq.${state.identity.id}&order=created_at.asc&limit=40&select=*`);
  state.questions = rows || [];
  for (const q of state.questions) {
    if (q.status === 'answered' && !(state.typing && state.typing.qid === q.id)) state.animatedIds.add(q.id);
  }
  if (state.activeQId) {
    const aq = state.questions.find(q => q.id === state.activeQId);
    if (!aq || (aq.status !== 'waiting' && aq.status !== 'assigned')) {
      state.activeQId = null;
      if (aq && aq.status === 'answered' && !aq.hidden && !state.animatedIds.has(aq.id)) {
        state.animatedIds.add(aq.id);
        startTyping(aq);
        state.scrollToBottom = true;
      }
    }
  }
  const pending = [...state.questions].reverse().find(q => (q.status === 'waiting' || q.status === 'assigned') && !q.hidden);
  if (pending && !state.activeQId) state.activeQId = pending.id;
  if (state.tab === 'ask') { renderHistory(); updateComposerUI(); }
}

async function pollActiveQuestion() {
  if (!state.activeQId || state.pollQBusy) return;
  state.pollQBusy = true;
  const id = state.activeQId;
  try {
    const rows = await api(`/humanbot_questions?id=eq.${id}&select=*`);
    if (!rows || !rows.length) return;
    const q = rows[0];
    const prev = state.questions.find(x => x.id === q.id);
    upsertQuestion(q);
    if (q.status === 'answered') {
      state.activeQId = null;
      if (!q.hidden && !(state.typing && state.typing.qid === q.id)) {
        startTyping(q);
        state.scrollToBottom = true;
      }
      if (state.tab === 'ask') { renderHistory(); updateComposerUI(); }
    } else if (q.status === 'cancelled' || q.hidden) {
      state.activeQId = null;
      if (state.tab === 'ask') { renderHistory(); updateComposerUI(); }
    } else if (q.status === 'waiting' && Date.now() - Date.parse(q.created_at) > LIMITS.waitTtlMs) {
      await autoCancelExpired(q);
    } else if (prev && prev.status !== q.status) {
      if (state.tab === 'ask') renderHistory();
    }
  } catch (e) {
    netFail(e);
  } finally {
    state.pollQBusy = false;
  }
}

async function autoCancelExpired(q) {
  try {
    const rows = await api(`/humanbot_questions?id=eq.${q.id}&status=eq.waiting&select=*`, {
      method: 'PATCH', body: { status: 'cancelled' }, prefer: 'return=representation',
    });
    if (rows && rows.length) upsertQuestion(rows[0]);
    else {
      const r = await api(`/humanbot_questions?id=eq.${q.id}&select=*`);
      if (r && r[0]) upsertQuestion(r[0]);
    }
    if (state.activeQId === q.id) state.activeQId = null;
    if (state.tab === 'ask') { renderHistory(); updateComposerUI(); }
  } catch (e) { netFail(e); }
}

function updateCrisisBanner(text) {
  const b = $('#crisisBanner');
  if (b) b.classList.toggle('hidden', !CRISIS_RE.test(text));
}

function autoGrow(ta, maxH) {
  if (!ta) return;
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight + 2, maxH) + 'px';
}

function updateComposerUI() {
  const input = $('#askInput');
  const sendBtn = $('#askSend');
  const hint = $('#askHint');
  const count = $('#askCount');
  if (!input) return;
  const len = input.value.length;
  count.textContent = `${len}/${LIMITS.question}`;
  count.classList.toggle('warn', len > LIMITS.question - 30);

  if (state.activeQId) {
    if (input.placeholder !== '인간봇이 답변을 작성하고 있어요…') input.placeholder = '인간봇이 답변을 작성하고 있어요…';
    setText(hint, '답변을 기다리는 중이에요. 도착하면 바로 보여 드릴게요.');
    sendBtn.disabled = true;
    return;
  }
  if (input.placeholder !== '인간봇에게 무엇이든 물어보세요 (최대 300자)') input.placeholder = '인간봇에게 무엇이든 물어보세요 (최대 300자)';
  const cd = state.cooldownUntil - Date.now();
  if (cd > 0) {
    setText(hint, `다음 질문까지 ${Math.ceil(cd / 1000)}초`);
    sendBtn.disabled = true;
    return;
  }
  setText(hint, '최대 300자 · 욕설·개인정보 자동 필터');
  sendBtn.disabled = state.busy.ask || len === 0;
}

async function sendQuestion() {
  if (state.busy.ask) return;
  const input = $('#askInput');
  const text = input.value.trim();
  if (!text) { toast('질문 내용을 입력해 주세요.'); return; }
  if (text.length > LIMITS.question) { toast('질문은 300자까지 쓸 수 있어요.', 'warn'); return; }
  if (state.activeQId) { toast('답변을 기다리는 질문이 있어요. 답장이 오면 다시 물어보세요.'); return; }
  const cd = state.cooldownUntil - Date.now();
  if (cd > 0) { toast(`잠시 후 다시 질문할 수 있어요. (${Math.ceil(cd / 1000)}초)`); return; }
  const check = checkFilter(text);
  if (!check.ok) { toast(check.message, 'warn'); return; }
  if (!state.me) { toast('아직 준비 중이에요. 잠시 후 다시 시도해 주세요.', 'warn'); return; }

  state.busy.ask = true;
  updateComposerUI();
  try {
    const rows = await api('/humanbot_questions?select=*', {
      method: 'POST',
      body: { questioner_id: state.me.id, questioner_name: state.me.nickname, body: text },
      prefer: 'return=representation',
    });
    const q = rows[0];
    upsertQuestion(q);
    state.activeQId = q.id;
    input.value = '';
    autoGrow(input, 132);
    state.cooldownUntil = Date.now() + LIMITS.cooldownMs;
    storeSet(STORE.lastAsk, String(Date.now()));
    state.scrollToBottom = true;
    state.busy.ask = false;
    netOk();
    renderHistory();
    updateComposerUI();
    pollActiveQuestion();
  } catch (e) {
    state.busy.ask = false;
    handleApiError(e, '질문을 보내지 못했어요.');
    updateComposerUI();
  }
}

async function cancelQuestion(id) {
  if (state.busy.cancel) return;
  state.busy.cancel = true;
  try {
    const rows = await api(`/humanbot_questions?id=eq.${id}&questioner_id=eq.${state.me.id}&status=in.(waiting,assigned)&select=*`, {
      method: 'PATCH', body: { status: 'cancelled' }, prefer: 'return=representation',
    });
    if (rows && rows.length) { upsertQuestion(rows[0]); toast('질문을 취소했어요.'); }
    if (state.activeQId === id) state.activeQId = null;
    renderHistory();
    updateComposerUI();
  } catch (e) {
    handleApiError(e, '질문을 취소하지 못했어요.');
  } finally {
    state.busy.cancel = false;
  }
}

function pickReaction(id, val) {
  const r = REACTIONS.find(x => x.key === val);
  if (!r) return;
  const d = Object.assign({ rating: 0, reaction: null }, state.evalDraft.get(id) || {});
  if (d.reaction === val) { d.reaction = null; } else { d.reaction = val; d.rating = r.defaultStars; }
  state.evalDraft.set(id, d);
  renderHistory();
}

function pickStar(id, n) {
  if (!(n >= 1 && n <= 5)) return;
  const d = Object.assign({ rating: 0, reaction: null }, state.evalDraft.get(id) || {});
  d.rating = n;
  state.evalDraft.set(id, d);
  renderHistory();
}

async function submitRating(id) {
  if (state.busy.rate) return;
  const d = state.evalDraft.get(id);
  if (!d || !d.rating) { toast('먼저 별점을 선택해 주세요.'); return; }
  state.busy.rate = true;
  try {
    const rows = await api(`/humanbot_questions?id=eq.${id}&questioner_id=eq.${state.me.id}&status=eq.answered&rating=is.null&select=*`, {
      method: 'PATCH',
      body: { rating: d.rating, reaction: d.reaction || null, rated_at: new Date().toISOString() },
      prefer: 'return=representation',
    });
    if (rows && rows.length) {
      upsertQuestion(rows[0]);
      toast(`평가 완료! 별점 ${d.rating}점이 인간봇에게 전달됐어요.`, 'success');
    } else {
      const fresh = await api(`/humanbot_questions?id=eq.${id}&select=*`);
      if (fresh && fresh[0]) upsertQuestion(fresh[0]);
    }
    state.evalDraft.delete(id);
    renderHistory();
  } catch (e) {
    handleApiError(e, '평가를 보내지 못했어요.');
  } finally {
    state.busy.rate = false;
  }
}

function fillSuggestion(text) {
  const input = $('#askInput');
  if (!input) return;
  input.value = text;
  autoGrow(input, 132);
  updateCrisisBanner(text);
  updateComposerUI();
  input.focus();
}

function unhideQuestion(id) {
  state.hiddenLocal.delete(id);
  saveHiddenLocal();
  renderHistory();
}

/* ── 질문/답변 렌더 ── */

function botRow(...children) {
  return h('div', { class: 'msg-row bot' },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, icon('bot')),
    h('div', { class: 'msg-col' }, ...children)
  );
}

function renderQuestionBlock(q) {
  const block = h('div', { class: 'qa-block', dataset: { qid: q.id } });

  block.append(
    h('div', { class: 'msg-row me' },
      h('div', { class: 'msg-col' },
        h('div', { class: 'bubble bubble-q' }, q.body),
        h('div', { class: 'msg-meta' }, `${fmtHM(q.created_at)} · 내 질문`)
      )
    )
  );

  if (q.hidden) {
    block.append(botRow(h('div', { class: 'bubble bubble-a bubble-note' }, icon('alert'), h('span', null, '신고가 쌓여 숨김 처리된 대화예요.'))));
    return block;
  }
  if (state.hiddenLocal.has(q.id)) {
    block.append(botRow(
      h('div', { class: 'bubble bubble-a bubble-note' },
        h('span', null, '숨긴 대화예요.'),
        h('button', { type: 'button', class: 'btn btn-ghost small', dataset: { act: 'unhide', id: q.id } }, '다시 보기')
      )
    ));
    return block;
  }

  // 대기 중
  if (q.status === 'waiting' || q.status === 'assigned') {
    block.append(botRow(
      h('div', { class: 'bubble bubble-a' },
        h('div', { class: 'wait-line' },
          h('span', { class: 'typing-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
          h('span', null, '인간봇이 답변을 작성하는 중입니다…')
        ),
        h('div', { class: 'wait-sub' },
          h('span', null, '경과'),
          h('span', { class: 'wait-elapsed', id: `waitElapsed-${q.id}` }, fmtElapsed(Date.now() - Date.parse(q.created_at))),
          h('span', null, '· 보통 1분 안에 답장이 와요')
        )
      ),
      h('div', { class: 'eval-actions', style: { marginTop: '6px', width: '100%' } },
        h('span', { class: 'hint' }, q.status === 'assigned' ? '인간봇이 질문을 확인했어요.' : '출근 중인 인간봇에게 전달하고 있어요.'),
        h('button', { type: 'button', class: 'btn btn-ghost small', dataset: { act: 'cancel-question', id: q.id } }, '대기 취소')
      )
    ));
    return block;
  }

  // 취소/만료
  if (q.status === 'cancelled') {
    block.append(botRow(
      h('div', { class: 'bubble bubble-a' },
        h('strong', null, '답변이 오지 않았어요.'),
        h('div', { class: 'wait-sub' }, '그동안 출근 중인 인간봇이 없었거나 모두 답변 중이었어요. 잠시 후 다시 질문해 보세요.')
      )
    ));
    return block;
  }

  // 답변 타이핑 연출
  if (state.typing && state.typing.qid === q.id) {
    if (state.typing.phase === 'think') {
      block.append(botRow(
        h('div', { class: 'bubble bubble-a' },
          h('div', { class: 'wait-line' },
            h('span', { class: 'typing-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
            h('span', null, '답변을 정리하는 중…')
          )
        )
      ));
    } else {
      block.append(botRow(
        h('div', { class: 'bubble bubble-a' },
          h('span', { id: 'typingText' }, state.typing.text.slice(0, state.typing.shown)),
          h('span', { class: 'caret', 'aria-hidden': 'true' })
        )
      ));
    }
    return block;
  }

  if (q.status !== 'answered') return block;

  // 완성된 답변
  const secs = q.response_ms != null ? Math.max(1, Math.round(q.response_ms / 1000)) : null;
  const meta = h('div', { class: 'msg-meta' },
    `${q.assigned_name || '인간봇'} · ${fmtHM(q.answered_at || q.created_at)}${secs ? ' · ' + secs + '초 만에 답장' : ''}`);

  const col = [h('div', { class: 'bubble bubble-a' }, q.answer_body || ''), meta];

  if (q.rating != null) {
    const stars = '★'.repeat(q.rating) + '☆'.repeat(Math.max(0, 5 - q.rating));
    col.push(h('div', { class: 'eval-done' },
      h('span', { class: 'stars-inline', 'aria-hidden': 'true' }, stars),
      h('span', null, `평가 완료 · ${q.rating}점${q.reaction ? ' · ' + REACTION_LABEL[q.reaction] : ''}`)
    ));
  } else {
    const draft = state.evalDraft.get(q.id) || { rating: 0, reaction: null };
    col.push(h('div', { class: 'eval-box' },
      h('div', { class: 'eval-title' }, '이 인간봇, AI 같았나요?'),
      h('div', { class: 'reaction-row', role: 'group', 'aria-label': '반응 선택' },
        REACTIONS.map(r => h('button', {
          type: 'button',
          class: 'chip-btn' + (draft.reaction === r.key ? ' is-on' : ''),
          dataset: { act: 'pick-reaction', id: q.id, val: r.key },
          'aria-pressed': draft.reaction === r.key ? 'true' : 'false',
        }, r.label))
      ),
      h('div', { class: 'star-row', role: 'group', 'aria-label': '별점 선택' },
        [1, 2, 3, 4, 5].map(n => h('button', {
          type: 'button',
          class: 'star-btn' + (draft.rating >= n ? ' is-on' : ''),
          dataset: { act: 'pick-star', id: q.id, val: String(n) },
          'aria-label': `별점 ${n}점`,
          'aria-pressed': draft.rating === n ? 'true' : 'false',
        }, icon('star'))),
        h('span', { class: 'star-label' }, draft.rating ? `${draft.rating}점` : '별점 선택')
      ),
      h('div', { class: 'eval-actions' },
        h('span', { class: 'hint' }, draft.rating ? '평가를 보내면 인간봇에게 점수가 쌓여요.' : '반응을 누르면 별점이 자동으로 채워져요.'),
        h('button', {
          type: 'button', class: 'btn btn-solid small',
          dataset: { act: 'submit-rating', id: q.id },
          disabled: !draft.rating,
        }, '평가 보내기')
      )
    ));
  }

  col.push(h('div', { class: 'report-row', style: { marginTop: '-4px' } },
    h('button', { type: 'button', class: 'report-link', dataset: { act: 'open-report', id: q.id } },
      icon('alert'), '신고 / 숨김')
  ));

  block.append(botRow(...col));
  return block;
}

function renderAskEmpty() {
  return h('div', { class: 'empty-state' },
    h('span', { class: 'empty-art', 'aria-hidden': 'true' }, icon('chat')),
    h('h3', null, '아직 질문이 없어요'),
    h('p', null, '첫 질문을 보내 보세요. 출근 중인 인간봇이 60초 안에 AI인 척 답해 드려요.'),
    h('div', { class: 'suggest-row' },
      SUGGESTIONS.map(s => h('button', { type: 'button', class: 'suggest-chip', dataset: { act: 'suggest', text: s } }, s))
    )
  );
}

function renderHistory() {
  const list = $('#askHistory');
  if (!list) return;
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 140;
  clearNode(list);
  if (!state.questions.length) {
    list.append(renderAskEmpty());
  } else {
    for (const q of state.questions) list.append(renderQuestionBlock(q));
  }
  if (nearBottom || state.scrollToBottom) list.scrollTop = list.scrollHeight;
  state.scrollToBottom = false;
}

function renderAsk() {
  updatePresenceUI();
  renderHistory();
  updateComposerUI();
  updateLiveUI();
}

/* ═══════════════════════════════════════════
   답변 모드 (인간봇 근무)
   ═══════════════════════════════════════════ */

function renderWork() {
  renderWorkTop();
  renderWorkRank();
  renderWorkActive();
  renderWorkQueue();
}

function setBadge(el, tier) {
  if (!el) return;
  el.className = 'badge badge-' + tier.cls;
  if (el.textContent !== tier.name) el.textContent = tier.name;
}

function renderWorkTop() {
  const me = state.me || {};
  const on = state.working;
  const dot = $('#workStatusDot');
  if (dot) dot.className = 'dot ' + (on ? 'dot-on' : 'dot-off');
  setText('#workStatusText', on ? '근무 중 · 질문을 기다리고 있어요' : '현재 오프라인');
  const btn = $('#workToggle');
  if (btn) {
    const label = on ? '퇴근하기' : '출근하기';
    if (btn.textContent !== label) btn.textContent = label;
    btn.classList.toggle('is-on', on);
    btn.disabled = !!state.busy.work;
  }
  setText('#workOnline', state.onlineBots);
  setText('#workWaiting', state.waitingCount);
  setText('#workScore', me.score ?? 0);
  setText('#workAnswers', me.answers ?? 0);
  const avg = avgSpeedOf(me);
  setText('#workAvgSpeed', avg == null ? '–' : fmtSpeed(avg));
  const pct = syncPctOf(me);
  setText('#workSync', pct == null ? '–' : pct + '%');
}

function renderWorkRank() {
  const me = state.me;
  if (!me) return;
  const tier = tierFor(me.score);
  setBadge($('#workRankBadge'), tier);
  setText('#workRankName', me.nickname || '…');
  const score = Number(me.score) || 0;
  setText('#workRankNext', tier.next == null ? '최고 직급이에요' : `다음 직급까지 ${Math.max(0, tier.next - score)}점`);
  const bar = $('#workRankBar');
  if (bar) {
    const pct = tier.next == null ? 100 : Math.max(4, Math.min(100, Math.round((score - tier.min) / (tier.next - tier.min) * 100)));
    bar.style.width = pct + '%';
  }
}

function renderWorkActive() {
  const host = $('#workActive');
  if (!host) return;
  clearNode(host);
  const a = state.activeAssignment;
  if (!a) return;

  const C = 2 * Math.PI * 38;
  const ring = h('div', { class: 'timer-ring' });
  ring.innerHTML = `<svg viewBox="0 0 86 86" aria-hidden="true"><circle class="ring-bg" cx="43" cy="43" r="38"></circle><circle class="ring-fg" id="cdRing" cx="43" cy="43" r="38" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="0"></circle></svg><span class="timer-num"><span id="cdNum">60</span><small>초</small></span>`;

  const card = h('div', { class: 'card active-card', id: 'activeCard' },
    h('div', { class: 'active-head' },
      ring,
      h('div', { class: 'timer-text' },
        h('p', { class: 'timer-title', id: 'cdTitle' }, '60초 안에 답해 주세요'),
        h('p', { class: 'timer-sub', id: 'cdSub' }, 'AI라면 이렇게 답했을 법한 말투로 적어 보세요.')
      ),
      h('button', { type: 'button', class: 'btn btn-ghost small', dataset: { act: 'pass-question' } }, '패스')
    ),
    h('div', { class: 'q-block' },
      h('div', { class: 'q-who' }, `질문자 · ${a.questioner_name || '질문자'} · ${fmtAgo(a.created_at)}`),
      h('p', { class: 'q-body' }, a.body)
    ),
    h('div', { class: 'hint-chips', 'aria-label': 'AI 말투 힌트' },
      HINT_CHIPS.map(c => h('button', { type: 'button', class: 'hint-chip', dataset: { act: 'hint-chip', insert: c.insert } }, c.label))
    ),
    h('textarea', {
      id: 'workAnswer', maxlength: String(LIMITS.answer), rows: '4',
      placeholder: 'AI라면 이렇게 답했을 법한 말투로 적어 주세요.',
      'aria-label': '답변 입력', enterkeyhint: 'enter',
    }),
    h('div', { class: 'work-foot' },
      h('span', { class: 'count', id: 'workAnswerCount' }, `${state.draftAnswer.length}/${LIMITS.answer}`),
      h('button', { type: 'button', class: 'btn btn-solid', id: 'submitAnswerBtn', dataset: { act: 'submit-answer' } }, state.assignmentExpired ? '늦게라도 보내기' : '답변 보내기')
    )
  );
  host.append(card);

  const ta = $('#workAnswer');
  if (ta) {
    ta.value = state.draftAnswer;
    autoGrow(ta, 210);
  }
  if (state.assignmentExpired) {
    card.classList.add('is-over');
    setText('#cdTitle', '시간 초과!');
    setText('#cdSub', '60초가 지났어요. 늦게라도 보내거나 패스해 주세요.');
  }
  updateLiveUI();
}

function renderWorkQueue() {
  const list = $('#workQueueList');
  if (!list) return;
  clearNode(list);
  const cnt = $('#workQueueCount');
  if (cnt) cnt.textContent = String(state.working ? state.queue.length : state.waitingCount);
  const sw = $('#autoSwitch');
  if (sw) sw.setAttribute('aria-checked', state.autoAccept ? 'true' : 'false');

  if (!state.working) {
    list.append(h('div', { class: 'queue-empty' },
      state.waitingCount > 0
        ? `지금 대기 중인 질문이 ${state.waitingCount}개 있어요. 출근하면 바로 받을 수 있어요.`
        : '출근하면 대기 중인 질문이 여기에 바로 떠요.'));
    return;
  }
  if (!state.queue.length) {
    list.append(h('div', { class: 'queue-empty' }, '지금은 대기 중인 질문이 없어요. 새 질문이 오면 2초 안에 여기에 떠요.'));
    return;
  }
  const busy = !!state.activeAssignment;
  const wrap = h('div', { class: 'queue-list' });
  for (const q of state.queue) {
    wrap.append(h('div', { class: 'queue-item' },
      h('div', { class: 'queue-main' },
        h('div', { class: 'queue-body' }, q.body),
        h('div', { class: 'queue-meta' }, `${q.questioner_name || '질문자'} · ${fmtAgo(q.created_at)}`)
      ),
      h('button', {
        type: 'button', class: 'btn btn-solid small',
        dataset: { act: 'accept-question', id: q.id },
        disabled: busy,
        title: busy ? '답변을 마치면 다음 질문을 받을 수 있어요' : null,
      }, busy ? '답변 중' : '수락')
    ));
  }
  list.append(wrap);
}

async function toggleWork() {
  if (state.busy.work || !state.me) return;
  state.busy.work = true;
  renderWorkTop();
  try {
    if (!state.working) {
      const rows = await api(`/humanbot_users?id=eq.${state.me.id}&select=${ME_COLS}`, {
        method: 'PATCH',
        body: { status: 'online', last_seen: new Date().toISOString() },
        prefer: 'return=representation',
      });
      if (rows && rows[0]) state.me = rows[0];
      state.working = true;
      state.workStartedAt = Date.now();
      state.lastHeartbeat = Date.now();
      state.lastRatedCheck = new Date().toISOString();
      state.busy.work = false;
      netOk();
      renderHeader();
      renderWork();
      pollPresence();
      pollWork();
      toast('출근 완료! 질문이 오면 바로 받을 수 있어요.', 'success');
    } else {
      if (state.activeAssignment) await passQuestion({ silent: true });
      await api(`/humanbot_users?id=eq.${state.me.id}`, {
        method: 'PATCH',
        body: { status: 'offline', last_seen: new Date().toISOString() },
        prefer: 'return=minimal',
      });
      state.working = false;
      state.queue = [];
      state.busy.work = false;
      renderHeader();
      renderWork();
      pollPresence();
      toast('퇴근했어요. 수고하셨습니다!');
    }
  } catch (e) {
    state.busy.work = false;
    renderWorkTop();
    handleApiError(e, state.working ? '퇴근하지 못했어요.' : '출근하지 못했어요.');
  }
}

async function acceptQuestion(id) {
  if (state.busy.accept || state.activeAssignment || !state.working || !state.me) return;
  state.busy.accept = true;
  try {
    const rows = await api(`/humanbot_questions?id=eq.${id}&status=eq.waiting&hidden=eq.false&select=*`, {
      method: 'PATCH',
      body: { status: 'assigned', assigned_to: state.me.id, assigned_name: state.me.nickname },
      prefer: 'return=representation',
    });
    if (!rows || !rows.length) {
      toast('방금 다른 인간봇이 가져갔어요. 다음 질문을 기다려 주세요.');
      state.queue = state.queue.filter(q => q.id !== id);
      renderWorkQueue();
      return;
    }
    state.activeAssignment = rows[0];
    state.assignmentExpired = false;
    state.draftAnswer = '';
    state.queue = state.queue.filter(q => q.id !== id);
    renderWorkActive();
    renderWorkQueue();
    const card = document.getElementById('activeCard');
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { /* ignore */ } }
  } catch (e) {
    handleApiError(e, '질문을 수락하지 못했어요.');
  } finally {
    state.busy.accept = false;
  }
}

async function passQuestion({ silent = false } = {}) {
  const a = state.activeAssignment;
  if (!a || !state.me) return;
  try {
    await api(`/humanbot_questions?id=eq.${a.id}&status=eq.assigned&assigned_to=eq.${state.me.id}`, {
      method: 'PATCH', body: { status: 'waiting' }, prefer: 'return=minimal',
    });
    state.activeAssignment = null;
    state.draftAnswer = '';
    state.assignmentExpired = false;
    renderWorkActive();
    renderWorkQueue();
    if (!silent) toast('질문을 다른 인간봇에게 넘겼어요.');
  } catch (e) {
    if (!silent) handleApiError(e, '질문을 넘기지 못했어요.');
  }
}

function insertHint(text) {
  const ta = document.getElementById('workAnswer');
  if (!ta) return;
  const start = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
  const end = ta.selectionEnd != null ? ta.selectionEnd : ta.value.length;
  const before = ta.value.slice(0, start);
  const after = ta.value.slice(end);
  let ins = String(text);
  if ((before === '' || /[ \t]$/.test(before)) && /^[ \t]/.test(ins)) ins = ins.replace(/^[ \t]+/, '');
  ta.value = before + ins + after;
  const pos = (before + ins).length;
  try { ta.focus(); ta.setSelectionRange(pos, pos); } catch { /* ignore */ }
  state.draftAnswer = ta.value;
  autoGrow(ta, 210);
  setText('#workAnswerCount', `${ta.value.length}/${LIMITS.answer}`);
}

async function submitAnswer() {
  const a = state.activeAssignment;
  if (!a || state.busy.submit || !state.me) return;
  const ta = document.getElementById('workAnswer');
  const text = (ta ? ta.value : state.draftAnswer).trim();
  if (!text) { toast('답변 내용을 입력해 주세요.', 'warn'); return; }
  if (text.length > LIMITS.answer) { toast('답변은 600자까지 쓸 수 있어요.', 'warn'); return; }
  const check = checkFilter(text);
  if (!check.ok) { toast(check.message, 'warn'); return; }

  state.busy.submit = true;
  const btn = document.getElementById('submitAnswerBtn');
  if (btn) btn.disabled = true;
  try {
    const rows = await api(`/humanbot_questions?id=eq.${a.id}&status=eq.assigned&assigned_to=eq.${state.me.id}&select=*`, {
      method: 'PATCH',
      body: { status: 'answered', answer_body: text },
      prefer: 'return=representation',
    });
    if (!rows || !rows.length) {
      toast('이미 처리된 질문이에요.');
      state.activeAssignment = null;
      state.draftAnswer = '';
      state.assignmentExpired = false;
      renderWorkActive();
      renderWorkQueue();
      return;
    }
    state.activeAssignment = null;
    state.draftAnswer = '';
    state.assignmentExpired = false;
    renderWorkActive();
    renderWorkQueue();
    toast('답변을 보냈어요! 질문자의 평가가 신뢰도로 쌓여요.', 'success');
    refreshMe().then(changed => { if (changed) { renderHeader(); renderWorkTop(); renderWorkRank(); } }).catch(() => {});
    setTimeout(() => pollWork(), 150);
  } catch (e) {
    handleApiError(e, '답변을 보내지 못했어요.');
  } finally {
    state.busy.submit = false;
    const b2 = document.getElementById('submitAnswerBtn');
    if (b2) b2.disabled = false;
  }
}

async function checkRatingEvents() {
  if (!state.me || !state.lastRatedCheck) return;
  const rows = await api(`/humanbot_questions?assigned_to=eq.${state.me.id}&rating=not.is.null&rated_at=gt.${encodeURIComponent(state.lastRatedCheck)}&order=rated_at.asc&select=id,rating,reaction,rated_at,response_ms`);
  if (rows && rows.length) {
    state.lastRatedCheck = rows[rows.length - 1].rated_at;
    for (const r of rows) {
      const pts = ratePoints(r.rating, r.reaction, r.response_ms);
      toast(`평가 도착! ★${r.rating} · 신뢰도 +${pts}점`, 'success');
    }
  }
}

async function pollWork() {
  if (!state.working || state.pollWorkBusy || !state.me) return;
  state.pollWorkBusy = true;
  try {
    const now = Date.now();
    if (now - state.lastHeartbeat > LIMITS.heartbeatMs) {
      state.lastHeartbeat = now;
      await api(`/humanbot_users?id=eq.${state.me.id}`, {
        method: 'PATCH',
        body: { status: 'online', last_seen: new Date().toISOString() },
        prefer: 'return=minimal',
      });
    }

    if (state.activeAssignment) {
      const rows = await api(`/humanbot_questions?id=eq.${state.activeAssignment.id}&select=*`);
      const q = rows && rows[0];
      if (!q || q.status !== 'assigned' || q.assigned_to !== state.me.id) {
        state.activeAssignment = null;
        state.draftAnswer = '';
        state.assignmentExpired = false;
        renderWorkActive();
        renderWorkQueue();
        toast('질문이 취소되었거나 다른 인간봇에게 넘어갔어요.');
      }
    } else {
      const cutoff = new Date(Date.now() - LIMITS.waitTtlMs).toISOString();
      const rows = await api(`/humanbot_questions?status=eq.waiting&hidden=eq.false&created_at=gt.${encodeURIComponent(cutoff)}&order=created_at.asc&limit=12&select=id,questioner_name,body,created_at`);
      state.queue = rows || [];
      renderWorkQueue();
      if (state.autoAccept && state.queue.length) await acceptQuestion(state.queue[0].id);
    }

    await checkRatingEvents();

    const changed = await refreshMe();
    if (changed) {
      renderHeader();
      renderWorkTop();
      renderWorkRank();
      if (state.tab === 'rank') { renderProfile(); syncNickInput(); }
    }
    netOk();
  } catch (e) {
    netFail(e);
  } finally {
    state.pollWorkBusy = false;
  }
}

/* ═══════════════════════════════════════════
   랭킹 & 설정
   ═══════════════════════════════════════════ */

async function fetchRanking() {
  if (state.rankBusy) return;
  state.rankBusy = true;
  try {
    const rows = await api('/humanbot_users?answers=gt.0&order=score.desc,answers.desc,created_at.asc&limit=20&select=id,nickname,score,answers,speed_sum,rating_sum,rating_count');
    state.ranking = rows || [];
    state.rankingFetchedAt = Date.now();
    netOk();
    if (state.tab === 'rank') renderRanking();
  } catch (e) {
    netFail(e);
  } finally {
    state.rankBusy = false;
  }
}

function renderRanking() {
  const host = $('#rankList');
  if (!host) return;
  clearNode(host);
  const updated = $('#rankUpdated');
  if (updated) updated.textContent = state.rankingFetchedAt ? `${fmtHM(new Date(state.rankingFetchedAt).toISOString())} 갱신` : '';
  const myId = state.me && state.me.id;

  if (!state.ranking.length) {
    host.append(h('div', { class: 'rank-empty' },
      h('span', null, '아직 랭킹에 오른 인간봇이 없어요. 첫 번째 인간봇이 되어 보세요!'),
      h('button', { type: 'button', class: 'btn btn-solid small', dataset: { act: 'tab', tab: 'work' } }, '인간봇 근무 시작하기')
    ));
    setText('#rankMyNote', '');
    return;
  }

  state.ranking.forEach((u, i) => {
    const tier = tierFor(u.score);
    const pct = syncPctOf(u);
    const avg = avgSpeedOf(u);
    host.append(h('div', { class: 'rank-row' + (i < 3 ? ' p' + (i + 1) : '') + (u.id === myId ? ' me' : '') },
      h('span', { class: 'rank-no' }, String(i + 1)),
      h('div', { class: 'rank-main' },
        h('div', { class: 'rank-name-row' },
          h('span', { class: 'rank-name' }, u.nickname),
          h('span', { class: 'badge badge-' + tier.cls }, tier.name),
          u.id === myId ? h('span', { class: 'badge badge-t1' }, '나') : null
        ),
        h('div', { class: 'rank-sub' }, `답변 ${u.answers}건${avg != null ? ' · 평균 ' + fmtSpeed(avg) : ''}`)
      ),
      h('div', { class: 'rank-right' },
        h('b', null, String(u.score)),
        h('span', null, pct == null ? '평가 대기' : `AI 싱크로율 ${pct}%`)
      )
    ));
  });

  const note = $('#rankMyNote');
  if (note) {
    clearNode(note);
    const idx = state.ranking.findIndex(u => u.id === myId);
    if (idx >= 0) {
      note.append(h('span', null, '내 순위 ', h('b', null, `${idx + 1}위`), ' · 신뢰도 ', h('b', null, String(state.me ? state.me.score : state.ranking[idx].score)), '점'));
    } else if (state.me && state.me.answers > 0) {
      note.append(h('span', null, '내 순위는 20위 밖이에요. 답변과 좋은 평가를 쌓아 올라가 보세요!'));
    } else {
      note.append(h('span', null, '아직 답변 기록이 없어요. ‘인간봇 근무’에서 출근해 첫 답변을 달면 랭킹에 올라요.'));
    }
  }
}

function renderProfile() {
  const me = state.me;
  if (!me) return;
  setText('#profileNick', me.nickname || '…');
  setBadge($('#profileRank'), tierFor(me.score));
  setText('#profileScore', me.score ?? 0);
  setText('#profileAnswers', me.answers ?? 0);
  const avg = avgSpeedOf(me);
  setText('#profileSpeed', avg == null ? '–' : fmtSpeed(avg));
  const pct = syncPctOf(me);
  setText('#profileSync', pct == null ? '–' : pct + '%');
  renderCode();
}

function syncNickInput(force = false) {
  const input = $('#nickInput');
  if (!input || !state.me) return;
  if (force || document.activeElement !== input) input.value = state.me.nickname || '';
}

function renderCode() {
  if (!state.identity) return;
  setText('#myCode', state.codeRevealed ? state.identity.code : 'HB-••••-••••');
  setText('#codeToggle', state.codeRevealed ? '숨기기' : '보기');
  const btn = $('#codeToggle');
  if (btn) btn.setAttribute('aria-pressed', state.codeRevealed ? 'true' : 'false');
}

async function saveNickname() {
  const input = $('#nickInput');
  if (!input || !state.me) return;
  const raw = input.value.trim().replace(/\s+/g, ' ');
  if (!raw) { toast('닉네임을 입력해 주세요.', 'warn'); return; }
  if (raw.length > 12) { toast('닉네임은 12자까지 쓸 수 있어요.', 'warn'); return; }
  if (hasProfanity(raw)) { toast('욕설·비하 표현이 들어간 닉네임은 쓸 수 없어요.', 'warn'); return; }
  if (hasPII(raw)) { toast('개인정보처럼 보이는 내용은 닉네임으로 쓸 수 없어요.', 'warn'); return; }
  if (raw === state.me.nickname) { toast('지금 쓰고 있는 닉네임이에요.'); return; }
  if (state.busy.nick) return;
  state.busy.nick = true;
  const btn = $('#nickSave');
  if (btn) btn.disabled = true;
  try {
    // 먼저 사용 중인 닉네임인지 확인 (대소문자 무시) — 불필요한 409 오류 대신 친절한 안내
    const pattern = raw.replace(/[\\*%_]/g, '\\$&');
    const taken = await api(`/humanbot_users?nickname=ilike.${encodeURIComponent(pattern)}&select=id`);
    if (taken && taken.some(r => r.id !== state.me.id)) {
      toast('이미 다른 인간봇이 쓰고 있는 닉네임이에요.', 'warn');
      return;
    }
    const rows = await api(`/humanbot_users?id=eq.${state.me.id}&select=${ME_COLS}`, {
      method: 'PATCH', body: { nickname: raw }, prefer: 'return=representation',
    });
    if (rows && rows[0]) state.me = rows[0];
    state.identity.nickname = state.me.nickname;
    saveIdentity();
    renderHeader();
    renderProfile();
    syncNickInput(true);
    renderWorkRank();
    toast('닉네임을 저장했어요.', 'success');
  } catch (e) {
    if (e && e.code === '23505') toast('이미 다른 인간봇이 쓰고 있는 닉네임이에요.', 'warn');
    else handleApiError(e, '닉네임을 저장하지 못했어요.');
  } finally {
    state.busy.nick = false;
    if (btn) btn.disabled = false;
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

async function copyCode() {
  if (!state.identity) return;
  const ok = await copyText(state.identity.code);
  toast(ok ? '복구 코드를 복사했어요. 다른 기기에서 붙여넣어 보세요.' : '복사에 실패했어요. 코드를 직접 확인해 주세요.', ok ? 'success' : 'warn');
}

function normalizeCode(raw) {
  const cleaned = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length === 10 && cleaned.startsWith('HB')) return 'HB-' + cleaned.slice(2, 6) + '-' + cleaned.slice(6, 10);
  return null;
}

async function restoreByCode() {
  const input = $('#restoreInput');
  if (!input || state.busy.restore) return;
  const code = normalizeCode(input.value);
  if (!code) { toast('복구 코드 형식이 올바르지 않아요. 예: HB-7K3M-9QX2', 'warn'); input.focus(); return; }
  state.busy.restore = true;
  try {
    const rows = await rpc('humanbot_login', { p_code: code });
    if (!rows || !rows.length) { toast('복구 코드를 찾을 수 없어요. 코드를 다시 확인해 주세요.', 'warn'); return; }
    const row = rows[0];
    if (state.me && row.id === state.me.id) { toast('지금 이 기기에서 쓰고 있는 프로필이에요.'); return; }
    state.pendingRestore = { row, code };
    openOverlay((sheet) => {
      sheet.append(
        h('p', { class: 'eyebrow' }, '프로필 불러오기'),
        h('h2', { class: 'sheet-title' }, `‘${row.nickname}’ 프로필을 불러올까요?`),
        h('p', { class: 'sheet-sub' }, `지금 이 브라우저의 프로필(‘${state.me ? state.me.nickname : '새 프로필'}’)은 이 기기에서 연결만 해제돼요. 서버에 저장된 원래 기록은 그대로 남아요.`),
        h('div', { class: 'sheet-actions' },
          h('button', { type: 'button', class: 'btn btn-ghost', dataset: { act: 'close-overlay' } }, '취소'),
          h('button', { type: 'button', class: 'btn btn-solid', dataset: { act: 'confirm-restore' } }, '불러오기')
        )
      );
    });
  } catch (e) {
    handleApiError(e, '복구 코드를 확인하지 못했어요.');
  } finally {
    state.busy.restore = false;
  }
}

async function confirmRestore() {
  const p = state.pendingRestore;
  if (!p) return;
  closeOverlay();
  try {
    if (state.working && state.me) {
      await api(`/humanbot_users?id=eq.${state.me.id}`, {
        method: 'PATCH', body: { status: 'offline', last_seen: new Date().toISOString() }, prefer: 'return=minimal',
      }).catch(() => {});
    }
  } catch { /* ignore */ }

  state.working = false;
  state.activeAssignment = null;
  state.queue = [];
  state.draftAnswer = '';
  state.assignmentExpired = false;
  state.questions = [];
  state.activeQId = null;
  state.typing = null;
  state.animatedIds = new Set();
  state.evalDraft = new Map();
  state.cooldownUntil = 0;
  state.lastRatedCheck = null;
  state.pendingRestore = null;
  state.codeRevealed = false;

  state.identity = { id: p.row.id, code: p.code, nickname: p.row.nickname };
  saveIdentity();
  state.me = p.row;
  const input = $('#restoreInput');
  if (input) input.value = '';

  renderHeader();
  renderProfile();
  syncNickInput(true);
  try { await loadHistory(); } catch (e) { netFail(e); }
  refreshMe().then(changed => { if (changed) { renderHeader(); renderProfile(); syncNickInput(); renderWorkTop(); renderWorkRank(); } }).catch(() => {});
  switchTab('ask');
  renderHistory();
  updateComposerUI();
  toast(`‘${p.row.nickname}’ 프로필을 불러왔어요.`, 'success');
}

/* ── 오버레이(신고/확인 시트) ── */

function openOverlay(buildFn) {
  const root = $('#overlayRoot');
  if (!root) return;
  clearNode(root);
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
  root.append(h('div', { class: 'overlay-backdrop', dataset: { act: 'close-overlay' } }));
  buildFn(sheet);
  root.append(sheet);
  root.classList.remove('hidden');
  root.setAttribute('aria-hidden', 'false');
  state.overlayOpen = true;
}

function closeOverlay() {
  const root = $('#overlayRoot');
  if (!root) return;
  clearNode(root);
  root.classList.add('hidden');
  root.setAttribute('aria-hidden', 'true');
  state.overlayOpen = false;
}

function openReportSheet(qid) {
  const q = state.questions.find(x => x.id === qid);
  if (!q) return;
  state.reportDraft = { reason: REPORT_REASONS[0] };
  openOverlay((sheet) => {
    sheet.append(
      h('p', { class: 'eyebrow' }, '신고 / 숨김'),
      h('h2', { class: 'sheet-title' }, '이 답변을 어떻게 할까요?'),
      h('p', { class: 'sheet-sub' }, '신고가 3건 쌓이면 이 대화는 자동으로 숨김 처리돼요. ‘그냥 숨기기’는 이 기기에서만 보이지 않게 해요.'),
      h('div', { class: 'sheet-reasons', role: 'group', 'aria-label': '신고 사유' },
        REPORT_REASONS.map((r, i) => h('button', {
          type: 'button',
          class: 'chip-btn' + (i === 0 ? ' is-on' : ''),
          dataset: { act: 'report-reason', value: r },
          'aria-pressed': i === 0 ? 'true' : 'false',
        }, r))
      ),
      h('textarea', { id: 'reportDetail', class: 'input sheet-detail', maxlength: '200', rows: '2', placeholder: '추가로 알려주실 내용이 있으면 적어 주세요 (선택)', 'aria-label': '신고 상세 내용' }),
      h('div', { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'btn btn-ghost', dataset: { act: 'close-overlay' } }, '취소'),
        h('button', { type: 'button', class: 'btn btn-soft', dataset: { act: 'report-hide', id: qid } }, '그냥 숨기기'),
        h('button', { type: 'button', class: 'btn btn-danger', dataset: { act: 'report-submit', id: qid } }, '신고하기')
      )
    );
  });
}

function selectReportReason(btn) {
  const root = btn.closest('.sheet-reasons');
  if (root) {
    for (const b of root.querySelectorAll('[data-act="report-reason"]')) {
      const on = b === btn;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  state.reportDraft = { reason: btn.dataset.value };
}

function hideLocally(id) {
  addHiddenLocal(id);
  closeOverlay();
  renderHistory();
  toast('대화를 숨겼어요. ‘다시 보기’를 누르면 볼 수 있어요.');
}

async function submitReport(id) {
  if (state.busy.report || !state.me) return;
  const draft = state.reportDraft || { reason: REPORT_REASONS[0] };
  const detailEl = document.getElementById('reportDetail');
  const detail = detailEl ? detailEl.value.trim().slice(0, 200) : '';
  state.busy.report = true;
  const btn = document.querySelector('[data-act="report-submit"]');
  if (btn) btn.disabled = true;
  try {
    await api('/humanbot_reports', {
      method: 'POST',
      body: { question_id: id, reporter_id: state.me.id, reason: draft.reason, detail: detail || null },
      prefer: 'return=minimal',
    });
    addHiddenLocal(id);
    closeOverlay();
    renderHistory();
    toast('신고가 접수되었어요. 이 대화는 숨김 처리됩니다.', 'success');
    try {
      const fresh = await api(`/humanbot_questions?id=eq.${id}&select=*`);
      if (fresh && fresh[0]) { upsertQuestion(fresh[0]); if (state.tab === 'ask') renderHistory(); }
    } catch { /* ignore */ }
  } catch (e) {
    if (e && e.code === '23505') {
      addHiddenLocal(id);
      closeOverlay();
      renderHistory();
      toast('이미 신고한 대화예요. 숨김 처리했어요.');
    } else {
      handleApiError(e, '신고를 접수하지 못했어요.');
    }
  } finally {
    state.busy.report = false;
    const b2 = document.querySelector('[data-act="report-submit"]');
    if (b2) b2.disabled = false;
  }
}

/* ── 헤더/탭/테마 ── */

function renderHeader() {
  const me = state.me;
  if (!me) return;
  setText('#meChipName', me.nickname || '…');
  setBadge($('#meChipBadge'), tierFor(me.score));
}

function switchTab(tab) {
  if (!['ask', 'work', 'rank'].includes(tab)) return;
  state.tab = tab;
  $$('.panel').forEach(p => p.classList.toggle('hidden', p.id !== 'panel-' + tab));
  $$('[data-act="tab"]').forEach(b => b.classList.toggle('is-active', b.dataset.tab === tab));
  const panel = document.getElementById('panel-' + tab);
  if (panel && panel.scrollTo) panel.scrollTo(0, 0);
  if (tab === 'ask') {
    renderAsk();
    refreshHistory().catch(() => {});
  } else if (tab === 'work') {
    renderWork();
    if (state.working) pollWork();
    pollPresence();
  } else if (tab === 'rank') {
    renderProfile();
    syncNickInput();
    fetchRanking().catch(() => {});
  }
  updateLiveUI();
}

function renderAll() {
  renderHeader();
  if (state.tab === 'ask') renderAsk();
  else if (state.tab === 'work') renderWork();
  else { renderProfile(); syncNickInput(); renderRanking(); }
}

function loadTheme() {
  const t = storeGet(STORE.theme);
  return ['light', 'dark', 'system'].includes(t) ? t : 'system';
}

function applyTheme(t) {
  if (!['light', 'dark', 'system'].includes(t)) t = 'system';
  state.theme = t;
  storeSet(STORE.theme, t);
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const eff = t === 'system' ? (mq && mq.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.theme = eff;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', eff === 'dark' ? '#0b1017' : '#eef1f6');
  $$('.seg-btn[data-theme]').forEach(b => {
    const on = b.dataset.theme === t;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ───────────── events ───────────── */

function onClick(ev) {
  const t = ev.target.closest ? ev.target.closest('[data-act]') : null;
  if (!t) return;
  const act = t.dataset.act;
  switch (act) {
    case 'tab': switchTab(t.dataset.tab); break;
    case 'open-profile':
      switchTab('rank');
      requestAnimationFrame(() => {
        const c = document.getElementById('profileCard');
        if (c && c.scrollIntoView) { try { c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { /* ignore */ } }
      });
      break;
    case 'send-question': sendQuestion(); break;
    case 'cancel-question': cancelQuestion(t.dataset.id); break;
    case 'pick-reaction': pickReaction(t.dataset.id, t.dataset.val); break;
    case 'pick-star': pickStar(t.dataset.id, Number(t.dataset.val)); break;
    case 'submit-rating': submitRating(t.dataset.id); break;
    case 'open-report': openReportSheet(t.dataset.id); break;
    case 'unhide': unhideQuestion(t.dataset.id); break;
    case 'suggest': fillSuggestion(t.dataset.text); break;
    case 'toggle-work': toggleWork(); break;
    case 'toggle-auto':
      state.autoAccept = !state.autoAccept;
      renderWorkQueue();
      toast(state.autoAccept ? '새 질문이 오면 자동으로 수락해요.' : '자동 수락을 껐어요.');
      if (state.autoAccept) pollWork();
      break;
    case 'accept-question': acceptQuestion(t.dataset.id); break;
    case 'pass-question': passQuestion(); break;
    case 'submit-answer': submitAnswer(); break;
    case 'hint-chip': insertHint(t.dataset.insert); break;
    case 'save-nick': saveNickname(); break;
    case 'toggle-code': state.codeRevealed = !state.codeRevealed; renderCode(); break;
    case 'copy-code': copyCode(); break;
    case 'restore-code': restoreByCode(); break;
    case 'confirm-restore': confirmRestore(); break;
    case 'set-theme': applyTheme(t.dataset.theme); break;
    case 'close-overlay': closeOverlay(); break;
    case 'report-reason': selectReportReason(t); break;
    case 'report-hide': hideLocally(t.dataset.id); break;
    case 'report-submit': submitReport(t.dataset.id); break;
    default: break;
  }
}

function onInput(ev) {
  const el = ev.target;
  if (!el || !el.id) return;
  if (el.id === 'askInput') {
    autoGrow(el, 132);
    updateComposerUI();
    updateCrisisBanner(el.value);
  } else if (el.id === 'workAnswer') {
    state.draftAnswer = el.value;
    autoGrow(el, 210);
    setText('#workAnswerCount', `${el.value.length}/${LIMITS.answer}`);
  }
}

function onKeydown(ev) {
  if (ev.key === 'Escape' && state.overlayOpen) { closeOverlay(); return; }
  const el = ev.target;
  if (!el || !el.id) return;
  if (el.id === 'askInput' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
    ev.preventDefault();
    sendQuestion();
  } else if (el.id === 'workAnswer' && ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) {
    ev.preventDefault();
    submitAnswer();
  } else if (el.id === 'restoreInput' && ev.key === 'Enter' && !ev.isComposing) {
    ev.preventDefault();
    restoreByCode();
  } else if (el.id === 'nickInput' && ev.key === 'Enter' && !ev.isComposing) {
    ev.preventDefault();
    saveNickname();
  }
}

function bindEvents() {
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('keydown', onKeydown);

  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', () => { if (state.theme === 'system') applyTheme('system'); });
    else if (mq.addListener) mq.addListener(() => { if (state.theme === 'system') applyTheme('system'); });
  }

  window.addEventListener('pagehide', () => {
    if (state.working && state.me) {
      try {
        fetch(`${CFG.url}/rest/v1/humanbot_users?id=eq.${state.me.id}`, {
          method: 'PATCH',
          keepalive: true,
          headers: { apikey: CFG.key, Authorization: `Bearer ${CFG.key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'offline', last_seen: new Date().toISOString() }),
        }).catch(() => {});
      } catch { /* ignore */ }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      pollActiveQuestion();
      if (state.working) pollWork();
      pollPresence();
      if (state.tab === 'rank') fetchRanking();
    }
  });
}

/* ───────────── boot ───────────── */

async function boot() {
  await ensureIdentity();
  renderHeader();
  await Promise.all([refreshMe(), loadHistory()]);
  renderHeader();
  renderAll();
  updatePresenceUI();
  pollPresence();
}

function startBoot(attempt = 0) {
  boot().catch(() => {
    netFail();
    if (attempt < 30) setTimeout(() => startBoot(attempt + 1), 4000);
  });
}

function init() {
  state.theme = loadTheme();
  loadHiddenLocal();
  applyTheme(state.theme);
  const lastAsk = Number(storeGet(STORE.lastAsk) || 0);
  if (isFinite(lastAsk) && lastAsk > 0) {
    const remain = lastAsk + LIMITS.cooldownMs - Date.now();
    if (remain > 0) state.cooldownUntil = Date.now() + remain;
  }
  bindEvents();
  startLoops();
  startBoot();

  // 테스트/디버그용 읽기 전용 훅
  window.__humanbot = {
    version: '1.0.0',
    get state() { return state; },
  };
}

init();
