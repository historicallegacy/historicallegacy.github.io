// Historical Legacy: pulsante tondo con le iniziali dell'utente nella barra in alto (solo dopo l'accesso).
// Il sottomenù porta all'area personale, alla pagina del Direttivo (per chi ne fa parte) ed esce.
// Ogni pagina ha nella barra un <div id="hl-utente" hidden></div> e carica questo file come modulo.
import { auth, ATTIVO } from './hl-auth.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const CSS = `
.hlu{position:relative;flex:none}
.hlu[hidden]{display:none}
.hlu-b{width:42px;height:42px;padding:0;border-radius:50%;border:2px solid var(--g);background:var(--g);color:var(--bg);font:600 15px/1 'Source Serif 4',Georgia,serif;letter-spacing:.02em;cursor:pointer;display:grid;place-items:center}
.hlu-b:hover{filter:brightness(1.08)}
.hlu-b[aria-expanded=true]{box-shadow:0 0 0 4px color-mix(in srgb,var(--g) 25%,transparent)}
.hlu-m{position:absolute;right:0;top:calc(100% + 8px);z-index:20;min-width:240px;max-width:min(320px,calc(100vw - 24px));background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px;box-shadow:0 14px 30px -12px rgba(0,0,0,.35)}
.hlu-m[hidden]{display:none}
.hlu-h{padding:8px 12px 10px;border-bottom:1px solid var(--line);margin-bottom:4px}
.hlu-h b{display:block;font:600 16px/1.25 'Source Serif 4',Georgia,serif;color:var(--ink);overflow-wrap:anywhere}
.hlu-h span{display:block;font-size:14px;color:var(--mut,var(--ink));overflow-wrap:anywhere}
.hlu-m a,.hlu-m button{display:flex;align-items:center;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:8px;background:none;color:var(--ink);font:15.5px 'Source Serif 4',Georgia,serif;text-decoration:none;text-align:left;cursor:pointer}
.hlu-m a:hover,.hlu-m a:focus-visible,.hlu-m button:hover,.hlu-m button:focus-visible{background:var(--sage,rgba(0,0,0,.06))}
.hlu-m a[hidden]{display:none}
`;

/* «Luigi Andrisani» → LA; senza nome: dall'email, «family.historicallegacy@…» → FH */
export function iniziali(u) {
  const base = (u.displayName || '').trim() || (u.email || '').split('@')[0];
  const parti = base.split(/[\s._\-]+/).filter(Boolean);
  const s = parti.length > 1 ? parti[0][0] + parti[parti.length - 1][0] : (parti[0] || '?').slice(0, 2);
  return s.toUpperCase();
}

function monta(el) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el.classList.add('hlu');
  el.innerHTML = `<button type="button" class="hlu-b" id="hlu-b" aria-haspopup="true" aria-expanded="false" aria-controls="hlu-m"></button>
  <div class="hlu-m" id="hlu-m" hidden><div class="hlu-h"><b id="hlu-n"></b><span id="hlu-e"></span></div>
  <a href="area.html">Area personale</a><a href="direttivo.html" id="hlu-d" hidden>Pagina del Direttivo</a><button type="button" id="hlu-x">Esci</button></div>`;
  const b = el.querySelector('#hlu-b'), m = el.querySelector('#hlu-m');
  const apri = v => { m.hidden = !v; b.setAttribute('aria-expanded', String(v)); if (v) m.querySelector('a').focus({ preventScroll: true }); };
  b.addEventListener('click', () => apri(m.hidden));
  document.addEventListener('click', e => { if (!m.hidden && !el.contains(e.target)) apri(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { apri(false); b.focus({ preventScroll: true }); } });
  el.querySelector('#hlu-x').addEventListener('click', () => { apri(false); signOut(auth); });
  let ultimo = '';
  onAuthStateChanged(auth, u => {
    el.hidden = !u;
    document.documentElement.classList.toggle('hl-collegato', !!u);
    apri(false);
    if (!u) { ultimo = ''; return; }
    const nome = u.displayName || u.email;
    b.textContent = iniziali(u);
    b.setAttribute('aria-label', `Account di ${nome}: apri il menù`);
    b.title = nome;
    el.querySelector('#hlu-n').textContent = u.displayName || 'Il vostro account';
    el.querySelector('#hlu-e').textContent = u.email || '';
    const d = el.querySelector('#hlu-d');
    if (ultimo !== u.uid) {
      ultimo = u.uid; d.hidden = true;
      // la pagina del Direttivo compare solo per chi è nell'elenco: si controlla nell'archivio, caricato solo ora
      if (u.emailVerified) import('./hl-firebase.js').then(f => f.eDirettivo(u)).then(ok => { if (ultimo === u.uid) d.hidden = !ok; }).catch(() => {});
    }
  });
}

const el = document.getElementById('hl-utente');
if (el && ATTIVO) monta(el);
