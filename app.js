'use strict';
/* ==========================================================================
   Controle de Expedientes — Secretaria de Saúde (v2)
   Dados: nuvem (Supabase) com cópia local, ou só local se não configurado.
   ========================================================================== */

/* ---------- 0. Configuração e constantes ---------- */
const CFG = window.APP_CONFIG || {};
const CLOUD_CONFIGURED = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
const CLOUD = CLOUD_CONFIGURED && !!(window.supabase && window.supabase.createClient);
const LS_DATA = 'expedientes_saude_v2';
const LS_UI = 'expedientes_saude_ui_v2';
const TRASH_DAYS = 30;
const DAY_MS = 86400000;

const COLORS = {
  amber:   { name: 'Âmbar',    bg: '#FEF3C7', fg: '#92400E', bd: '#FCD34D', dot: '#F59E0B' },
  orange:  { name: 'Laranja',  bg: '#FFEDD5', fg: '#9A3412', bd: '#FDBA74', dot: '#F97316' },
  sky:     { name: 'Azul',     bg: '#E0F2FE', fg: '#075985', bd: '#7DD3FC', dot: '#0EA5E9' },
  indigo:  { name: 'Índigo',   bg: '#E0E7FF', fg: '#3730A3', bd: '#A5B4FC', dot: '#6366F1' },
  purple:  { name: 'Roxo',     bg: '#F3E8FF', fg: '#6B21A8', bd: '#D8B4FE', dot: '#A855F7' },
  rose:    { name: 'Rosa',     bg: '#FFE4E6', fg: '#9F1239', bd: '#FDA4AF', dot: '#F43F5E' },
  teal:    { name: 'Turquesa', bg: '#CCFBF1', fg: '#115E59', bd: '#5EEAD4', dot: '#14B8A6' },
  emerald: { name: 'Verde',    bg: '#D1FAE5', fg: '#065F46', bd: '#6EE7B7', dot: '#10B981' },
  slate:   { name: 'Cinza',    bg: '#F1F5F9', fg: '#334155', bd: '#CBD5E1', dot: '#64748B' },
  red:     { name: 'Urgente',  bg: '#DC2626', fg: '#FFFFFF', bd: '#B91C1C', dot: '#DC2626' }
};

const DEFAULT_LISTS = [
  { id: 'list-done', title: 'Expedientes Concluídos', isDone: true },
  { id: 'list-andamento', title: 'Em andamento', isDone: false },
  { id: 'list-noprazo', title: 'Expedientes sem prazo', isDone: false }
];
const DEFAULT_LABELS = [
  { id: 'DAE', name: 'DAE', color: 'amber' },
  { id: 'DAP', name: 'DAP', color: 'sky' },
  { id: 'VISA', name: 'VISA', color: 'rose' },
  { id: 'TCESP', name: 'TCESP', color: 'purple' },
  { id: 'URGENTE', name: 'Urgente', color: 'red' }
];

const URGENCY = [
  { key: 'overdue',   title: 'Vencidos', tone: 'red' },
  { key: 'warning',   title: 'Perto de vencer',             tone: 'amber' },
  { key: 'ok',        title: 'Prazo longo',                 tone: 'green' },
  { key: 'neutral',   title: 'Sem prazo definido',          tone: 'slate' },
  { key: 'completed', title: 'Concluídos',                   tone: 'done' }
];

const STAT_CARDS = [
  { key: 'active',    label: 'Em aberto',       tone: 'dark' },
  { key: 'overdue',   label: 'Vencidos',        tone: 'red' },
  { key: 'warning',   label: 'Perto de vencer', tone: 'amber' },
  { key: 'ok',        label: 'Prazo longo',     tone: 'green' },
  { key: 'neutral',   label: 'Sem prazo',       tone: 'slate' },
  { key: 'completed', label: 'Concluídos',    tone: 'done' }
];

const svg = (d, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  eye: svg('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  edit: svg('<path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>'),
  trash: svg('<path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>'),
  copy: svg('<path d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>', 'ic xs'),
  check: svg('<path d="M5 13l4 4L19 7"/>', 'ic sm'),
  restore: svg('<path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
  link: svg('<path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>'),
  up: svg('<path d="M18 15l-6-6-6 6"/>', 'ic sm'),
  down: svg('<path d="M6 9l6 6 6-6"/>', 'ic sm'),
  chevron: svg('<path d="M19 9l-7 7-7-7"/>', 'ic sm chev')
};

/* ---------- 1. Utilitários ---------- */
const $ = (sel, root = document) => root.querySelector(sel);

function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function nowISO() { return new Date().toISOString(); }

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayStr() { return ymd(new Date()); }

function parseLocalDate(s) {
  if (!s || typeof s !== 'string') return null;
  const p = s.slice(0, 10).split('-').map(Number);
  if (p.length !== 3 || p.some(isNaN)) return null;
  return new Date(p[0], p[1] - 1, p[2]);
}

function fmtDate(s) {
  if (!s) return '';
  if (s.length > 10) { const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString('pt-BR'); }
  const [y, m, d] = s.split('-');
  return (y && m && d) ? `${d}/${m}/${y}` : s;
}

function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function stripHTML(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  doc.querySelectorAll('br, p, div, li').forEach(el => el.append(' '));
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Normaliza para busca: sem acentos, minúsculo, sem ponto de milhar entre dígitos. */
function normSearch(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/(\d)[.](?=\d)/g, '$1');
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/* Sanitização das observações (texto colado do Word/e-mail etc.) */
const KEEP_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'P', 'BR', 'UL', 'OL', 'LI', 'DIV']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'HEAD', 'IFRAME', 'OBJECT', 'EMBED',
  'XML', 'SVG', 'IMG', 'INPUT', 'BUTTON', 'FORM', 'TEXTAREA', 'SELECT', 'VIDEO', 'AUDIO', 'CANVAS', 'TEMPLATE']);

function sanitizeHTML(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walk = node => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 8) { ch.remove(); return; }       // comentários
      if (ch.nodeType !== 1) return;                         // texto
      const tag = ch.tagName.toUpperCase();
      if (DROP_TAGS.has(tag)) { ch.remove(); return; }
      walk(ch);
      if (!KEEP_TAGS.has(tag)) { ch.replaceWith(...ch.childNodes); return; }
      const align = (ch.style && ch.style.textAlign) || '';
      [...ch.attributes].forEach(a => ch.removeAttribute(a.name));
      if (/^(left|right|center|justify)$/.test(align) && tag !== 'BR') ch.setAttribute('style', `text-align:${align}`);
    });
  };
  walk(doc.body);
  return doc.body.innerHTML.trim();
}

function notesToHTML(notes) {
  if (!notes) return '';
  if (/<[a-z!][\s\S]*>/i.test(notes)) return sanitizeHTML(notes);
  return esc(notes).replace(/\n/g, '<br>');
}

