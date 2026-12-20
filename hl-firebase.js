// Historical Legacy: accesso (Firebase Authentication) e archivio delle richieste (Cloud Firestore).
// Usato da modulo.html, area.html e direttivo.html. Progetto e accesso stanno in hl-auth.js. Istruzioni: firebase/FIREBASE.md.
import { app, auth, ATTIVO, LOCALE } from './hl-auth.js';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, sendEmailVerification,
  updateProfile, signOut
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, connectFirestoreEmulator, collection, addDoc, doc, getDoc, getDocs, updateDoc, query, where, orderBy,
  serverTimestamp, Timestamp, arrayUnion
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

export { auth, ATTIVO };
// App web di Google Apps Script (invio_richieste/Codice.gs): email delle richieste e avvisi di cambio stato
export const INVIO = 'https://script.google.com/macros/s/AKfycbyaWeCREZf9Oyoek1Od5p3SfWwM77fyj4w52jSc8gLSI_qNPIq2YEdxbfch8z-xlW6D/exec';
/* chiede allo script di avvisare per email chi ha fatto la richiesta (lo script controlla che io sia del Direttivo) */
export async function avvisaRichiedente(id) {
  const r = await fetch(INVIO, { method: 'POST', body: JSON.stringify({ tipo: 'stato', codice: id, idToken: await auth.currentUser.getIdToken() }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.errore || 'errore');
  return j.a;
}
export const db = app ? getFirestore(app) : null;
if (LOCALE && db) connectFirestoreEmulator(db, '127.0.0.1', 8080);

/* stati della richiesta, nell'ordine in cui di solito si susseguono */
export const STATI = [
  { k: 'ricevuta', t: 'Richiesta ricevuta', d: 'La richiesta è arrivata all\u2019Associazione.' },
  { k: 'valutazione', t: 'In valutazione', d: 'Il Direttivo sta esaminando la richiesta e gli archivi da cui partire.' },
  { k: 'esito', t: 'Esito comunicato', d: 'Vi abbiamo comunicato la fattibilità e la previsione di scoperta genealogica.' },
  { k: 'versamento', t: 'Contributo versato', d: 'Contributo associativo e quota ricevuti: siete soci e il lavoro può cominciare.' },
  { k: 'lavorazione', t: 'Ricerca e libro in corso', d: 'Stiamo cercando negli archivi e preparando il Libro di Famiglia.' },
  { k: 'consegnato', t: 'Consegnato', d: 'Il Libro di Famiglia e l\u2019accesso alla vostra Famiglia nell\u2019App sono pronti.' }
];
export const CHIUSI = [
  { k: 'non_fattibile', t: 'Non fattibile', d: 'Dopo la valutazione la ricerca non risulta fattibile: nessun contributo è dovuto.' },
  { k: 'annullata', t: 'Annullata', d: 'La richiesta è stata ritirata o annullata.' }
];
export const stato = k => STATI.concat(CHIUSI).find(s => s.k === k) || { k, t: k, d: '' };

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const data = t => { const d = t?.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
export const codice = id => String(id || '').slice(0, 6).toUpperCase();

/* ---------- archivio ---------- */
export async function creaRichiesta(u, r) {
  const ora = Timestamp.now();
  const ref = await addDoc(collection(db, 'richieste'), {
    uid: u.uid, email: u.email, nome: r.nome, telefono: r.telefono, creata: serverTimestamp(), aggiornata: serverTimestamp(),
    stato: 'ricevuta', invio: 'in corso', partenza: r.partenza, contributo: r.contributo,
    sezioni: r.sezioni, allegati: r.allegati, eventi: [{ stato: 'ricevuta', data: ora, nota: '' }]
  });
  return ref.id;
}
export const segnaInvio = (id, esito) => updateDoc(doc(db, 'richieste', id), { invio: esito });
export async function mieRichieste(u) {
  const s = await getDocs(query(collection(db, 'richieste'), where('uid', '==', u.uid)));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.creata?.toMillis?.() || 0) - (a.creata?.toMillis?.() || 0));
}
export async function eDirettivo(u) {
  if (!u?.email) return false;
  try { return (await getDoc(doc(db, 'direttivo', u.email.toLowerCase()))).exists(); } catch (e) { return false; }
}
export async function tutteRichieste() {
  const s = await getDocs(query(collection(db, 'richieste'), orderBy('creata', 'desc')));
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}
export const cambiaStato = (id, nuovo, nota, chi) => updateDoc(doc(db, 'richieste', id), {
  stato: nuovo, aggiornata: serverTimestamp(), eventi: arrayUnion({ stato: nuovo, data: Timestamp.now(), nota: nota || '', da: chi })
});

/* ---------- accesso ---------- */
const ERR = {
  'auth/invalid-email': 'L\u2019indirizzo email non è valido.',
  'auth/missing-password': 'Scrivete la password.',
  'auth/invalid-credential': 'Email o password non corrette.',
  'auth/wrong-password': 'Email o password non corrette.',
  'auth/user-not-found': 'Non c\u2019è un account con questa email: create un account.',
  'auth/email-already-in-use': 'Esiste già un account con questa email: accedete, oppure usate «Password dimenticata».',
  'auth/weak-password': 'La password deve avere almeno 8 caratteri.',
  'auth/too-many-requests': 'Troppi tentativi: riprovate tra qualche minuto.',
  'auth/network-request-failed': 'Connessione assente: riprovate.',
  'auth/popup-closed-by-user': 'La finestra di Google è stata chiusa prima di finire.',
  'auth/cancelled-popup-request': 'La finestra di Google è stata chiusa prima di finire.',
  'auth/popup-blocked': 'Il browser ha bloccato la finestra di Google: consentite le finestre pop-up per questo sito e riprovate, oppure entrate con email e password.',
  'auth/operation-not-supported-in-this-environment': 'Qui l\u2019accesso con Google non è possibile (succede nei browser interni di app come Facebook o Instagram): aprite il sito con Chrome o Safari, oppure entrate con email e password.',
  'auth/account-exists-with-different-credential': 'Questa email è già registrata con un altro metodo: accedete con email e password.'
};
const errore = e => ERR[e?.code] || 'Qualcosa non ha funzionato (' + (e?.code || e?.message || e) + ').';

export const esci = () => signOut(auth);

/* «Appena entrato»: segnato prima di ogni accesso dal riquadro (Firebase avvisa la pagina prima che l'accesso finisca),
   tolto se l'accesso non riesce. Le pagine lo leggono una volta sola, per esempio per portare il Direttivo alla sua pagina. */
const ORA = 'hl-accesso-ora';
const segna = v => { try { v ? sessionStorage.setItem(ORA, String(Date.now())) : sessionStorage.removeItem(ORA); } catch (e) { } };
export function appenaEntrato() {
  let t = 0; try { t = +sessionStorage.getItem(ORA) || 0; sessionStorage.removeItem(ORA); } catch (e) { }
  return t > 0 && Date.now() - t < 10 * 60 * 1000;
}
export const quandoCambia = f => auth ? onAuthStateChanged(auth, f) : f(null);

const CSS = `
.acc{max-width:520px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:clamp(20px,4vw,32px)}
.acc h2{font-size:clamp(28px,3.4vw,36px);margin:0 0 6px}
.acc>p{color:var(--mut);font-size:16px;margin:0 0 18px}
.acc .tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--sage);border-radius:999px;padding:4px;margin:0 0 18px}
.acc .tabs button{min-height:44px;border:0;border-radius:999px;background:none;color:var(--ink);font:15.5px 'Source Serif 4',serif;cursor:pointer}
.acc .tabs button[aria-selected=true]{background:var(--card);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.acc .g{width:100%;display:flex;align-items:center;justify-content:center;gap:12px;min-height:50px;border:1px solid var(--line);border-radius:999px;background:#fff;color:#1f1f1f;font:600 16px 'Source Serif 4',serif;cursor:pointer}
.acc .g svg{width:20px;height:20px}
.acc .or{display:flex;align-items:center;gap:12px;color:var(--mut);font-size:14px;margin:16px 0}
.acc .or::before,.acc .or::after{content:"";flex:1;border-top:1px solid var(--line)}
.acc form{display:grid;gap:12px}
.acc label{display:flex;flex-direction:column;gap:5px;font-size:15.5px}
.acc input{width:100%;min-height:46px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--field,var(--bg));color:var(--ink);font:16px 'Source Serif 4',serif}
.acc input:focus{outline:2px solid var(--g);border-color:var(--g)}
.acc .p{min-height:50px;border:2px solid var(--g);border-radius:999px;background:var(--g);color:var(--bg);font:600 16px 'Source Serif 4',serif;cursor:pointer}
.acc .p:disabled{opacity:.55}
.acc .l{background:none;border:0;padding:8px 0;color:var(--g);font:15px 'Source Serif 4',serif;text-decoration:underline;cursor:pointer;justify-self:start}
.acc .m{font-size:15px;margin:12px 0 0;min-height:1.2em}
.acc .m.e{color:var(--err,#A3321F)}
.acc .nota{font-size:14px;color:var(--mut);margin:16px 0 0}
.utente{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;font-size:15px;color:var(--mut)}
.utente b{color:var(--ink);font-weight:600;overflow-wrap:anywhere}
.utente a,.utente button{color:var(--g);background:none;border:0;padding:6px 0;font:15px 'Source Serif 4',serif;text-decoration:underline;cursor:pointer}
`;
let stile = false;
const css = () => { if (!stile) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); stile = true; } };
const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

