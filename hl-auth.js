// Historical Legacy: progetto Firebase e accesso (Authentication). Lo usano tutte le pagine;
// hl-firebase.js ci aggiunge l'archivio delle richieste (Firestore), che serve solo alle pagine delle richieste.
// In locale (localhost o 127.0.0.1) usa gli emulatori di Firebase con un progetto di prova, mai quello vero.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

// Configurazione del progetto Firebase dell'associazione (Settings › General › Your apps › Sito Historical Legacy).
const CONFIG = {
  apiKey: 'AIzaSyCXRLJKEO-OFoYEevSYsUdZVFqm2nDTp3c',
  authDomain: 'historical-legacy.firebaseapp.com',
  projectId: 'historical-legacy',
  appId: '1:1093763450362:web:6d3ccd931ab62e29f15043'
};

export const LOCALE = ['localhost', '127.0.0.1'].includes(location.hostname);
export const ATTIVO = LOCALE || !!CONFIG.apiKey;
export const app = ATTIVO ? initializeApp(LOCALE ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-historical-legacy', appId: 'demo' } : CONFIG) : null;
export const auth = app ? getAuth(app) : null;
if (LOCALE && auth) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
if (auth) auth.languageCode = 'it';