function downloadFile(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- 2. Modelo de dados e migração do formato antigo ---------- */
let store = emptyStore();

function emptyStore() {
  return {
    version: 2,
    settings: { warningDays: 5 },
    lists: DEFAULT_LISTS.map(l => ({ ...l })),
    labels: DEFAULT_LABELS.map(l => ({ ...l })),
    cards: []
  };
}

function clampWarning(v) { return Math.max(1, Math.min(60, Number(v) || 5)); }

/** Separa o antigo campo único "protocolo" em Protocolo / Memorando / Outros. */
function splitLegacyRef(str) {
  const out = { protocolo: [], memorando: [], outros: [] };
  if (!str) return { protocolo: '', memorando: '', outros: '' };
  String(str).split(/\s+(?:\/|-|–|e)\s+/i).forEach(raw => {
    const p = raw.trim();
    if (!p) return;
    let m;
    if ((m = p.match(/^(?:memorando|memo\.?|m\.)\s*(?:n[º°o.]*\s*)?(.+)$/i))) out.memorando.push(m[1].trim());
    else if ((m = p.match(/^(?:protocolo|prot\.|p\.)\s*(?:n[º°o.]*\s*)?(.+)$/i))) out.protocolo.push(m[1].trim());
    else if (/^(processo|proc\.)/i.test(p)) out.outros.push(p);
    else out.protocolo.push(p);
  });
  return { protocolo: out.protocolo.join(' / '), memorando: out.memorando.join(' / '), outros: out.outros.join(' / ') };
}

function normalizeStore(raw) {
  raw = raw || {};
  const s = {
    version: 2,
    settings: { warningDays: clampWarning(raw.settings?.warningDays ?? raw.warningDays ?? 5) }
  };
  s.lists = (Array.isArray(raw.lists) ? raw.lists : []).map(l => ({
    id: String(l.id),
    title: String(l.title || 'Sem nome'),
    isDone: typeof l.isDone === 'boolean' ? l.isDone : /conclu[ií]d/i.test(l.title || '')
  }));
  if (!s.lists.length) s.lists = DEFAULT_LISTS.map(l => ({ ...l }));

  const lblSrc = Array.isArray(raw.labels) && raw.labels.length ? raw.labels
    : (Array.isArray(raw.tags) && raw.tags.length ? raw.tags : DEFAULT_LABELS);
  s.labels = lblSrc.map(l => ({
    id: String(l.id),
    name: String(l.name || l.label || l.id),
    color: COLORS[l.color] ? l.color : 'slate'
  }));

  s.cards = (Array.isArray(raw.cards) ? raw.cards : []).map(c => normalizeCard(c, s));
  return s;
}

function normalizeCard(c, s) {
  const card = { ...c };
  card.id = String(c.id || newId('card'));
  card.title = String(c.title || '');
  card.labels = Array.isArray(c.labels) ? [...c.labels] : (Array.isArray(c.tags) ? [...c.tags] : []);
  delete card.tags;

  if (!('protocolo' in c) && !('memorando' in c) && 'protocol' in c) {
    const legacy = String(c.protocol || '').trim();
    Object.assign(card, splitLegacyRef(legacy));
    if (/[a-z]/i.test(legacy)) card.refOriginal = legacy;   // guarda o texto original por segurança
  }
  delete card.protocol;
  card.protocolo = card.protocolo || '';
  card.memorando = card.memorando || '';
  card.outros = card.outros || '';
  card.notes = card.notes || '';
  card.dueDate = card.dueDate || '';

  const list = s.lists.find(l => l.id === card.listId);
  if (!list) card.listId = (s.lists.find(l => !l.isDone) || s.lists[0]).id;
  card.completed = typeof c.completed === 'boolean' ? c.completed : !!(list && list.isDone);
  card.completedAt = card.completedAt || null;
  card.createdAt = card.createdAt || nowISO();
  card.updatedAt = card.updatedAt || card.createdAt;
  card.deletedAt = card.deletedAt || null;
  card.caseId = card.caseId || null;
  return card;
}

function configPayload() {
  return { version: 2, settings: store.settings, lists: store.lists, labels: store.labels };
}

/* Consultas */
const getCard = id => store.cards.find(c => c.id === id);
const getList = id => store.lists.find(l => l.id === id);
const getLabel = id => store.labels.find(l => l.id === id);
const isListDone = l => !!(l && l.isDone);
const doneList = () => store.lists.find(l => l.isDone);
const firstActiveList = () => store.lists.find(l => !l.isDone) || store.lists[0];
const liveCards = () => store.cards.filter(c => !c.deletedAt);
const trashCards = () => store.cards.filter(c => c.deletedAt);
const listTitle = id => (getList(id) || {}).title || '—';
const warningDays = () => store.settings.warningDays;

function caseMembers(card) {
  if (!card.caseId) return [];
  return liveCards()
    .filter(c => c.caseId === card.caseId && c.id !== card.id)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

/* Situação de prazo (semáforo) */
function cardStatus(card) {
  if (card.deletedAt) return { type: 'trash', label: 'Na lixeira', badge: 'b-slate', dateText: card.dueDate ? fmtDate(card.dueDate) : '—', diff: 1e7 };
  if (card.completed) return { type: 'completed', label: 'Concluído', badge: 'b-done', dateText: card.dueDate ? fmtDate(card.dueDate) : '—', diff: 9e6 };
  if (!card.dueDate) return { type: 'neutral', label: 'Aguardando definição', badge: 'b-slate', dateText: 'Sem prazo', diff: 8e6 };
  const due = parseLocalDate(card.dueDate);
  if (!due) return { type: 'neutral', label: 'Data inválida', badge: 'b-slate', dateText: card.dueDate, diff: 8e6 };
  const diff = Math.round((due - parseLocalDate(todayStr())) / DAY_MS);
  const dateText = fmtDate(card.dueDate);
  if (diff < 0) {
    const a = Math.abs(diff);
    return { type: 'overdue', label: a === 1 ? 'Vencido há 1 dia' : `Vencido há ${a} dias`, badge: 'b-red pulse', dateText, diff };
  }
  if (diff <= warningDays()) {
    return { type: 'warning', label: diff === 0 ? 'Vence hoje' : (diff === 1 ? 'Falta 1 dia' : `Faltam ${diff} dias`), badge: 'b-amber', dateText, diff };
  }
  return { type: 'ok', label: `Faltam ${diff} dias`, badge: 'b-green', dateText, diff };
}

/* Mudanças de etapa / conclusão */
function setCardList(card, newListId) {
  const target = getList(newListId);
  if (!target) return;
  const wasDone = card.completed;
  const oldList = getList(card.listId);
  card.listId = newListId;
  if (target.isDone && !wasDone) {
    card.completed = true;
    card.completedAt = nowISO();
    if (oldList && !oldList.isDone) card.previousListId = oldList.id;
  } else if (!target.isDone && wasDone) {
    card.completed = false;
    card.completedAt = null;
  }
}

function toggleDone(card) {
  if (!card.completed) {
    const dl = doneList();
    const cur = getList(card.listId);
    if (cur && !cur.isDone) card.previousListId = cur.id;
    if (dl) card.listId = dl.id;
    card.completed = true;
    card.completedAt = nowISO();
  } else {
    card.completed = false;
    card.completedAt = null;
    if (isListDone(getList(card.listId))) {
      const prev = getList(card.previousListId);
      card.listId = (prev && !prev.isDone ? prev : firstActiveList()).id;
    }
  }
}

/* Números de referência (para achar casos repetidos) */
function refKeys(text) {
  const keys = [];
  String(text || '').replace(/\d[\d.]*(?:\/\d{2,4})?/g, m => {
    const [base, year] = m.replace(/\./g, '').split('/');
    if (base.length >= 3) keys.push({ base, year: year || null });
    return m;
  });
  return keys;
}
function cardRefKeys(card) {
  return refKeys([card.protocolo, card.memorando, card.outros, card.refOriginal].filter(Boolean).join(' '));
}
function keysMatch(a, b) {
  return a.some(x => b.some(y => x.base === y.base && (!x.year || !y.year || x.year === y.year || x.year.slice(-2) === y.year.slice(-2))));
}

/* ---------- 3. Sincronização (nuvem + cópia local) ---------- */
const Sync = {
  client: null,
  user: null,
  readOnly: false,
  pending: { cards: new Set(), deletes: new Set(), config: false },
  cfgRev: 0,
  busy: false,
  timer: null,
  retryTimer: null,
  lastOk: null,
  error: null,

  key() { return `${LS_DATA}:${this.user ? this.user.id : 'local'}`; },

  saveLocal() {
    try {
      localStorage.setItem(this.key(), JSON.stringify(store));
      localStorage.setItem(`${this.key()}:pending`, JSON.stringify({
        cards: [...this.pending.cards], deletes: [...this.pending.deletes], config: this.pending.config
      }));
    } catch (e) {
      toast('Não foi possível gravar a cópia local deste navegador.');
    }
  },

  loadLocal() {
    try {
      const p = JSON.parse(localStorage.getItem(`${this.key()}:pending`) || 'null');
      if (p) {
        this.pending.cards = new Set(p.cards || []);
        this.pending.deletes = new Set(p.deletes || []);
        this.pending.config = !!p.config;
      }
      const raw = localStorage.getItem(this.key());
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  clearLocal() {
    localStorage.removeItem(this.key());
    localStorage.removeItem(`${this.key()}:pending`);
  },

  hasPending() {
    return this.pending.cards.size > 0 || this.pending.deletes.size > 0 || this.pending.config;
  },
  pendingCount() {
    return this.pending.cards.size + this.pending.deletes.size + (this.pending.config ? 1 : 0);
  },

  markCard(id) { this.pending.cards.add(id); this.pending.deletes.delete(id); this.after(); },
  markDelete(id) { this.pending.cards.delete(id); this.pending.deletes.add(id); this.after(); },
  markConfig() { this.pending.config = true; this.cfgRev++; this.after(); },

  after() {
    if (!CLOUD) {
      this.pending.cards.clear(); this.pending.deletes.clear(); this.pending.config = false;
    }
    this.saveLocal();
    if (CLOUD && this.user) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 400);
    }
    renderSyncBadge();
  },

  async flush() {
    if (!CLOUD || !this.user || this.busy || !this.hasPending()) { renderSyncBadge(); return; }
    this.busy = true;
    renderSyncBadge();
    const uid = this.user.id;
    const sentCards = new Map();
    [...this.pending.cards].forEach(id => { const c = getCard(id); sentCards.set(id, c ? c.updatedAt : null); });
    const sentDeletes = [...this.pending.deletes];
    const sentCfgRev = this.pending.config ? this.cfgRev : null;
    try {
      if (sentCfgRev !== null) {
        const { error } = await this.client.from('config')
          .upsert({ user_id: uid, data: configPayload(), updated_at: nowISO() }, { onConflict: 'user_id' });
        if (error) throw error;
      }
      const rows = [...sentCards.keys()].map(getCard).filter(Boolean)
        .map(c => ({ user_id: uid, id: c.id, data: c, updated_at: c.updatedAt || nowISO() }));
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await this.client.from('expedientes').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,id' });
        if (error) throw error;
      }
      for (let i = 0; i < sentDeletes.length; i += 200) {
        const { error } = await this.client.from('expedientes').delete().eq('user_id', uid).in('id', sentDeletes.slice(i, i + 200));
        if (error) throw error;
      }
      // Limpa só o que foi enviado e não mudou de novo durante o envio
      sentCards.forEach((ts, id) => { const c = getCard(id); if (!c || c.updatedAt === ts) this.pending.cards.delete(id); });
      sentDeletes.forEach(id => this.pending.deletes.delete(id));
      if (sentCfgRev !== null && this.cfgRev === sentCfgRev) this.pending.config = false;
      this.lastOk = new Date();
      this.error = null;
    } catch (err) {
      console.error('Falha ao sincronizar:', err);
      this.error = err;
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.flush(), 15000);
    } finally {
      this.busy = false;
      this.saveLocal();
      renderSyncBadge();
      if (!this.error && this.hasPending()) this.flush();
    }
  },

  async pull() {
    const uid = this.user.id;
    const { data: cfgRow, error: e1 } = await this.client.from('config').select('data').eq('user_id', uid).maybeSingle();
    if (e1) throw e1;
    let rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.client.from('expedientes').select('id,data').eq('user_id', uid).range(from, from + 999);
      if (error) throw error;
      rows = rows.concat(data || []);
      if (!data || data.length < 1000) break;
    }
    return { cfg: cfgRow ? cfgRow.data : null, cards: rows.map(r => r.data) };
  }
};

/** Junta o que veio da nuvem com alterações locais ainda não enviadas. */
function mergeCloud(remote, localRaw) {
  const local = localRaw ? normalizeStore(localRaw) : null;
  const base = remote.cfg || (local ? { settings: local.settings, lists: local.lists, labels: local.labels } : {});
  const merged = normalizeStore({ ...base, cards: remote.cards });
  if (local) {
    if (Sync.pending.config) {
      merged.settings = local.settings; merged.lists = local.lists; merged.labels = local.labels;
    }
    Sync.pending.cards.forEach(id => {
      const lc = local.cards.find(c => c.id === id);
      if (!lc) return;
      const i = merged.cards.findIndex(c => c.id === id);
      if (i >= 0) merged.cards[i] = lc; else merged.cards.push(lc);
    });
    Sync.pending.deletes.forEach(id => { merged.cards = merged.cards.filter(c => c.id !== id); });
  }
  return merged;
}

async function refreshFromCloud(quiet) {
  if (!CLOUD || !Sync.user || Sync.busy || Sync.hasPending()) return;
  if (drawer.open && drawer.mode !== 'view') return;
  try {
    const remote = await Sync.pull();
    store = mergeCloud(remote, null);
    Sync.saveLocal();
    Sync.error = null;
    Sync.lastOk = new Date();
    renderAll();
    if (drawer.open && drawer.mode === 'view') {
      if (getCard(drawer.id)) openView(drawer.id); else closeDrawer(true);
    }
  } catch (e) {
    if (!quiet) toast('Não foi possível atualizar da nuvem.');
  }
}

/* Gravação: sempre por estas funções */
function canWrite() {
  if (Sync.readOnly) { toast('Sem conexão com a nuvem: modo somente leitura. Recarregue a página.'); return false; }
  return true;
}
function touchCard(card) { card.updatedAt = nowISO(); Sync.markCard(card.id); }
function touchConfig() { Sync.markConfig(); }
function hardDeleteCard(id) {
  store.cards = store.cards.filter(c => c.id !== id);
  Sync.markDelete(id);
}

function purgeOldTrash() {
  const limit = Date.now() - TRASH_DAYS * DAY_MS;
  trashCards().forEach(c => {
    if (new Date(c.deletedAt).getTime() < limit) hardDeleteCard(c.id);
  });
}

/* ---------- 4. Estado da interface ---------- */
const ui = {
  status: 'active',
  label: 'all',
  list: 'all',
  q: '',
  groupBy: 'urgency',
  sortField: 'dueDate',
  sortAsc: true,
  collapsed: {},
  printing: false,
  newLabelColor: 'sky'
};

function loadUiPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(LS_UI) || '{}');
    if (['urgency', 'list', 'none'].includes(p.groupBy)) ui.groupBy = p.groupBy;
    if (p.sortField) ui.sortField = p.sortField;
    if (typeof p.sortAsc === 'boolean') ui.sortAsc = p.sortAsc;
    if (p.collapsed && typeof p.collapsed === 'object') ui.collapsed = p.collapsed;
  } catch (e) { /* ignora */ }
}
function saveUiPrefs() {
  try {
    localStorage.setItem(LS_UI, JSON.stringify({ groupBy: ui.groupBy, sortField: ui.sortField, sortAsc: ui.sortAsc, collapsed: ui.collapsed }));
  } catch (e) { /* ignora */ }
}