/* Riquadro di accesso: Google, oppure email e password (accedi, crea account, password dimenticata). */
export function riquadroAccesso(el, titolo, testo) {
  css();
  if (!auth) { el.innerHTML = `<div class="acc"><h2>${esc(titolo)}</h2><p>L\u2019accesso non è ancora attivo. Per ora scriveteci a <a href="mailto:family.historicallegacy@gmail.com">family.historicallegacy@gmail.com</a>.</p></div>`; return; }
  let modo = 'accedi';
  const draw = () => {
    el.innerHTML = `<div class="acc"><h2>${esc(titolo)}</h2><p>${testo}</p>
    <div class="tabs" role="tablist"><button type="button" role="tab" data-m="accedi" aria-selected="${modo === 'accedi'}">Accedi</button><button type="button" role="tab" data-m="crea" aria-selected="${modo === 'crea'}">Crea un account</button></div>
    <button type="button" class="g" id="acc_google">${G}Continua con Google</button>
    <div class="or">oppure con email e password</div>
    <form id="acc_f" novalidate>
     ${modo === 'crea' ? '<label>Nome e cognome<input type="text" id="acc_nome" autocomplete="name" required></label>' : ''}
     <label>Email<input type="email" id="acc_email" autocomplete="email" required></label>
     <label>Password${modo === 'crea' ? ' (almeno 8 caratteri)' : ''}<input type="password" id="acc_pw" autocomplete="${modo === 'crea' ? 'new-password' : 'current-password'}" minlength="${modo === 'crea' ? 8 : 1}" required></label>
     <button class="p" id="acc_go">${modo === 'crea' ? 'Crea l\u2019account' : 'Accedi'}</button>
     ${modo === 'accedi' ? '<button type="button" class="l" id="acc_reset">Password dimenticata?</button>' : ''}
    </form>
    <p class="m" id="acc_m" role="status" aria-live="polite"></p>
    <p class="nota">Il nome utente è il vostro indirizzo email. Con l\u2019account ritrovate le vostre richieste e ne seguite l\u2019andamento.</p></div>`;
    const m = (t, e) => { const x = el.querySelector('#acc_m'); x.textContent = t; x.className = 'm' + (e ? ' e' : ''); };
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { modo = b.dataset.m; draw(); });
    el.querySelector('#acc_google').onclick = async () => {
      m('');
      segna(1);
      try { await signInWithPopup(auth, new GoogleAuthProvider()); }
      catch (e) {
        segna(0); m(errore(e), 1);
      }
    };
    const reset = el.querySelector('#acc_reset');
    if (reset) reset.onclick = async () => {
      const email = el.querySelector('#acc_email').value.trim();
      if (!email) { m('Scrivete prima la vostra email qui sopra.', 1); return; }
      try { await sendPasswordResetEmail(auth, email); m('Se esiste un account con questa email, vi abbiamo mandato il link per scegliere una nuova password.'); }
      catch (e) { m(errore(e), 1); }
    };
    el.querySelector('#acc_f').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target; if (!f.reportValidity()) return;
      const email = f.querySelector('#acc_email').value.trim(), pw = f.querySelector('#acc_pw').value;
      const btn = f.querySelector('#acc_go'); btn.disabled = true; m('');
      segna(1);
      try {
        if (modo === 'crea') {
          const c = await createUserWithEmailAndPassword(auth, email, pw);
          await updateProfile(c.user, { displayName: f.querySelector('#acc_nome').value.trim() });
          await sendEmailVerification(c.user);
        } else await signInWithEmailAndPassword(auth, email, pw);
      } catch (e) { segna(0); m(errore(e), 1); btn.disabled = false; }
    };
  };
  draw();
}

