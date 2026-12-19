// Liga o app ao Firebase (agenda online).
// Com "?teste" no endereço, usa uma simulação guardada no próprio navegador, para testar sem internet.
import cfg from "./firebase-config.js";
export { AVISO_URL } from "./firebase-config.js";

const VERSAO = "10.12.2";
const BASE = `https://www.gstatic.com/firebasejs/${VERSAO}`;
export const modoTeste = new URLSearchParams(location.search).has("teste") || cfg.apiKey === "TESTE";

// Mensagens de erro em português
export function msgErro(e) {
  const c = (e && (e.code || e.message)) || "";
  if (c === "ocupado") return "Esse horário acabou de ser ocupado. Escolha outro.";
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "E-mail ou senha errados.";
  if (/email-already-in-use/.test(c)) return "Já existe uma conta com esse e-mail. Toque em Entrar.";
  if (/weak-password/.test(c)) return "A senha precisa ter pelo menos 6 letras ou números.";
  if (/invalid-email/.test(c)) return "Esse e-mail não parece certo.";
  if (/network|unavailable|offline/.test(c)) return "Sem internet agora. Tente de novo daqui a pouco.";
  if (/too-many-requests/.test(c)) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (/invalid-argument/.test(c)) return "Os dados não puderam ser gravados na nuvem.";
  if (/permission-denied|insufficient/.test(c)) return "Sem permissão. Confira as regras de segurança do Firebase.";
  return "Não deu certo. Tente de novo.";
}