/* ---------- 5. Busca e filtros ---------- */
function searchHaystack(card) {
  const st = cardStatus(card);
  const parts = [
    card.title, card.protocolo, card.memorando, card.outros, card.refOriginal,
    stripHTML(card.notes),
    (card.labels || []).map(id => (getLabel(id) || { name: id }).name).join(' '),
    listTitle(card.listId),
    card.dueDate, fmtDate(card.dueDate), st.label,
    fmtDate(card.createdAt), card.completedAt ? fmtDate(card.completedAt) : '',
    card.completed ? 'concluido' : 'em aberto'
  ];
  return normSearch(parts.filter(Boolean).join(' | '));
}

function matchesFilters(card) {
  if (ui.label !== 'all' && !(card.labels || []).includes(ui.label)) return false;
  if (ui.list !== 'all' && card.listId !== ui.list) return false;
  const q = normSearch(ui.q).trim();
  if (q) {
    const hay = searchHaystack(card);
    if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
  }
  return true;
}

function refSortKey(c) { return c.protocolo || c.memorando || c.outros || '￿'; }

function compareCards(a, b) {
  let cmp = 0;
  const f = ui.sortField;
  if (f === 'dueDate') cmp = cardStatus(a).diff - cardStatus(b).diff;
  else if (f === 'ref') cmp = refSortKey(a).localeCompare(refSortKey(b), 'pt-BR', { numeric: true });
  else if (f === 'title') cmp = (a.title || '').localeCompare(b.title || '', 'pt-BR');
  else if (f === 'list') cmp = listTitle(a.listId).localeCompare(listTitle(b.listId), 'pt-BR');
  if (!ui.sortAsc) cmp = -cmp;
  if (cmp === 0) {
    cmp = (a.completed && b.completed)
      ? (b.completedAt || '').localeCompare(a.completedAt || '')
      : (b.createdAt || '').localeCompare(a.createdAt || '');
  }
  return cmp;
}

/** Expedientes da visão atual (usado na tela, no Excel e na impressão). */
function visibleCards() {
  const base = liveCards().filter(matchesFilters);
  const cards = ui.status === 'active' ? base : base.filter(c => cardStatus(c).type === ui.status);
  return cards.sort(compareCards);
}

/* ---------- 6. Renderização ---------- */
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const TYPE_ROW = { overdue: 'r-overdue', warning: 'r-warning', ok: 'r-ok', neutral: 'r-neutral', completed: 'r-completed', trash: 'r-trash' };
const STATUS_DOT = { overdue: 'var(--vencido)', warning: 'var(--perto)', ok: 'var(--longo)', neutral: 'var(--semprazo)', completed: 'var(--concluido)' };

function renderAll() {
  renderFilters();
  renderStats();
  renderWorkspace();
  renderSyncBadge();
}

function navItem({ action, attrs = '', sel, dot, square, name, count }) {
  return `<button class="nav-item ${sel ? 'sel' : ''}" data-action="${action}" ${attrs}>
    ${dot ? `<i class="${square ? 'q' : ''}" style="--c:${dot}"></i>` : ''}<span class="nome">${esc(name)}</span>${count !== undefined ? `<em>${count}</em>` : ''}</button>`;
}

/** Etiquetas e etapas na barra lateral (filtros) */
function renderFilters() {
  if (!store.labels.some(l => l.id === ui.label)) ui.label = 'all';
  if (!store.lists.some(l => l.id === ui.list)) ui.list = 'all';
  const open = liveCards().filter(c => !c.completed);
  $('#navLabels').innerHTML = `<h3>Etiquetas</h3>` + (store.labels.length ? store.labels.map(l => navItem({
    action: 'filter-label', attrs: `data-id="${esc(l.id)}"`, sel: ui.label === l.id, dot: (COLORS[l.color] || COLORS.slate).dot, square: true,
    name: l.name, count: open.filter(c => (c.labels || []).includes(l.id)).length || undefined
  })).join('') : '<p class="pad-s xs">Nenhuma etiqueta.</p>');
  $('#navLists').innerHTML = `<h3>Etapas</h3>` + store.lists.map(l => navItem({
    action: 'filter-list', attrs: `data-id="${esc(l.id)}"`, sel: ui.list === l.id,
    name: l.title, count: liveCards().filter(c => c.listId === l.id).length
  })).join('');
  $('#groupBy').value = ui.groupBy;
  $('#warningDays').value = warningDays();

  const chips = [];
  if (ui.label !== 'all') chips.push(`<span class="chip">Etiqueta: ${esc((getLabel(ui.label) || {}).name)}<button data-action="filter-label" data-id="${esc(ui.label)}" title="Remover filtro" aria-label="Remover filtro">✕</button></span>`);
  if (ui.list !== 'all') chips.push(`<span class="chip">Etapa: ${esc(listTitle(ui.list))}<button data-action="filter-list" data-id="${esc(ui.list)}" title="Remover filtro" aria-label="Remover filtro">✕</button></span>`);
  $('#activeFilters').innerHTML = chips.join('');
}

/** Situações na barra lateral + título da área principal */
function renderStats() {
  const counts = { active: 0, overdue: 0, warning: 0, ok: 0, neutral: 0, completed: 0 };
  liveCards().filter(matchesFilters).forEach(c => {
    const t = cardStatus(c).type;
    if (t === 'completed') counts.completed++;
    else { counts.active++; counts[t]++; }
  });
  const tc = trashCards().length;
  const dotOf = { overdue: STATUS_DOT.overdue, warning: STATUS_DOT.warning, ok: STATUS_DOT.ok, neutral: STATUS_DOT.neutral, completed: STATUS_DOT.completed };
  $('#navStatus').innerHTML = `<h3>Situação</h3>` +
    STAT_CARDS.map(s => navItem({ action: 'status', attrs: `data-status="${s.key}"`, sel: ui.status === s.key, dot: dotOf[s.key], name: s.label, count: counts[s.key] })).join('') +
    navItem({ action: 'status', attrs: 'data-status="trash"', sel: ui.status === 'trash', name: 'Lixeira', count: tc });
  renderHeader(counts);
}

function renderHeader(counts) {
  const st = STAT_CARDS.find(s => s.key === ui.status);
  $('#viewTitle').textContent = ui.status === 'trash' ? 'Lixeira' : (st ? st.label : 'Expedientes');
  const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const today = t.charAt(0).toUpperCase() + t.slice(1);
  const overdue = liveCards().filter(c => cardStatus(c).type === 'overdue').length;
  let msg;
  if (ui.status === 'trash') msg = `Itens excluídos ficam aqui por ${TRASH_DAYS} dias.`;
  else if (overdue) msg = `<b>${overdue} ${overdue === 1 ? 'vencido precisa' : 'vencidos precisam'}</b> de resposta.`;
  else msg = 'Nenhum expediente vencido.';
  $('#viewSub').innerHTML = `${today}. ${msg}`;
}