/* Riquadro per chi si è registrato con email e non l'ha ancora confermata. */
export function riquadroConferma(el, u, pronto) {
  css();
  el.innerHTML = `<div class="acc"><h2>Confermate la vostra email</h2><p>Vi abbiamo mandato un messaggio a <b>${esc(u.email)}</b>: aprite il link che contiene (guardate anche nello spam), poi tornate qui e premete il pulsante.</p>
  <form id="cf"><button class="p" id="cf_ok">Ho confermato l\u2019email</button><button type="button" class="l" id="cf_re">Rimanda il messaggio</button><button type="button" class="l" id="cf_out">Esci e usa un altro account</button></form><p class="m" id="cf_m" role="status" aria-live="polite"></p></div>`;
  const m = (t, e) => { const x = el.querySelector('#cf_m'); x.textContent = t; x.className = 'm' + (e ? ' e' : ''); };
  el.querySelector('#cf').onsubmit = async ev => {
    ev.preventDefault();
    await u.reload();
    if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); segna(1); pronto(auth.currentUser); }
    else m('L\u2019email non risulta ancora confermata. Aprite il link nel messaggio e riprovate.', 1);
  };
  el.querySelector('#cf_re').onclick = async () => { try { await sendEmailVerification(u); m('Messaggio rimandato.'); } catch (e) { m(errore(e), 1); } };
  el.querySelector('#cf_out').onclick = () => esci();
}

/* Barra con l'utente collegato. */
export function barraUtente(el, u, extra = '') {
  css();
  el.innerHTML = `<span>Accesso come <b>${esc(u.displayName || u.email)}</b></span>${extra}<button type="button" id="u_esci">Esci</button>`;
  el.querySelector('#u_esci').onclick = () => esci();
}
