// Agenda Online – avisos de novo pedido por e-mail.
// A página da cliente avisa este script, e ele manda um e-mail para a dona do salão.
// Cada dona cadastra o próprio e-mail pelo app (o script confere a conta dela no Firebase).

var FIREBASE_API_KEY = "AIzaSyAXW7ILkLKfpmuykaPPYnEOcyBOnZS4BdQ";

function doGet(e) { return tratar((e && e.parameter) || {}); }
function doPost(e) { return tratar((e && e.parameter) || {}); }

function tratar(p) {
  if (p.acao === "registrar") return registrar(p.token, true);
  if (p.acao === "desligar") return registrar(p.token, false);
  return avisar(p);
}

// confere a conta pelo token do Firebase e guarda (ou apaga) o e-mail da dona
function registrar(token, ligar) {
  var conta = contaDoToken(token);
  if (!conta) return resposta("conta inválida");
  var props = PropertiesService.getScriptProperties();
  if (ligar) { props.setProperty("u_" + conta.uid, conta.email); return resposta("ok " + conta.email); }
  props.deleteProperty("u_" + conta.uid);
  return resposta("desligado");
}

function contaDoToken(token) {
  if (!token) return null;
  var r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "post", contentType: "application/json", payload: JSON.stringify({ idToken: String(token) }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return null;
  var u = (JSON.parse(r.getContentText()).users || [])[0];
  return u && u.localId && u.email ? { uid: u.localId, email: u.email } : null;
}

// manda o e-mail do aviso para a dona do salão (uid)
function avisar(p) {
  var uid = String(p.uid || "");
  if (!/^[A-Za-z0-9]{10,64}$/.test(uid)) return resposta("salão inválido");
  var email = PropertiesService.getScriptProperties().getProperty("u_" + uid);
  if (!email) return resposta("salão sem aviso");

  // limite: no máximo 30 avisos por salão a cada 10 minutos
  var cache = CacheService.getScriptCache();
  var chave = "n_" + uid;
  var n = Number(cache.get(chave) || 0);
  if (n >= 30) return resposta("muitos avisos");
  cache.put(chave, String(n + 1), 600);

  var titulo = String(p.title || "Agenda").slice(0, 80);
  var texto = String(p.message || "Novo aviso da agenda").slice(0, 400);
  var click = String(p.click || "");
  if (/^https:\/\/[^\s]{1,300}$/.test(click)) texto += "\n\nAbrir a agenda: " + click;
  MailApp.sendEmail({ to: email, subject: titulo, body: texto, name: "Agenda Online" });
  return resposta("ok");
}

function resposta(t) {
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.TEXT);
}