function renderSyncBadge() {
  const el = $('#syncBadge');
  if (!el) return;
  let cls = 'sync', txt = '', title = '';
  if (!CLOUD_CONFIGURED) {
    cls += ' s-local'; txt = 'Salvo só neste navegador'; title = 'Configure a nuvem para ter backup automático.';
  } else if (Sync.readOnly) {
    cls += ' s-err'; txt = 'Sem conexão com a nuvem'; title = 'Somente leitura. Verifique a internet e recarregue.';
  } else if (Sync.busy || (Sync.hasPending() && !Sync.error && navigator.onLine)) {
    cls += ' s-busy'; txt = 'Salvando na nuvem…';
  } else if (Sync.error && navigator.onLine) {
    cls += ' s-err'; txt = `Erro ao salvar na nuvem (${Sync.pendingCount()} pendente(s))`; title = 'A nuvem recusou o envio. As alterações estão guardadas neste navegador e o envio é tentado de novo a cada 15 segundos.';
  } else if (Sync.error || Sync.hasPending()) {
    cls += ' s-err'; txt = `${Sync.pendingCount()} alteração(ões) aguardando envio`; title = 'Estão guardadas neste navegador e serão enviadas assim que a conexão voltar.';
  } else if (Sync.lastOk) {
    cls += ' s-ok'; txt = `Salvo na nuvem às ${Sync.lastOk.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; title = 'Todas as alterações estão na nuvem.';
  } else {
    cls += ' s-ok'; txt = 'Conectado à nuvem';
  }
  el.className = cls;
  el.textContent = txt;
  el.title = title;
}

function labelPill(id) {
  const l = getLabel(id) || { name: id, color: 'slate' };
  const c = COLORS[l.color] || COLORS.slate;
  return `<span class="lbl-pill" style="background:${c.bg};color:${c.fg}">${esc(l.name)}</span>`;
}

const REF_FIELDS = [['Prot.', 'protocolo'], ['Memo', 'memorando'], ['Outros', 'outros']];

function refsHTML(card, big) {
  const items = REF_FIELDS.map(([k, f]) => [k, card[f]]).filter(x => x[1]);
  if (!items.length) return `<span class="muted xs">${card.refOriginal ? esc(card.refOriginal) : 'Sem número'}</span>`;
  return items.map(([k, v]) => `
    <div class="ref"><span class="ref-k">${k}</span>
      <button type="button" class="ref-v ${big ? 'big' : ''}" data-action="copy" data-text="${esc(v)}" title="Clique para copiar">
        <span class="trunc">${esc(v)}</span>${ICON.copy}</button></div>`).join('');
}

function folhinha(card, st) {
  const d = parseLocalDate(card.dueDate);
  if (!d) return `<div class="folhinha vazia" aria-label="Sem prazo"><b>—</b><span>sem prazo</span></div>`;
  return `<div class="folhinha" aria-label="Prazo ${fmtDate(card.dueDate)}" title="${fmtDate(card.dueDate)}"><b>${String(d.getDate()).padStart(2, '0')}</b><span>${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''}</span></div>`;
}

function statusText(card, st) {
  if (st.type === 'completed') return card.completedAt ? `Concluído em ${fmtDate(card.completedAt)}` : 'Concluído';
  if (st.type === 'neutral') return 'Sem prazo definido';
  return st.label;
}

function rowHTML(card) {
  const st = cardStatus(card);
  const done = st.type === 'completed';
  const hasNotes = !!stripHTML(card.notes);
  const linked = caseMembers(card).length;
  const listOpts = store.lists.map(l => `<option value="${esc(l.id)}" ${l.id === card.listId ? 'selected' : ''}>${esc(l.title)}</option>`).join('');
  const pills = (card.labels || []).length ? `<div class="pills">${card.labels.map(labelPill).join('')}</div>` : '';
  const refsInline = REF_FIELDS.filter(([, f]) => card[f]).map(([k, f]) => `${k} ${esc(card[f])}`).join('&emsp;');
  return `
  <div class="linha ${TYPE_ROW[st.type]}" data-action="view" data-id="${esc(card.id)}">
    <div class="c-check" data-action="noop">
      <button type="button" class="check ${done ? 'on' : ''}" data-action="toggle-done" data-id="${esc(card.id)}"
        title="${done ? 'Reabrir expediente' : 'Concluir expediente'}" aria-label="${done ? 'Reabrir expediente' : 'Concluir expediente'}">${done ? ICON.check : ''}</button>
    </div>
    ${folhinha(card, st)}
    <div class="c-refs" data-action="noop">${refsHTML(card)}</div>
    <div class="c-title">
      <span class="title ${done ? 'strike' : ''}">${esc(card.title)}</span>
      <div class="status-line">
        <small class="st">${statusText(card, st)}</small>
        ${hasNotes ? '<small>com observações</small>' : ''}
        ${linked ? `<small class="caso">caso com ${linked + 1} expedientes</small>` : ''}
      </div>
      ${refsInline ? `<div class="refs-inline">${refsInline}</div>` : ''}
      ${pills}
    </div>
    <div class="c-labels">${pills}</div>
    <div class="c-list" data-action="noop">
      <select data-change="move-list" data-id="${esc(card.id)}" aria-label="Etapa">${listOpts}</select>
    </div>
    <div class="c-act" data-action="noop">
      <button type="button" class="btn icon ghost sm" data-action="view" data-id="${esc(card.id)}" title="Ver" aria-label="Ver">${ICON.eye}</button>
      <button type="button" class="btn icon ghost sm" data-action="edit" data-id="${esc(card.id)}" title="Editar" aria-label="Editar">${ICON.edit}</button>
      <button type="button" class="btn icon ghost sm danger" data-action="trash" data-id="${esc(card.id)}" title="Mover para a lixeira" aria-label="Mover para a lixeira">${ICON.trash}</button>
    </div>
  </div>`;
}

function sortTh(field, label) {
  const on = ui.sortField === field;
  return `<button type="button" class="sortable ${on ? 'on' : ''}" data-action="sort" data-field="${field}">${label}<span class="seta">${on ? (ui.sortAsc ? '↑' : '↓') : ''}</span></button>`;
}

function tableHTML(cards) {
  return `
    <div class="linha cab">
      <span></span>${sortTh('dueDate', 'Prazo')}${sortTh('ref', 'Números')}${sortTh('title', 'Assunto')}
      <span class="c-labels">Etiquetas</span>${sortTh('list', 'Etapa')}<span></span>
    </div>
    ${cards.map(rowHTML).join('')}`;
}

function buildGroups(cards) {
  if (ui.groupBy === 'urgency') {
    return URGENCY.map(u => ({
      key: `u:${u.key}`, title: u.title, tone: u.tone, doneGroup: u.key === 'completed',
      cards: cards.filter(c => cardStatus(c).type === u.key)
    })).filter(g => g.cards.length);
  }
  if (ui.groupBy === 'list') {
    return store.lists.map(l => ({
      key: `l:${l.id}`, title: l.title, tone: l.isDone ? 'done' : 'slate', doneGroup: l.isDone,
      cards: cards.filter(c => c.listId === l.id)
    })).filter(g => g.cards.length);
  }
  return [
    { key: 'n:open', title: 'Expedientes', tone: 'slate', doneGroup: false, cards: cards.filter(c => !c.completed) },
    { key: 'n:done', title: 'Concluídos', tone: 'done', doneGroup: true, cards: cards.filter(c => c.completed) }
  ].filter(g => g.cards.length);
}

function isCollapsed(g) {
  if (ui.printing) return false;
  const k = `${ui.status}|${g.key}`;
  return k in ui.collapsed ? !!ui.collapsed[k] : (ui.status === 'active' && g.doneGroup);
}

function sectionHTML(g) {
  const col = isCollapsed(g);
  const n = g.cards.length;
  return `
  <section class="group g-${g.tone}">
    <div class="group-head" data-action="toggle-group" data-key="${esc(g.key)}" data-collapsed="${col ? 1 : 0}" role="button" aria-expanded="${!col}">
      <h2>${esc(g.title)}</h2><span class="count">${n}</span><span class="alt no-print">${col ? 'Mostrar' : 'Recolher'}</span>
    </div>
    <div class="cartela">
      ${col
        ? `<div class="recolhido" data-action="toggle-group" data-key="${esc(g.key)}" data-collapsed="1">${n} ${n === 1 ? 'expediente' : 'expedientes'}${g.doneGroup ? `. ${n === 1 ? 'Fica' : 'Ficam'} aqui até ${n === 1 ? 'ser reaberto' : 'serem reabertos'}` : ''}. Clique para mostrar.</div>`
        : tableHTML(g.cards)}
    </div>
  </section>`;
}

function emptyHTML() {
  const noData = liveCards().length === 0;
  return `
  <div class="empty">
    <h3>${noData ? 'Nenhum expediente cadastrado' : 'Nenhum expediente encontrado'}</h3>
    <p class="muted">${noData ? 'Cadastre o primeiro expediente ou importe o backup (.json) da versão anterior.' : 'Nada corresponde à busca e aos filtros escolhidos.'}</p>
    <div class="row-inline center">
      ${noData
        ? `<button class="btn primary" data-action="new">Novo expediente</button><button class="btn" data-action="pick-import">Importar backup (.json)</button>`
        : `<button class="btn" data-action="reset-filters">Limpar busca e filtros</button>`}
    </div>
  </div>`;
}

function trashHTML() {
  const items = trashCards().sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  if (!items.length) {
    return `<div class="empty"><h3>A lixeira está vazia</h3>
      <p class="muted">Expedientes excluídos ficam aqui por ${TRASH_DAYS} dias e depois são apagados.</p>
      <button class="btn" data-action="status" data-status="active">Voltar aos expedientes em aberto</button></div>`;
  }
  const rows = items.map(c => {
    const left = Math.max(0, TRASH_DAYS - Math.floor((Date.now() - new Date(c.deletedAt).getTime()) / DAY_MS));
    return `<div class="linha lixeira r-trash">
      <div><div class="strong">${fmtDate(c.deletedAt)}</div><div class="muted xs">${left === 1 ? 'resta 1 dia' : `restam ${left} dias`}</div></div>
      <div class="c-refs">${refsHTML(c)}</div>
      <div class="c-title"><span class="title">${esc(c.title)}</span></div>
      <div class="c-act">
        <button class="btn sm" data-action="restore" data-id="${esc(c.id)}">${ICON.restore} Restaurar</button>
        <button class="btn sm danger-text" data-action="purge" data-id="${esc(c.id)}">Excluir de vez</button>
      </div></div>`;
  }).join('');
  return `
  <section class="group g-slate">
    <div class="group-head"><h2>Na lixeira</h2><span class="count">${items.length}</span>
      <button class="btn sm danger-text" style="margin-left:auto" data-action="empty-trash">Esvaziar lixeira</button></div>
    <div class="cartela">
      <div class="linha lixeira cab"><span>Excluído em</span><span>Números</span><span>Assunto</span><span></span></div>
      ${rows}
    </div>
  </section>`;
}

function renderWorkspace() {
  const ws = $('#workspace');
  if (ui.status === 'trash') { ws.innerHTML = trashHTML(); return; }
  const cards = visibleCards();
  if (!cards.length) { ws.innerHTML = emptyHTML(); return; }
  ws.innerHTML = buildGroups(cards).map(sectionHTML).join('');
}

/* ---------- 7. Painel lateral: visualizar / criar / editar ---------- */
const drawer = { open: false, mode: null, id: null, labels: [], linkTo: null, dirty: false, saveTimer: null };

function showDrawer() {
  drawer.open = true;
  $('#drawerBackdrop').hidden = false;
  const d = $('#drawer');
  d.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => d.classList.add('open'));
}

async function closeDrawer(force) {
  if (!drawer.open) return;
  if (!force) {
    if (drawer.mode === 'edit') commitEdit(true);
    if (drawer.mode === 'create' && drawer.dirty) {
      const ok = await confirmDialog({ title: 'Descartar novo expediente?', message: 'Os dados preenchidos ainda não foram cadastrados e serão perdidos.', okText: 'Descartar', danger: true });
      if (!ok) return;
    }
  }
  clearTimeout(drawer.saveTimer);
  drawer.open = false; drawer.mode = null; drawer.id = null; drawer.dirty = false; drawer.linkTo = null;
  const d = $('#drawer');
  d.classList.remove('open');
  d.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!drawer.open) $('#drawerBackdrop').hidden = true; }, 220);
}

function statusBanner(card) {
  const st = cardStatus(card);
  const when = card.dueDate ? `Prazo em ${fmtDate(card.dueDate)}` : 'Nenhuma data de prazo informada';
  return `<div class="banner-st ${TYPE_ROW[st.type]}">${folhinha(card, st)}
    <div class="st-txt"><b>${statusText(card, st)}</b><span>${when}</span></div></div>`;
}

function openView(id) {
  const card = getCard(id);
  if (!card) return;
  if (drawer.open && drawer.mode === 'edit') commitEdit(true);
  drawer.mode = 'view'; drawer.id = id; drawer.dirty = false;
  const st = cardStatus(card);
  const members = caseMembers(card);
  const notes = notesToHTML(card.notes);

  $('#drawerTitle').textContent = 'Expediente';
  $('#drawerSub').textContent = card.completed ? `Concluído${card.completedAt ? ' em ' + fmtDate(card.completedAt) : ''}` : listTitle(card.listId);

  $('#drawerBody').innerHTML = `
    ${statusBanner(card)}
    <h3 class="view-title ${card.completed ? 'strike' : ''}">${esc(card.title)}</h3>
    <div class="view-grid">
      <span class="k">Números</span><div class="v">${refsHTML(card, true)}</div>
      <span class="k">Etapa</span><span class="v">${esc(listTitle(card.listId))}</span>
      <span class="k">Etiquetas</span><span class="v">${(card.labels || []).length ? `<span class="pills">${card.labels.map(labelPill).join('')}</span>` : '<span class="muted">Nenhuma</span>'}</span>
    </div>
    <div class="view-sec">
      <div class="sec-h">Observações</div>
      ${notes ? `<div class="notes">${notes}</div>` : '<p class="muted xs">Sem observações.</p>'}
    </div>
    ${members.length ? `
    <div class="view-sec">
      <div class="sec-h">${ICON.link} Histórico do caso <span class="muted xs">(${members.length} outro${members.length > 1 ? 's' : ''} expediente${members.length > 1 ? 's' : ''})</span></div>
      <ul class="case-list">
        ${members.map(m => {
          const ms = cardStatus(m);
          return `<li><button class="case-item" data-action="view" data-id="${esc(m.id)}">
            <span class="case-date">${fmtDate(m.createdAt)}</span>
            <span class="case-t">${esc(m.title)}</span>
            <span class="xs strong ${TYPE_ROW[ms.type]}" style="color:var(--c)">${statusText(m, ms)}</span>
          </button></li>`;
        }).join('')}
      </ul>
      <button class="link xs" data-action="unlink" data-id="${esc(card.id)}">Desvincular este expediente do caso</button>
    </div>` : ''}
    <div class="meta muted xxs">
      Criado em ${fmtDateTime(card.createdAt)} · Última alteração ${fmtDateTime(card.updatedAt)}
      ${card.refOriginal ? `<br>Referência original (versão anterior): ${esc(card.refOriginal)}` : ''}
    </div>`;

  $('#drawerFoot').innerHTML = `
    <button class="btn ghost danger-text" data-action="trash" data-id="${esc(card.id)}">${ICON.trash} Lixeira</button>
    <div class="row-inline">
      <button class="btn" data-action="new-return" data-id="${esc(card.id)}" title="Cadastrar novo expediente vinculado a este caso">${ICON.link} Novo retorno</button>
      <button class="btn ${card.completed ? '' : 'success'}" data-action="toggle-done" data-id="${esc(card.id)}">${card.completed ? 'Reabrir' : 'Concluir'}</button>
      <button class="btn primary" data-action="edit" data-id="${esc(card.id)}">${ICON.edit} Editar</button>
    </div>`;
  showDrawer();
  $('#drawerBody').scrollTop = 0;
}

function formHTML(v) {
  const listOpts = store.lists.map(l => `<option value="${esc(l.id)}" ${l.id === v.listId ? 'selected' : ''}>${esc(l.title)}${l.isDone ? ' (concluídos)' : ''}</option>`).join('');
  const linkCard = drawer.linkTo ? getCard(drawer.linkTo) : null;
  return `
    ${linkCard ? `<div class="linkbox">${ICON.link}<div><b>Retorno de caso anterior</b><br><span class="xs">${esc(linkCard.title)}</span></div>
      <button type="button" class="link xs" data-action="unlink-draft">remover vínculo</button></div>` : ''}
    <div class="field">
      <label class="lbl" for="fTitle">Assunto / descrição *</label>
      <input id="fTitle" class="input" data-field="title" value="${esc(v.title)}" placeholder="Ex.: Prazo para defesa — empresa X — contrato Y" autocomplete="off">
    </div>
    <div class="grid3">
      <div class="field"><label class="lbl" for="fProt">Protocolo</label>
        <input id="fProt" class="input mono" data-field="protocolo" value="${esc(v.protocolo)}" placeholder="12691/2026" autocomplete="off"></div>
      <div class="field"><label class="lbl" for="fMemo">Memorando</label>
        <input id="fMemo" class="input mono" data-field="memorando" value="${esc(v.memorando)}" placeholder="9597/2026" autocomplete="off"></div>
      <div class="field"><label class="lbl" for="fOutros">Outros</label>
        <input id="fOutros" class="input mono" data-field="outros" value="${esc(v.outros)}" placeholder="SIS MP 123/2026; Processo…" autocomplete="off"></div>
    </div>
    <div id="dupBox"></div>
    <div class="grid2">
      <div class="field"><label class="lbl" for="fList">Etapa / lista</label>
        <select id="fList" class="input" data-field="listId">${listOpts}</select></div>
      <div class="field"><label class="lbl" for="fDue">Prazo / vencimento</label>
        <div class="row-inline nowrap">
          <input id="fDue" type="date" class="input" data-field="dueDate" value="${esc(v.dueDate)}">
          <button type="button" class="btn sm" data-action="clear-due">Limpar</button>
        </div></div>
    </div>
    <div id="formStatus"></div>
    <div class="field">
      <div class="field-head"><span class="lbl">Etiquetas</span>
        <button type="button" class="link xs" data-action="toggle-new-label">+ Nova etiqueta</button></div>
      <div id="newLabelBox" class="newlabel" hidden>
        <input id="newLabelName" class="input sm" placeholder="Nome (ex.: GABINETE)">
        <div class="swatches" id="newLabelSwatches"></div>
        <button type="button" class="btn sm primary" data-action="create-label-inline">Criar</button>
      </div>
      <div id="formLabels" class="pills choose"></div>
    </div>
    <div class="field">
      <span class="lbl">Observações</span>
      <div class="editor">
        <div class="toolbar">
          <button type="button" data-cmd="bold" title="Negrito"><b>N</b></button>
          <button type="button" data-cmd="italic" title="Itálico"><i>I</i></button>
          <button type="button" data-cmd="underline" title="Sublinhado"><u>S</u></button>
          <span class="tb-sep"></span>
          <button type="button" data-cmd="justifyLeft" title="Alinhar à esquerda">⯇</button>
          <button type="button" data-cmd="justifyCenter" title="Centralizar">≡</button>
          <button type="button" data-cmd="justifyFull" title="Justificar">☰</button>
          <button type="button" data-cmd="insertUnorderedList" title="Lista">•</button>
          <button type="button" data-cmd="removeFormat" class="tb-right" title="Limpar formatação">Limpar</button>
        </div>
        <div id="notesEditor" class="rich" contenteditable="true" data-field="notes"
          data-placeholder="Obrigação determinada ao setor responsável, providências, contatos…"></div>
      </div>
    </div>`;
}

function openForm(mode, id, opts = {}) {
  if (drawer.open && drawer.mode === 'edit' && drawer.id !== id) commitEdit(true);
  const card = id ? getCard(id) : null;
  if (mode === 'edit' && !card) return;
  drawer.mode = mode; drawer.id = card ? card.id : null; drawer.dirty = false;
  drawer.linkTo = opts.linkTo || null;

  const src = card || opts.prefill || {};
  const v = {
    title: src.title || '', protocolo: src.protocolo || '', memorando: src.memorando || '', outros: src.outros || '',
    listId: (card && card.listId) || (firstActiveList() || {}).id, dueDate: (card && card.dueDate) || '',
    notes: (card && card.notes) || ''
  };
  drawer.labels = [...(src.labels || [])];

  $('#drawerTitle').textContent = mode === 'create' ? (drawer.linkTo ? 'Novo retorno do caso' : 'Novo expediente') : 'Editar expediente';
  $('#drawerSub').textContent = mode === 'create' ? 'Preencha e clique em Cadastrar' : 'As alterações são salvas automaticamente';
  $('#drawerBody').innerHTML = formHTML(v);
  $('#notesEditor').innerHTML = notesToHTML(v.notes);
  renderFormLabels();
  renderSwatches();
  updateFormStatus();
  updateDupBox();

  $('#drawerFoot').innerHTML = mode === 'create'
    ? `<span></span><div class="row-inline">
         <button class="btn ghost" data-action="close-drawer">Cancelar</button>
         <button class="btn primary" data-action="create-save">Cadastrar expediente</button></div>`
    : `<span id="saveState" class="save-state ok">Tudo salvo</span>
       <div class="row-inline"><button class="btn primary" data-action="finish-edit">Concluir edição</button></div>`;
  showDrawer();
  $('#drawerBody').scrollTop = 0;
  setTimeout(() => { const t = $('#fTitle'); if (t && mode === 'create') t.focus(); }, 150);
}

function readForm() {
  const val = f => { const el = $(`[data-field="${f}"]`, $('#drawerBody')); return el ? el.value.trim() : ''; };
  const ed = $('#notesEditor');
  const notesHTML = ed ? sanitizeHTML(ed.innerHTML) : '';
  return {
    title: val('title'), protocolo: val('protocolo'), memorando: val('memorando'), outros: val('outros'),
    listId: val('listId'), dueDate: val('dueDate'),
    notes: stripHTML(notesHTML) ? notesHTML : '',
    labels: [...drawer.labels]
  };
}

function renderFormLabels() {
  const box = $('#formLabels');
  if (!box) return;
  box.innerHTML = store.labels.map(l => {
    const on = drawer.labels.includes(l.id);
    const c = COLORS[l.color] || COLORS.slate;
    const style = on ? `background:${c.bg};color:${c.fg};border-color:${c.bd}` : '';
    return `<button type="button" class="lbl-pill pick ${on ? 'on' : ''}" style="${style}" data-action="toggle-label" data-id="${esc(l.id)}">${on ? '' : '+ '}${esc(l.name)}</button>`;
  }).join('') || '<span class="muted xs">Nenhuma etiqueta cadastrada.</span>';
}

function renderSwatches() {
  const box = $('#newLabelSwatches');
  if (!box) return;
  box.innerHTML = Object.entries(COLORS).map(([id, c]) =>
    `<button type="button" class="swatch ${ui.newLabelColor === id ? 'on' : ''}" style="background:${c.dot}" title="${c.name}" data-action="pick-color" data-color="${id}"></button>`).join('');
}

function updateFormStatus() {
  const box = $('#formStatus');
  if (!box) return;
  const dueDate = ($('#fDue') || {}).value || '';
  const listId = ($('#fList') || {}).value;
  box.innerHTML = statusBanner({ dueDate, listId, completed: isListDone(getList(listId)) });
}

function updateDupBox() {
  const box = $('#dupBox');
  if (!box) return;
  const v = readForm();
  const keys = refKeys([v.protocolo, v.memorando, v.outros].join(' '));
  if (!keys.length) { box.innerHTML = ''; return; }
  const self = drawer.id ? getCard(drawer.id) : null;
  const linkedCase = self && self.caseId ? self.caseId : (drawer.linkTo ? ((getCard(drawer.linkTo) || {}).caseId || drawer.linkTo) : null);
  const matches = liveCards().filter(c => {
    if (self && c.id === self.id) return false;
    if (drawer.linkTo && c.id === drawer.linkTo) return false;
    if (linkedCase && (c.caseId === linkedCase || c.id === linkedCase)) return false;
    return keysMatch(keys, cardRefKeys(c));
  }).slice(0, 5);
  if (!matches.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="dupbox">
    <div class="xs strong">Já existe expediente com este número:</div>
    ${matches.map(m => `<div class="dup-row">
      <span class="dup-t"><span class="muted xxs">${fmtDate(m.createdAt)}</span> ${esc(m.title)}</span>
      <button type="button" class="btn sm" data-action="link-to" data-id="${esc(m.id)}">${ICON.link} Vincular como retorno</button>
    </div>`).join('')}
  </div>`;
}

function setSaveState(kind, text) {
  const el = $('#saveState');
  if (!el) return;
  el.className = `save-state ${kind}`;
  el.textContent = text;
}

function scheduleAutosave() {
  if (drawer.mode !== 'edit') return;
  drawer.dirty = true;
  setSaveState('busy', '… salvando');
  clearTimeout(drawer.saveTimer);
  drawer.saveTimer = setTimeout(() => commitEdit(false), 800);
}

function commitEdit(final) {
  clearTimeout(drawer.saveTimer);
  if (drawer.mode !== 'edit' || !drawer.dirty) return true;
  const card = getCard(drawer.id);
  if (!card) return true;
  if (!canWrite()) return false;
  const v = readForm();
  if (!v.title) {
    setSaveState('warn', 'Informe o assunto para salvar');
    if (final) toast('O assunto estava vazio: essa alteração não foi salva.');
    return false;
  }
  Object.assign(card, { title: v.title, protocolo: v.protocolo, memorando: v.memorando, outros: v.outros, dueDate: v.dueDate, notes: v.notes, labels: v.labels });
  if (card.listId !== v.listId) setCardList(card, v.listId);
  touchCard(card);
  drawer.dirty = false;
  setSaveState('ok', `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
  renderStats(); renderWorkspace();
  return true;
}

function createFromForm() {
  if (!canWrite()) return;
  const v = readForm();
  if (!v.title) { toast('Informe o assunto do expediente.'); $('#fTitle').focus(); return; }
  const card = normalizeCard({
    id: newId('card'), title: v.title, protocolo: v.protocolo, memorando: v.memorando, outros: v.outros,
    listId: v.listId, dueDate: v.dueDate, notes: v.notes, labels: v.labels, completed: false,
    createdAt: nowISO()
  }, store);
  if (isListDone(getList(v.listId))) { card.completed = true; card.completedAt = nowISO(); }
  const isReturn = !!drawer.linkTo;
  if (drawer.linkTo) {
    const base = getCard(drawer.linkTo);
    if (base) {
      const caseId = base.caseId || base.id;
      if (!base.caseId) { base.caseId = caseId; touchCard(base); }
      card.caseId = caseId;
    }
  }
  store.cards.unshift(card);
  touchCard(card);
  closeDrawer(true);
  renderAll();
  toast(isReturn ? 'Retorno cadastrado e vinculado ao caso.' : 'Expediente cadastrado!');
}

/* ---------- 8. Modais (etiquetas, etapas) e confirmação ---------- */
function openModal(title, bodyHTML) {
  $('#modalRoot').innerHTML = `
    <div class="overlay" data-action="close-modal-bg">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="btn icon ghost" data-action="close-modal">✕</button></div>
        <div class="modal-body" id="modalBody">${bodyHTML}</div>
      </div>
    </div>`;
}
function closeModal() { $('#modalRoot').innerHTML = ''; ui.modal = null; }

function renderLabelsModal() {
  ui.modal = 'labels';
  const usage = id => liveCards().filter(c => (c.labels || []).includes(id)).length;
  openModal('Gerenciar etiquetas', `
    <div class="row-inline nowrap">
      <input id="mLabelName" class="input" placeholder="Nova etiqueta (ex.: JURÍDICO)">
      <button class="btn primary" data-action="create-label-modal">Criar</button>
    </div>
    <div class="swatches mt" id="newLabelSwatches"></div>
    <div class="mlist">
      ${store.labels.map(l => {
        const c = COLORS[l.color] || COLORS.slate;
        return `<div class="mrow">
          <span class="dot" style="background:${c.dot}"></span>
          <input class="input sm grow" value="${esc(l.name)}" data-change="rename-label" data-id="${esc(l.id)}">
          <select class="input sm" data-change="recolor-label" data-id="${esc(l.id)}">
            ${Object.entries(COLORS).map(([cid, cc]) => `<option value="${cid}" ${cid === l.color ? 'selected' : ''}>${cc.name}</option>`).join('')}
          </select>
          <span class="muted xs nowrap">${usage(l.id)} uso(s)</span>
          <button class="btn icon ghost sm danger" data-action="delete-label" data-id="${esc(l.id)}" title="Apagar etiqueta">${ICON.trash}</button>
        </div>`;
      }).join('')}
    </div>`);
  renderSwatches();
}

function renderListsModal() {
  ui.modal = 'lists';
  const count = id => liveCards().filter(c => c.listId === id).length;
  openModal('Gerenciar etapas / listas', `
    <div class="row-inline nowrap">
      <input id="mListName" class="input grow" placeholder="Nova etapa (ex.: Aguardando parecer)">
      <label class="chk"><input type="checkbox" id="mListDone"> Etapa de concluídos</label>
      <button class="btn primary" data-action="create-list">Adicionar</button>
    </div>
    <p class="muted xs mt">A ordem abaixo é a ordem de exibição quando agrupado por etapa.</p>
    <div class="mlist">
      ${store.lists.map((l, i) => `<div class="mrow">
        <div class="col-arrows">
          <button class="btn icon ghost xs" data-action="move-list-up" data-id="${esc(l.id)}" ${i === 0 ? 'disabled' : ''} title="Subir">${ICON.up}</button>
          <button class="btn icon ghost xs" data-action="move-list-down" data-id="${esc(l.id)}" ${i === store.lists.length - 1 ? 'disabled' : ''} title="Descer">${ICON.down}</button>
        </div>
        <input class="input sm grow" value="${esc(l.title)}" data-change="rename-list" data-id="${esc(l.id)}">
        <label class="chk xs"><input type="checkbox" ${l.isDone ? 'checked' : ''} data-change="list-done" data-id="${esc(l.id)}"> Concluídos</label>
        <span class="muted xs nowrap">${count(l.id)} exp.</span>
        <button class="btn icon ghost sm danger" data-action="delete-list" data-id="${esc(l.id)}" title="Excluir etapa">${ICON.trash}</button>
      </div>`).join('')}
    </div>`);
}

function createLabel(name) {
  const clean = (name || '').trim();
  if (!clean) return null;
  const exists = store.labels.find(l => l.name.toLowerCase() === clean.toLowerCase());
  if (exists) { toast('Já existe uma etiqueta com esse nome.'); return exists; }
  const lbl = { id: newId('TAG'), name: clean, color: ui.newLabelColor };
  store.labels.push(lbl);
  touchConfig();
  return lbl;
}

let confirmResolve = null;
function confirmDialog({ title, message, okText = 'Confirmar', danger = false }) {
  return new Promise(resolve => {
    confirmResolve = resolve;
    $('#confirmRoot').innerHTML = `
      <div class="overlay top">
        <div class="modal sm" role="alertdialog" aria-modal="true">
          <div class="modal-body">
            <h3 class="mb">${esc(title)}</h3>
            <p class="muted">${esc(message)}</p>
            <div class="row-inline end mt">
              <button class="btn ghost" data-action="confirm-no">Cancelar</button>
              <button class="btn ${danger ? 'danger-solid' : 'primary'}" data-action="confirm-yes">${esc(okText)}</button>
            </div>
          </div>
        </div>
      </div>`;
    setTimeout(() => { const b = $('[data-action="confirm-yes"]'); if (b) b.focus(); }, 30);
  });
}
function closeConfirm(result) {
  $('#confirmRoot').innerHTML = '';
  const r = confirmResolve; confirmResolve = null;
  if (r) r(result);
}

let toastTimer = null;
function toast(msg) {
  $('#toastText').textContent = msg;
  const t = $('#toast');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) { toast('Não foi possível copiar.'); ta.remove(); return; }
    ta.remove();
  }
  toast(`"${text}" copiado!`);
}

/* ---------- 9. Exportação, impressão, backup ---------- */
function backupFileName(suffix = '') {
  return `backup_expedientes_saude_${todayStr()}${suffix}.json`;
}

function exportJSON(suffix) {
  downloadFile(backupFileName(suffix), JSON.stringify(store, null, 2), 'application/json');
}

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

function exportRows() {
  const cards = ui.status === 'trash' ? trashCards() : visibleCards();
  return cards.map(c => {
    const st = cardStatus(c);
    return {
      'Situação': c.deletedAt ? 'Lixeira' : (c.completed ? 'Concluído' : 'Em aberto'),
      'Prazo': c.dueDate ? fmtDate(c.dueDate) : '',
      'Status do prazo': st.label,
      'Protocolo': c.protocolo || '',
      'Memorando': c.memorando || '',
      'Outros': c.outros || '',
      'Assunto': c.title || '',
      'Etiquetas': (c.labels || []).map(id => (getLabel(id) || { name: id }).name).join(', '),
      'Etapa': listTitle(c.listId),
      'Observações': stripHTML(c.notes),
      'Caso vinculado': caseMembers(c).length ? `Sim (${caseMembers(c).length + 1} expedientes)` : '',
      'Criado em': fmtDate(c.createdAt),
      'Concluído em': c.completedAt ? fmtDate(c.completedAt) : ''
    };
  });
}

async function exportXLSX() {
  const rows = exportRows();
  if (!rows.length) { toast('Nada para exportar com os filtros atuais.'); return; }
  try {
    if (!window.XLSX) await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    const ws = window.XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [12, 11, 20, 18, 16, 22, 60, 22, 26, 70, 18, 11, 12].map(wch => ({ wch }));
    ws['!autofilter'] = { ref: ws['!ref'] };
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Expedientes');
    window.XLSX.writeFile(wb, `expedientes_${todayStr()}.xlsx`);
  } catch (e) {
    // Sem internet para a biblioteca do Excel: gera CSV que o Excel abre normalmente
    const head = Object.keys(rows[0]);
    const cell = v => `"${String(v).replace(/"/g, '""')}"`;
    const csv = '﻿' + [head.map(cell).join(';'), ...rows.map(r => head.map(h => cell(r[h])).join(';'))].join('\r\n');
    downloadFile(`expedientes_${todayStr()}.csv`, csv, 'text/csv;charset=utf-8');
  }
  toast(`${rows.length} expediente(s) exportado(s) — conforme os filtros da tela.`);
}

