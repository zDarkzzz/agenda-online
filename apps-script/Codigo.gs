// Agenda Online – repassa os avisos de novo pedido para o ntfy.sh.
// O ntfy.sh não aceita mais avisos mandados direto de páginas da internet,
// então a página da cliente manda para este script e ele repassa ao ntfy.

function doGet(e) { return repassar((e && e.parameter) || {}); }
function doPost(e) { return repassar((e && e.parameter) || {}); }

function repassar(p) {
  var canal = String(p.canal || "");
  // só aceita canais criados pelo app (agenda-xxxxxxxx), para ninguém usar o script para outra coisa
  if (!/^agenda-[a-z0-9]{8,40}$/.test(canal)) return resposta("canal inválido");

  // limite: no máximo 30 avisos por canal a cada 10 minutos
  var cache = CacheService.getScriptCache();
  var chave = "n_" + canal;
  var n = Number(cache.get(chave) || 0);
  if (n >= 30) return resposta("muitos avisos");
  cache.put(chave, String(n + 1), 600);

  var aviso = {
    topic: canal,
    title: String(p.title || "Agenda").slice(0, 80),
    message: String(p.message || "Novo aviso da agenda").slice(0, 400),
    tags: ["nail_care"],
    priority: Math.min(5, Math.max(1, Number(p.priority) || 4))
  };
  var click = String(p.click || "");
  if (/^https:\/\/[^\s]{1,300}$/.test(click)) aviso.click = click;

  // a chave da conta do ntfy fica guardada em Configurações do projeto → Propriedades do script (NTFY_TOKEN)
  var token = PropertiesService.getScriptProperties().getProperty("NTFY_TOKEN");
  var opcoes = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(aviso),
    muteHttpExceptions: true
  };
  if (token) opcoes.headers = { Authorization: "Bearer " + token.trim() };
  var r = UrlFetchApp.fetch("https://ntfy.sh/", opcoes);
  return resposta(r.getResponseCode() === 200 ? "ok" : "ntfy respondeu " + r.getResponseCode());
}

function resposta(t) {
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.TEXT);
}

// Para testar dentro do editor: troque o canal abaixo pelo seu e toque em Executar.
function testar() {
  Logger.log(repassar({ canal: "agenda-myv6jykv8z8d", title: "Teste da agenda", message: "Teste pelo Apps Script" }).getContent());
}