async function criarFirebase() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${BASE}/firebase-app.js`),
    import(`${BASE}/firebase-auth.js`),
    import(`${BASE}/firebase-firestore.js`)
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() });
  return {
    aoMudarUsuario: cb => A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)),
    tokenConta: () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve("")),
    entrar: (email, senha) => A.signInWithEmailAndPassword(auth, email, senha),
    criarConta: (email, senha) => A.createUserWithEmailAndPassword(auth, email, senha),
    recuperarSenha: email => A.sendPasswordResetEmail(auth, email),
    sair: () => A.signOut(auth),
    publicar: (uid, dados) => F.setDoc(F.doc(db, "saloes", uid), dados),
    lerPublico: async uid => { const s = await F.getDoc(F.doc(db, "saloes", uid)); return s.exists() ? s.data() : null; },
    ouvirPedidos: (uid, cb) => F.onSnapshot(
      F.query(F.collection(db, "saloes", uid, "pedidos"), F.where("status", "==", "novo")),
      q => cb(q.docs.map(d => ({ id: d.id, ...d.data() }))),
      err => cb(null, err)),
    atualizarPedido: (uid, id, campos) => F.updateDoc(F.doc(db, "saloes", uid, "pedidos", id), campos),
    // horários já pedidos (ainda sem resposta): só dia, hora e duração, sem nome
    lerReservas: async (uid, desde) => {
      const q = await F.getDocs(F.query(F.collection(db, "saloes", uid, "reservas"), F.where("d", ">=", desde)));
      return q.docs.map(d => d.data());
    },
    // o pedido e a reserva do horário são gravados juntos: se o horário já tiver reserva, nada é gravado
    criarPedido: async (uid, p) => {
      const rRef = F.doc(db, "saloes", uid, "reservas", `${p.d}_${p.h}`);
      if ((await F.getDoc(rRef)).exists()) throw { code: "ocupado" };
      const b = F.writeBatch(db), pRef = F.doc(F.collection(db, "saloes", uid, "pedidos"));
      b.set(rRef, { d: p.d, h: p.h, dur: p.dur, criado: F.serverTimestamp() });
      b.set(pRef, { ...p, status: "novo", criado: F.serverTimestamp() });
      try { await b.commit(); }
      catch (e) { if ((await F.getDoc(rRef).catch(() => null))?.exists()) throw { code: "ocupado" }; throw e; }
      return { id: pRef.id };
    },
    // cópia de segurança completa, só a dona lê e grava (em partes, porque cada documento tem limite de tamanho)
    salvarCopia: async (uid, texto) => {
      const P = 700000, partes = [];
      for (let i = 0; i < texto.length || !partes.length; i += P) partes.push(texto.slice(i, i + P));
      const b = F.writeBatch(db);
      partes.forEach((s, i) => b.set(F.doc(db, "saloes", uid, "privado", "copia_" + i), { s }));
      b.set(F.doc(db, "saloes", uid, "privado", "copia"), { partes: partes.length, t: Date.now() });
      await b.commit();
    },
    lerCopia: async uid => {
      const m = await F.getDoc(F.doc(db, "saloes", uid, "privado", "copia"));
      if (!m.exists()) return null;
      const { partes, t } = m.data();
      const ps = await Promise.all(Array.from({ length: partes }, (_, i) => F.getDoc(F.doc(db, "saloes", uid, "privado", "copia_" + i))));
      return { texto: ps.map(x => (x.exists() ? x.data().s : "")).join(""), t };
    },
    // cancelamentos pedidos pela cliente (com o código do pedido) e lista de espera
    // a cliente consulta só o próprio pedido, pelo número (que só ela e a dona conhecem)
    statusPedido: async (uid, id) => { const d = await F.getDoc(F.doc(db, "saloes", uid, "pedidos", id)); return d.exists() ? d.data().status : null; },
    criarCanc: (uid, c) => F.addDoc(F.collection(db, "saloes", uid, "cancelamentos"), { ...c, criado: F.serverTimestamp() }),
    ouvirCanc: (uid, cb) => F.onSnapshot(F.collection(db, "saloes", uid, "cancelamentos"),
      q => cb(q.docs.map(d => ({ id: d.id, ...d.data() }))), err => cb(null, err)),
    apagarCanc: (uid, id) => F.deleteDoc(F.doc(db, "saloes", uid, "cancelamentos", id)).catch(() => {}),
    criarEspera: (uid, e) => F.addDoc(F.collection(db, "saloes", uid, "espera"), { ...e, criado: F.serverTimestamp() }),
    ouvirEspera: (uid, cb) => F.onSnapshot(F.collection(db, "saloes", uid, "espera"),
      q => cb(q.docs.map(d => ({ id: d.id, ...d.data() }))), err => cb(null, err)),
    apagarEspera: (uid, id) => F.deleteDoc(F.doc(db, "saloes", uid, "espera", id)).catch(() => {}),
    apagarReserva: (uid, d, h) => F.deleteDoc(F.doc(db, "saloes", uid, "reservas", `${d}_${h}`)).catch(() => {})
  };
}

// Simulação: imita o Firebase usando o armazenamento do navegador (só para testes)
function criarSimulacao() {
  const K = "nuvem-teste";
  const ler = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  const gravar = d => localStorage.setItem(K, JSON.stringify(d));
  const db = () => { const d = ler(); d.contas = d.contas || {}; d.saloes = d.saloes || {}; return d; };
  const erro = code => Promise.reject({ code });
  const ouvintes = [];
  const avisar = () => ouvintes.forEach(f => f());
  addEventListener("storage", e => { if (e.key === K) avisar(); });
  setInterval(avisar, 800);
  let usuarioCb = null;
  const atual = () => { const d = db(), e = d.sessao; return e && d.contas[e] ? { uid: d.contas[e].uid, email: e } : null; };
  return {
    aoMudarUsuario: cb => { usuarioCb = cb; setTimeout(() => cb(atual()), 0); },
    tokenConta: () => Promise.resolve(atual() ? "TESTE-" + atual().uid : ""),
    entrar: (email, senha) => { const d = db(), c = d.contas[email];
      if (!c || c.senha !== senha) return erro("auth/invalid-credential");
      d.sessao = email; gravar(d); usuarioCb && usuarioCb(atual()); return Promise.resolve(); },
    criarConta: (email, senha) => { const d = db();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro("auth/invalid-email");
      if (d.contas[email]) return erro("auth/email-already-in-use");
      if (String(senha).length < 6) return erro("auth/weak-password");
      d.contas[email] = { senha, uid: "u" + Math.random().toString(36).slice(2, 12) }; d.sessao = email; gravar(d);
      usuarioCb && usuarioCb(atual()); return Promise.resolve(); },
    recuperarSenha: () => Promise.resolve(),
    sair: () => { const d = db(); delete d.sessao; gravar(d); usuarioCb && usuarioCb(null); return Promise.resolve(); },
    publicar: (uid, dados) => { const temListaDentro = v => Array.isArray(v) ? v.some(x => Array.isArray(x) || temListaDentro(x)) : (v && typeof v === "object" ? Object.values(v).some(temListaDentro) : false);
      if (temListaDentro(dados)) return erro("invalid-argument");
      const d = db(); d.saloes[uid] = d.saloes[uid] || { pedidos: {} }; d.saloes[uid].publico = JSON.parse(JSON.stringify(dados)); gravar(d); return Promise.resolve(); },
    lerPublico: uid => Promise.resolve((db().saloes[uid] || {}).publico || null),
    ouvirPedidos: (uid, cb) => { let ult = "";
      const f = () => { const l = Object.entries(((db().saloes[uid] || {}).pedidos) || {}).filter(([, p]) => p.status === "novo").map(([id, p]) => ({ id, ...p }));
        const s = JSON.stringify(l); if (s !== ult) { ult = s; cb(l); } };
      ouvintes.push(f); f(); },
    atualizarPedido: (uid, id, campos) => { const d = db(); Object.assign(d.saloes[uid].pedidos[id], campos); gravar(d); avisar(); return Promise.resolve(); },
    lerReservas: (uid, desde) => Promise.resolve(Object.values(((db().saloes[uid] || {}).reservas) || {}).filter(r => r.d >= desde)),
    statusPedido: (uid, id) => Promise.resolve((((db().saloes[uid] || {}).pedidos || {})[id] || {}).status || null),
    criarCanc: (uid, c) => { const d = db(); if (!d.saloes[uid]) return erro("permission-denied");
      const id = "x" + Math.random().toString(36).slice(2, 10); (d.saloes[uid].canc = d.saloes[uid].canc || {})[id] = { ...c }; gravar(d); avisar(); return Promise.resolve({ id }); },
    ouvirCanc: (uid, cb) => { let ult = ""; const f = () => { const l = Object.entries(((db().saloes[uid] || {}).canc) || {}).map(([id, c]) => ({ id, ...c }));
        const s = JSON.stringify(l); if (s !== ult) { ult = s; cb(l); } }; ouvintes.push(f); f(); },
    apagarCanc: (uid, id) => { const d = db(); if (d.saloes[uid] && d.saloes[uid].canc) delete d.saloes[uid].canc[id]; gravar(d); return Promise.resolve(); },
    criarEspera: (uid, e) => { const d = db(); if (!d.saloes[uid]) return erro("permission-denied");
      const id = "e" + Math.random().toString(36).slice(2, 10); (d.saloes[uid].espera = d.saloes[uid].espera || {})[id] = { ...e, criado: { seconds: Math.floor(Date.now() / 1000) } }; gravar(d); avisar(); return Promise.resolve({ id }); },
    ouvirEspera: (uid, cb) => { let ult = ""; const f = () => { const l = Object.entries(((db().saloes[uid] || {}).espera) || {}).map(([id, c]) => ({ id, ...c }));
        const s = JSON.stringify(l); if (s !== ult) { ult = s; cb(l); } }; ouvintes.push(f); f(); },
    apagarEspera: (uid, id) => { const d = db(); if (d.saloes[uid] && d.saloes[uid].espera) delete d.saloes[uid].espera[id]; gravar(d); return Promise.resolve(); },
    salvarCopia: (uid, texto) => { const d = db(); d.saloes[uid] = d.saloes[uid] || { pedidos: {} }; d.saloes[uid].copia = { texto, t: Date.now() }; gravar(d); return Promise.resolve(); },
    lerCopia: uid => Promise.resolve((db().saloes[uid] || {}).copia || null),
    apagarReserva: (uid, dd, hh) => { const d = db(); if (d.saloes[uid] && d.saloes[uid].reservas) delete d.saloes[uid].reservas[`${dd}_${hh}`]; gravar(d); return Promise.resolve(); },
    criarPedido: (uid, p) => { const d = db(); if (!d.saloes[uid]) return erro("permission-denied");
      d.saloes[uid].reservas = d.saloes[uid].reservas || {};
      if (d.saloes[uid].reservas[`${p.d}_${p.h}`]) return erro("ocupado");
      d.saloes[uid].reservas[`${p.d}_${p.h}`] = { d: p.d, h: p.h, dur: p.dur };
      const id = "p" + Math.random().toString(36).slice(2, 10);
      d.saloes[uid].pedidos = d.saloes[uid].pedidos || {};
      d.saloes[uid].pedidos[id] = { ...p, status: "novo", criado: { seconds: Math.floor(Date.now() / 1000) } };
      gravar(d); avisar(); return Promise.resolve({ id }); }
  };
}

let api = null, falhou = false;
try {
  if (modoTeste) api = criarSimulacao();
  else if (cfg.apiKey) api = await criarFirebase();
} catch (e) { falhou = true; api = null; }

export const configurado = !!api;
export const semConexao = falhou;
export default api;