function describeView() {
  const parts = [];
  const st = STAT_CARDS.find(s => s.key === ui.status);
  parts.push(ui.status === 'trash' ? 'Lixeira' : (st ? st.label : ''));
  if (ui.label !== 'all') parts.push(`Etiqueta: ${(getLabel(ui.label) || {}).name}`);
  if (ui.list !== 'all') parts.push(`Etapa: ${listTitle(ui.list)}`);
  if (ui.q) parts.push(`Busca: "${ui.q}"`);
  return parts.filter(Boolean).join(' · ');
}

function printView() {
  closeMenu();
  window.print();
}

async function importJSONFile(file) {
  if (!file || !canWrite()) return;
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (e) {
    toast('Arquivo inválido: não é um JSON.'); return;
  }
  if (!parsed || !Array.isArray(parsed.lists) || !Array.isArray(parsed.cards)) {
    toast('Este arquivo não é um backup de expedientes.'); return;
  }
  const incoming = normalizeStore(parsed);
  const current = store.cards.length;
  const ok = await confirmDialog({
    title: 'Importar backup?',
    message: `O arquivo tem ${incoming.cards.length} expediente(s). Ele vai SUBSTITUIR os ${current} expediente(s) atuais.` +
      (current ? ' Antes disso, uma cópia de segurança do estado atual será baixada automaticamente.' : ''),
    okText: 'Importar e substituir',
    danger: current > 0
  });
  if (!ok) return;
  if (current) exportJSON('_antes_da_importacao');
  const oldIds = store.cards.map(c => c.id);
  store = incoming;
  const newIds = new Set(store.cards.map(c => c.id));
  oldIds.filter(id => !newIds.has(id)).forEach(id => Sync.pending.deletes.add(id));
  store.cards.forEach(c => Sync.pending.cards.add(c.id));
  touchConfig();
  ui.status = 'active'; ui.label = 'all'; ui.list = 'all';
  closeDrawer(true);
  renderAll();
  toast(`Backup importado: ${store.cards.length} expediente(s).`);
}

/* ---------- 10. Menu e conta ---------- */
function toggleMenu() { $('#menu').hidden = !$('#menu').hidden; }
function closeMenu() { $('#menu').hidden = true; }

function renderAccount() {
  const box = $('#menuAccount');
  if (!CLOUD_CONFIGURED) {
    box.innerHTML = `<div class="menu-sep"></div><p class="muted xxs pad-s">Modo local: os dados ficam só neste navegador. Faça backups.</p>`;
    return;
  }
  box.innerHTML = Sync.user ? `<div class="menu-sep"></div>
    <p class="muted xxs pad-s">Conectado como<br><b>${esc(Sync.user.email || '')}</b></p>
    <button class="menu-item" data-action="refresh">Atualizar da nuvem</button>
    <button class="menu-item" data-action="logout">Sair</button>` : '';
}

/* ---------- 11. Ações (cliques delegados) ---------- */
const ACTIONS = {
  noop() {},
  new() { closeMenu(); if (canWrite()) openForm('create'); },
  'toggle-menu'() { toggleMenu(); },
  status(el) { ui.status = el.dataset.status; closeMenu(); renderStats(); renderWorkspace(); },
  'show-trash'() { ui.status = 'trash'; closeMenu(); renderStats(); renderWorkspace(); },
  'reset-filters'() {
    ui.status = 'active'; ui.label = 'all'; ui.list = 'all'; ui.q = '';
    $('#searchInput').value = '';
    renderAll();
  },
  sort(el) {
    const f = el.dataset.field;
    if (ui.sortField === f) ui.sortAsc = !ui.sortAsc; else { ui.sortField = f; ui.sortAsc = true; }
    saveUiPrefs(); renderWorkspace();
  },
  'toggle-group'(el) {
    ui.collapsed[`${ui.status}|${el.dataset.key}`] = el.dataset.collapsed !== '1';
    saveUiPrefs(); renderWorkspace();
  },
  'filter-label'(el) {
    ui.label = ui.label === el.dataset.id ? 'all' : el.dataset.id;
    if (ui.status === 'trash') ui.status = 'active';
    renderFilters(); renderStats(); renderWorkspace();
  },
  'filter-list'(el) {
    ui.list = ui.list === el.dataset.id ? 'all' : el.dataset.id;
    if (ui.status === 'trash') ui.status = 'active';
    renderFilters(); renderStats(); renderWorkspace();
  },
  view(el) { openView(el.dataset.id); },
  edit(el) { if (canWrite()) openForm('edit', el.dataset.id); },
  'finish-edit'() { if (commitEdit(true) !== false) openView(drawer.id); },
  'close-drawer'() { closeDrawer(); },
  'create-save'() { createFromForm(); },
  'new-return'(el) {
    if (!canWrite()) return;
    const base = getCard(el.dataset.id);
    if (!base) return;
    openForm('create', null, { linkTo: base.id, prefill: { title: base.title, protocolo: base.protocolo, memorando: base.memorando, outros: base.outros, labels: base.labels } });
  },
  'link-to'(el) {
    const target = getCard(el.dataset.id);
    if (!target) return;
    if (drawer.mode === 'create') {
      drawer.linkTo = target.id;
      const v = readForm();
      const notes = $('#notesEditor').innerHTML;
      openForm('create', null, { linkTo: target.id, prefill: { ...v, labels: drawer.labels } });
      $('#notesEditor').innerHTML = notes;
      drawer.dirty = true;
      toast('Vínculo adicionado: será cadastrado como retorno deste caso.');
    } else if (drawer.mode === 'edit') {
      const self = getCard(drawer.id);
      const caseId = target.caseId || self.caseId || target.id;
      if (!target.caseId) { target.caseId = caseId; touchCard(target); }
      if (self.caseId && self.caseId !== caseId) {
        liveCards().filter(c => c.caseId === self.caseId).forEach(c => { c.caseId = caseId; touchCard(c); });
      }
      self.caseId = caseId; touchCard(self);
      updateDupBox(); renderWorkspace();
      toast('Expedientes vinculados ao mesmo caso.');
    }
  },
  'unlink-draft'() {
    const v = readForm();
    const notes = $('#notesEditor').innerHTML;
    openForm('create', null, { prefill: { ...v, labels: drawer.labels } });
    $('#notesEditor').innerHTML = notes;
    drawer.dirty = true;
  },
  async unlink(el) {
    const card = getCard(el.dataset.id);
    if (!card || !canWrite()) return;
    const ok = await confirmDialog({ title: 'Desvincular do caso?', message: 'Este expediente deixará de aparecer no histórico dos demais (nada é apagado).', okText: 'Desvincular' });
    if (!ok) return;
    const others = caseMembers(card);
    card.caseId = null; touchCard(card);
    if (others.length === 1) { others[0].caseId = null; touchCard(others[0]); }
    openView(card.id); renderWorkspace();
  },
  'toggle-done'(el) {
    if (!canWrite()) return;
    const card = getCard(el.dataset.id);
    if (!card) return;
    toggleDone(card);
    touchCard(card);
    renderStats(); renderWorkspace();
    if (drawer.open && drawer.mode === 'view' && drawer.id === card.id) openView(card.id);
    toast(card.completed ? 'Concluído — está na seção "Concluídos" até ser reaberto.' : 'Expediente reaberto.');
  },
  async trash(el) {
    if (!canWrite()) return;
    const card = getCard(el.dataset.id);
    if (!card) return;
    const ok = await confirmDialog({ title: 'Mover para a lixeira?', message: `"${card.title}" poderá ser restaurado pela lixeira por ${TRASH_DAYS} dias.`, okText: 'Mover para a lixeira', danger: true });
    if (!ok) return;
    card.deletedAt = nowISO();
    touchCard(card);
    if (drawer.open && drawer.id === card.id) closeDrawer(true);
    renderAll();
    toast('Movido para a lixeira.');
  },
  restore(el) {
    if (!canWrite()) return;
    const card = getCard(el.dataset.id);
    if (!card) return;
    card.deletedAt = null;
    if (!getList(card.listId)) card.listId = firstActiveList().id;
    touchCard(card);
    renderAll();
    toast('Expediente restaurado.');
  },
  async purge(el) {
    if (!canWrite()) return;
    const card = getCard(el.dataset.id);
    if (!card) return;
    const ok = await confirmDialog({ title: 'Excluir definitivamente?', message: `"${card.title}" será apagado de vez. Isso não pode ser desfeito pelo sistema.`, okText: 'Excluir de vez', danger: true });
    if (!ok) return;
    hardDeleteCard(card.id);
    renderAll();
  },
  async 'empty-trash'() {
    if (!canWrite()) return;
    const n = trashCards().length;
    const ok = await confirmDialog({ title: 'Esvaziar a lixeira?', message: `${n} expediente(s) serão apagados de vez. Isso não pode ser desfeito pelo sistema.`, okText: 'Esvaziar', danger: true });
    if (!ok) return;
    trashCards().forEach(c => hardDeleteCard(c.id));
    renderAll();
  },
  copy(el) { copyText(el.dataset.text); },
  'clear-due'() { $('#fDue').value = ''; updateFormStatus(); scheduleAutosave(); drawer.dirty = true; },
  'toggle-label'(el) {
    const id = el.dataset.id;
    drawer.labels = drawer.labels.includes(id) ? drawer.labels.filter(x => x !== id) : [...drawer.labels, id];
    drawer.dirty = true;
    renderFormLabels(); scheduleAutosave();
  },
  'toggle-new-label'() { const b = $('#newLabelBox'); b.hidden = !b.hidden; if (!b.hidden) $('#newLabelName').focus(); },
  'pick-color'(el) { ui.newLabelColor = el.dataset.color; renderSwatches(); },
  'create-label-inline'() {
    if (!canWrite()) return;
    const lbl = createLabel($('#newLabelName').value);
    if (!lbl) return;
    if (!drawer.labels.includes(lbl.id)) drawer.labels.push(lbl.id);
    $('#newLabelName').value = '';
    drawer.dirty = true;
    renderFormLabels(); renderFilters(); scheduleAutosave();
  },
  'open-labels'() { closeMenu(); renderLabelsModal(); },
  'open-lists'() { closeMenu(); renderListsModal(); },
  'close-modal'() { closeModal(); },
  'close-modal-bg'(el, e) { if (e.target === el) closeModal(); },
  'create-label-modal'() {
    if (!canWrite()) return;
    const lbl = createLabel($('#mLabelName').value);
    if (lbl) { renderLabelsModal(); renderAll(); }
  },
  async 'delete-label'(el) {
    if (!canWrite()) return;
    const lbl = getLabel(el.dataset.id);
    if (!lbl) return;
    const ok = await confirmDialog({ title: 'Apagar etiqueta?', message: `A etiqueta "${lbl.name}" será removida do sistema e de todos os expedientes.`, okText: 'Apagar', danger: true });
    if (!ok) return;
    store.labels = store.labels.filter(l => l.id !== lbl.id);
    store.cards.forEach(c => {
      if ((c.labels || []).includes(lbl.id)) { c.labels = c.labels.filter(x => x !== lbl.id); touchCard(c); }
    });
    touchConfig();
    renderLabelsModal(); renderAll();
  },
  'create-list'() {
    if (!canWrite()) return;
    const title = $('#mListName').value.trim();
    if (!title) return;
    store.lists.push({ id: newId('list'), title, isDone: $('#mListDone').checked });
    touchConfig();
    renderListsModal(); renderAll();
  },
  'move-list-up'(el) { moveList(el.dataset.id, -1); },
  'move-list-down'(el) { moveList(el.dataset.id, 1); },
  async 'delete-list'(el) {
    if (!canWrite()) return;
    const list = getList(el.dataset.id);
    if (!list) return;
    if (store.lists.length <= 1) { toast('É necessário manter ao menos uma etapa.'); return; }
    const remaining = store.lists.filter(l => l.id !== list.id);
    // Destino: primeira etapa do mesmo tipo (aberta → aberta; concluída → concluída)
    const fallback = remaining.find(l => l.isDone === list.isDone) || remaining[0];
    const n = store.cards.filter(c => c.listId === list.id).length;
    const ok = await confirmDialog({
      title: 'Excluir etapa?',
      message: n ? `Os ${n} expediente(s) desta etapa serão movidos para "${fallback.title}".` : 'A etapa está vazia.',
      okText: 'Excluir etapa', danger: true
    });
    if (!ok) return;
    store.cards.forEach(c => { if (c.listId === list.id) { setCardList(c, fallback.id); touchCard(c); } });
    store.lists = remaining;
    touchConfig();
    renderListsModal(); renderAll();
  },
  'export-xlsx'() { closeMenu(); exportXLSX(); },
  'export-json'() { closeMenu(); exportJSON(); toast('Backup baixado.'); },
  'pick-import'() { $('#importInput').click(); },
  print() { printView(); },
  refresh() { closeMenu(); refreshFromCloud(false).then(() => toast('Atualizado.')); },
  async logout() {
    closeMenu();
    if (Sync.hasPending()) {
      const ok = await confirmDialog({ title: 'Há alterações não enviadas', message: 'Algumas alterações ainda não chegaram à nuvem e serão perdidas se você sair agora.', okText: 'Sair mesmo assim', danger: true });
      if (!ok) return;
    }
    Sync.clearLocal();
    await Sync.client.auth.signOut();
    location.reload();
  },
  'confirm-yes'() { closeConfirm(true); },
  'confirm-no'() { closeConfirm(false); }
};

function moveList(id, dir) {
  if (!canWrite()) return;
  const i = store.lists.findIndex(l => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= store.lists.length) return;
  [store.lists[i], store.lists[j]] = [store.lists[j], store.lists[i]];
  touchConfig();
  renderListsModal(); renderAll();
}

const CHANGES = {
  'move-list'(el) {
    if (!canWrite()) { renderWorkspace(); return; }
    const card = getCard(el.dataset.id);
    if (!card) return;
    setCardList(card, el.value);
    touchCard(card);
    renderStats(); renderWorkspace();
    toast('Etapa atualizada.');
  },
  'rename-label'(el) {
    const l = getLabel(el.dataset.id);
    const v = el.value.trim();
    if (!l || !v || !canWrite()) return;
    l.name = v; touchConfig(); renderAll();
  },
  'recolor-label'(el) {
    const l = getLabel(el.dataset.id);
    if (!l || !canWrite()) return;
    l.color = el.value; touchConfig(); renderLabelsModal(); renderAll();
  },
  'rename-list'(el) {
    const l = getList(el.dataset.id);
    const v = el.value.trim();
    if (!l || !v || !canWrite()) return;
    l.title = v; touchConfig(); renderAll();
  },
  'list-done'(el) {
    const l = getList(el.dataset.id);
    if (!l || !canWrite()) return;
    l.isDone = el.checked;
    store.cards.forEach(c => {
      if (c.listId !== l.id) return;
      c.completed = l.isDone;
      c.completedAt = l.isDone ? (c.completedAt || nowISO()) : null;
      touchCard(c);
    });
    touchConfig(); renderListsModal(); renderAll();
  }
};

/* ---------- 12. Eventos ---------- */
function bindEvents() {
  document.addEventListener('click', e => {
    const menu = $('#menu');
    if (!menu.hidden && !e.target.closest('.menu-wrap')) closeMenu();
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) fn(el, e);
  });

  document.addEventListener('change', e => {
    const el = e.target.closest('[data-change]');
    if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el, e);
  });

  // Botões da barra do editor (mousedown para não perder a seleção)
  document.addEventListener('mousedown', e => {
    const b = e.target.closest('[data-cmd]');
    if (!b) return;
    e.preventDefault();
    $('#notesEditor').focus();
    document.execCommand(b.dataset.cmd, false, null);
    if (drawer.mode === 'edit') scheduleAutosave(); else drawer.dirty = true;
  });

  // Formulário do painel
  const body = $('#drawerBody');
  const onFormInput = e => {
    if (drawer.mode !== 'edit' && drawer.mode !== 'create') return;
    const f = e.target.closest('[data-field]');
    if (!f) return;
    drawer.dirty = true;
    const field = f.dataset.field;
    if (field === 'dueDate' || field === 'listId') updateFormStatus();
    if (['protocolo', 'memorando', 'outros'].includes(field)) debouncedDup();
    scheduleAutosave();
  };
  body.addEventListener('input', onFormInput);
  body.addEventListener('change', onFormInput);
  body.addEventListener('paste', e => {
    if (e.target.closest('#notesEditor')) {
      e.preventDefault();
      const html = e.clipboardData.getData('text/html');
      const text = e.clipboardData.getData('text/plain');
      const clean = html ? sanitizeHTML(html) : esc(text).replace(/\r?\n/g, '<br>');
      document.execCommand('insertHTML', false, clean);
    }
  });
  body.addEventListener('keydown', e => {
    if (e.key === 'Enter' && drawer.mode === 'create' && e.target.matches('input')) { e.preventDefault(); createFromForm(); }
  });

  // Filtros do topo
  const debouncedSearch = debounce(() => { renderStats(); renderWorkspace(); }, 150);
  $('#searchInput').addEventListener('input', e => {
    ui.q = e.target.value;
    if (ui.status === 'trash') ui.status = 'active';
    debouncedSearch();
  });
  $('#groupBy').addEventListener('change', e => { ui.groupBy = e.target.value; saveUiPrefs(); renderWorkspace(); });
  $('#warningDays').addEventListener('change', e => {
    if (!canWrite()) return;
    store.settings.warningDays = clampWarning(e.target.value);
    e.target.value = store.settings.warningDays;
    touchConfig(); renderStats(); renderWorkspace();
    toast(`Alerta amarelo: ${store.settings.warningDays} dia(s) antes do vencimento.`);
  });
  $('#importInput').addEventListener('change', e => {
    closeMenu();
    const f = e.target.files[0];
    e.target.value = '';
    importJSONFile(f);
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('#confirmRoot').innerHTML) { closeConfirm(false); return; }
    if ($('#modalRoot').innerHTML) { closeModal(); return; }
    if (!$('#menu').hidden) { closeMenu(); return; }
    if (drawer.open) closeDrawer();
  });

  window.addEventListener('beforeprint', () => {
    ui.printing = true;
    $('#printHead').innerHTML = `<h1>Controle de Expedientes — Secretaria de Saúde</h1>
      <p>${esc(describeView())} · Emitido em ${fmtDateTime(nowISO())}</p>`;
    renderWorkspace();
  });
  window.addEventListener('afterprint', () => { ui.printing = false; renderWorkspace(); });

  window.addEventListener('beforeunload', e => {
    if (drawer.mode === 'edit' && drawer.dirty) commitEdit(true);
    if ((CLOUD && Sync.hasPending()) || (drawer.mode === 'create' && drawer.dirty)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  window.addEventListener('online', () => { Sync.flush(); renderSyncBadge(); });
  window.addEventListener('offline', renderSyncBadge);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (Sync.hasPending()) Sync.flush(); else refreshFromCloud(true);
    }
  });

  // Virada do dia: atualiza o semáforo e limpa lixeira antiga
  let lastDay = todayStr();
  setInterval(() => {
    if (todayStr() !== lastDay) {
      lastDay = todayStr();
      updateTodayLine();
      if (!Sync.readOnly) purgeOldTrash();
      renderAll();
    }
  }, 60000);
}
const debouncedDup = debounce(() => updateDupBox(), 300);

function updateTodayLine() { renderStats(); }

/* ---------- 13. Login (modo nuvem) ---------- */
let authMode = 'login';

function showAuth(mode, msg, isError) {
  authMode = mode;
  const scr = $('#authScreen');
  scr.hidden = false;
  document.body.classList.add('locked');
  const pw = $('#authPassword');
  $('#authFields').querySelectorAll('.lbl, input').forEach(el => { el.hidden = false; });
  pw.required = true;
  $('#authLinks').hidden = false;
  if (mode === 'login') {
    $('#authHint').textContent = 'Entre para acessar seus expedientes.';
    $('#authSubmit').textContent = 'Entrar';
    pw.autocomplete = 'current-password';
  } else if (mode === 'signup') {
    $('#authHint').textContent = 'Crie seu acesso (senha com no mínimo 8 caracteres).';
    $('#authSubmit').textContent = 'Criar acesso';
    pw.autocomplete = 'new-password';
  } else if (mode === 'forgot') {
    $('#authHint').textContent = 'Informe seu e-mail para receber o link de redefinição.';
    $('#authSubmit').textContent = 'Enviar link';
    pw.hidden = true; pw.required = false;
    pw.previousElementSibling.hidden = true;
  } else if (mode === 'recovery') {
    $('#authHint').textContent = 'Defina sua nova senha.';
    $('#authSubmit').textContent = 'Salvar nova senha';
    $('#authEmail').hidden = true; $('#authEmail').required = false;
    $('#authEmail').previousElementSibling.hidden = true;
    pw.autocomplete = 'new-password';
    $('#authLinks').hidden = true;
  }
  const m = $('#authMsg');
  m.hidden = !msg;
  m.textContent = msg || '';
  m.className = `auth-msg ${isError ? 'err' : 'ok'}`;
  $('#authLinks').querySelectorAll('[data-auth]').forEach(b => {
    b.textContent = b.dataset.auth === mode ? 'Voltar ao login' : (b.dataset.auth === 'signup' ? 'Criar acesso' : 'Esqueci a senha');
  });
}

function hideAuth() {
  $('#authScreen').hidden = true;
  document.body.classList.remove('locked');
}

function authErrorText(err) {
  const m = (err && err.message) || '';
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(m)) return 'Confirme o seu e-mail pelo link recebido antes de entrar.';
  if (/already registered|already exists/i.test(m)) return 'Este e-mail já tem acesso. Use "Entrar".';
  if (/signups not allowed|signup is disabled/i.test(m)) return 'Novos cadastros estão desativados.';
  if (/password/i.test(m)) return 'Senha inválida: use no mínimo 8 caracteres.';
  if (/fetch|network/i.test(m)) return 'Sem conexão com a internet.';
  return m || 'Não foi possível concluir. Tente novamente.';
}

function bindAuth() {
  $('#authLinks').addEventListener('click', e => {
    const b = e.target.closest('[data-auth]');
    if (!b) return;
    showAuth(authMode === b.dataset.auth ? 'login' : b.dataset.auth);
  });
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#authEmail').value.trim();
    const password = $('#authPassword').value;
    const btn = $('#authSubmit');
    btn.disabled = true;
    try {
      const redirectTo = location.origin + location.pathname;
      if (authMode === 'login') {
        const { data, error } = await Sync.client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        $('#authPassword').value = '';
        await startSession(data.user);
      } else if (authMode === 'signup') {
        const { data, error } = await Sync.client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        if (data.session) await startSession(data.user);
        else showAuth('login', 'Acesso criado. Confirme pelo link enviado ao seu e-mail e depois entre.', false);
      } else if (authMode === 'forgot') {
        const { error } = await Sync.client.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        showAuth('login', 'Se o e-mail estiver cadastrado, você receberá o link de redefinição.', false);
      } else if (authMode === 'recovery') {
        const { error } = await Sync.client.auth.updateUser({ password });
        if (error) throw error;
        $('#authPassword').value = '';
        hideAuth();
        toast('Senha alterada.');
      }
    } catch (err) {
      showAuth(authMode, authErrorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
}

async function startSession(user) {
  Sync.user = user;
  hideAuth();
  const localRaw = Sync.loadLocal();
  if (localRaw) { store = normalizeStore(localRaw); renderAll(); }
  try {
    const remote = await Sync.pull();
    const isNew = !remote.cfg && !remote.cards.length;
    if (isNew && !localRaw) {
      store = emptyStore();
      Sync.markConfig();
    } else {
      store = mergeCloud(remote, Sync.hasPending() ? localRaw : null);
      if (!remote.cfg) Sync.markConfig();
    }
    Sync.lastOk = new Date();
    Sync.error = null;
  } catch (err) {
    console.error(err);
    Sync.error = err;
    if (!localRaw) toast('Não foi possível carregar da nuvem. Verifique a conexão.');
  }
  Sync.saveLocal();
  purgeOldTrash();
  renderAccount();
  renderAll();
  if (Sync.hasPending()) Sync.flush();
}

/* ---------- 14. Inicialização ---------- */
async function init() {
  loadUiPrefs();
  updateTodayLine();
  bindEvents();

  if (!CLOUD_CONFIGURED) {
    const raw = Sync.loadLocal();
    store = raw ? normalizeStore(raw) : emptyStore();
    Sync.saveLocal();
    purgeOldTrash();
    renderAccount();
    renderAll();
    return;
  }

  if (!CLOUD) {
    // Configurado para nuvem, mas a biblioteca não carregou (sem internet?)
    Sync.readOnly = true;
    let raw = null;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(`${LS_DATA}:`) && !k.endsWith(':pending') && !k.endsWith(':local')) { raw = localStorage.getItem(k); break; }
    }
    store = raw ? normalizeStore(JSON.parse(raw)) : emptyStore();
    $('#banner').innerHTML = `<div class="alert">Sem conexão com a nuvem. Mostrando a última cópia salva neste navegador, <b>somente leitura</b>. Verifique a internet e recarregue a página.</div>`;
    renderAccount();
    renderAll();
    return;
  }

  Sync.client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  bindAuth();
  Sync.client.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY') showAuth('recovery');
  });
  const { data } = await Sync.client.auth.getSession();
  if (data && data.session) await startSession(data.session.user);
  else { renderSyncBadge(); showAuth('login'); }
}

init();
