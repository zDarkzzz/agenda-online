// Agenda online da manicure: login, publicar os horários e receber os pedidos das clientes.
import nuvem, { configurado, modoTeste, semConexao, msgErro } from "./nuvem.js";

const A = window.agendaAPI;
const $ = id => document.getElementById(id);
const esc = A.esc;
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
let esperas = [], cancFeitos = new Set(), pedidosProntos = false, cancPend = [];
let pendente = false, copiaNuvem = null, copiaErro = "", copiaPronta = false, timerCp = null;
let user = null, pedidos = [], feitos = [], ultPub = null, erroPub = "", timer = null, aviso = "";

const zap = (tel, msg) => { const t = String(tel || "").replace(/\D/g, ""); return t ? `https://wa.me/${t.length >= 12 ? t : "55" + t}?text=${encodeURIComponent(msg)}` : ""; };
const salao = () => A.nomeSalao() || "salão";
window.linkAgendamento = () => (user ? linkCliente() : "");
const prazoH = () => { const v = A.cfg().prazo; return v === undefined ? 12 : +v; };
// link pessoal da cliente para cancelar ou remarcar (leva o código secreto do pedido)
const linkPessoal = f => f && f.cod ? `${linkCliente()}&c=${f.id}~${f.cod}~${f.d.replace(/-/g, "")}~${f.h.replace(":", "")}` : "";
const txtCancelar = f => { const l = linkPessoal(f), h = prazoH(); return l && h >= 0 ? `\n\nPrecisa cancelar ou remarcar? Use este link até ${h} horas antes: ${l}` : ""; };
function linkCliente() {
  const base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, "");
  return `${base}agendar.html?s=${user.uid}${modoTeste ? "&teste" : ""}`;
}

// ---------- publicar os horários ocupados ----------
async function publicar() {
  if (!user || !nuvem) return;
  const st = $("nvSt"); if (st) st.textContent = "Publicando…";
  try { await nuvem.publicar(user.uid, A.dadosPublicos()); ultPub = new Date(); erroPub = ""; }
  catch (e) { erroPub = msgErro(e); }
  mostrarStatus(); desenharPedidos();
}
window.aoSalvarAgenda = () => {
  if (!user) return; clearTimeout(timer); timer = setTimeout(publicar, 1500);
  clearTimeout(timerCp); timerCp = setTimeout(guardarCopia, 5000); pendente = true;
};

// ---------- cópia de segurança automática na nuvem ----------
const hora = t => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
// marca qual cópia da nuvem este aparelho já conhece (guardou ou restaurou)
const MARCA = "agenda-online-nuvem-copia";
const marca = () => { try { const m = JSON.parse(localStorage.getItem(MARCA)); return m && user && m.uid === user.uid ? m.t : 0; } catch (e) { return 0; } };
const marcar = t => { try { localStorage.setItem(MARCA, JSON.stringify({ uid: user.uid, t })); } catch (e) {} };
// a cópia da nuvem veio de outro aparelho (ou de antes deste aparelho entrar): não pode ser apagada sem a dona escolher
const conflito = () => !!(copiaNuvem && copiaNuvem.t && copiaNuvem.t !== marca());
async function guardarCopia(forcar) {
  if (!user || !nuvem.salvarCopia || !copiaPronta) return;
  if (conflito() && !forcar) { mostrarCopia(); return; }
  try {
    const texto = A.copia(), t = Date.now();
    await nuvem.salvarCopia(user.uid, texto);
    copiaNuvem = { t, texto, ...A.resumo(texto) }; marcar(t); copiaErro = ""; pendente = false;
  } catch (e) { copiaErro = msgErro(e); }
  mostrarCopia();
}
// ao sair do app ou trocar de tela do celular, guarda o que ainda não foi para a nuvem
document.addEventListener("visibilitychange", () => { if (document.hidden && pendente) { clearTimeout(timerCp); guardarCopia(); } });
async function iniciarCopia() {
  copiaPronta = false; copiaNuvem = null; copiaErro = "";
  if (!nuvem.lerCopia) return;
  try { const c = await nuvem.lerCopia(user.uid); if (c) copiaNuvem = { t: c.t, texto: c.texto, ...A.resumo(c.texto) }; copiaPronta = true; }
  catch (e) { copiaErro = msgErro(e); }
  mostrarCopia(); guardarCopia();
}
function mostrarCopia() {
  const el = $("nvCp"); if (!el) return;
  const c = conflito();
  el.innerHTML = copiaErro ? `<span style="color:#b3261e">Não consegui guardar a cópia na nuvem (${esc(copiaErro)}).</span>`
    : !copiaNuvem ? (copiaPronta ? "Guardando a primeira cópia…" : "Conferindo a cópia na nuvem…")
    : c ? `<b>Encontrei uma cópia na nuvem de ${hora(copiaNuvem.t)}</b> (${copiaNuvem.hor} horários · ${copiaNuvem.cli} clientes), feita em outro aparelho ou antes. `
        + `Enquanto você não escolher, ela fica guardada e a cópia automática fica pausada.<br>• <b>Restaurar da nuvem</b>: troca o que está neste aparelho por essa cópia.<br>• <b>Manter este aparelho</b>: guarda o que está aqui no lugar dela.`
    : `Última cópia na nuvem: <b>${hora(copiaNuvem.t)}</b> · ${copiaNuvem.hor} horários · ${copiaNuvem.cli} clientes. Ela é atualizada sozinha.`;
  el.style.color = "";
  const bt = $("nvCpBt"), mt = $("nvCpManter");
  if (bt) bt.hidden = !copiaNuvem;
  if (mt) mt.hidden = !c;
}
function mostrarStatus() {
  const el = $("nvSt"); if (!el) return;
  el.textContent = erroPub || (ultPub ? `Horários publicados às ${ultPub.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.` : "");
  el.style.color = erroPub ? "#b3261e" : "";
}

// ---------- tela Ajustes ----------
function desenharAjustes() {
  const el = $("nuvemBox"); if (!el) return;
  let h = `<h3 class="sec" style="margin-top:4px;border:0;padding-top:0">Agenda online</h3>`;
  if (!configurado) {
    el.innerHTML = h + `<p class="vazio">${semConexao
      ? "Não foi possível conectar à agenda online agora. Confira a internet e abra o app de novo."
      : "A agenda online ainda não foi ligada. Ela começa a funcionar depois que a configuração do Firebase for colocada no app."}</p>`;
    return;
  }
  if (!user) {
    el.innerHTML = h + `<p class="vazio">Entre com a sua conta para as clientes poderem marcar horário pelo link. Na primeira vez, toque em <b>Criar conta</b>.</p>
      <label for="nvEmail">E-mail</label><input id="nvEmail" type="email" autocomplete="username" placeholder="seuemail@gmail.com">
      <label for="nvSenha">Senha</label><input id="nvSenha" type="password" autocomplete="current-password" placeholder="Pelo menos 6 letras ou números">
      <div class="aviso" id="nvAviso">${esc(aviso)}</div>
      <div class="acoes"><button class="btn" data-nv="criar">Criar conta</button><button class="btn pri" data-nv="entrar">Entrar</button></div>
      <button class="btn" data-nv="esqueci" style="margin-top:8px">Esqueci a senha</button>`;
    return;
  }
  const c = A.cfg(), fech = c.fechado || [0], link = linkCliente();
  const conv = `Oi! Agora você pode marcar seu horário ${A.nomeSalao() ? "no " + A.nomeSalao() + " " : ""}direto pelo celular, escolhendo o dia e o horário livre: ${link}`;
  el.innerHTML = h + `<p class="vazio">Conectada como <b>${esc(user.email)}</b>.</p>
    <label class="chk"><input type="checkbox" id="nvOnline"${c.online !== false ? " checked" : ""}> Receber agendamentos pelo link</label>
    <label for="nvWhats">Seu WhatsApp (as clientes falam com você por ele)</label><input id="nvWhats" inputmode="tel" value="${esc(c.whats || "")}" placeholder="18 99999-9999">
    <label for="nvEnd">Endereço do salão (vai junto na mensagem quando você aceitar um pedido)</label><textarea id="nvEnd" placeholder="Rua, número, bairro, cidade e um ponto de referência">${esc(c.endereco || "")}</textarea>
    <label for="nvMapa">Link da localização (opcional)</label><input id="nvMapa" inputmode="url" value="${esc(c.mapa || "")}" placeholder="Cole aqui o link do Google Maps">
    <p class="vazio" style="margin-top:6px">No Google Maps, abra o seu salão, toque em Compartilhar e copie o link. Se deixar vazio, o app cria o link pelo endereço.</p>
    <label>Dias em que você atende</label>
    <div class="dias">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" class="nvDia" value="${d}"${fech.includes(d) ? "" : " checked"}> ${SEMANA[d]}</label>`).join("")}</div>
    <label for="nvAdiante">As clientes podem marcar até</label>
    <select id="nvAdiante">${[7, 14, 21, 30].map(n => `<option value="${n}"${(+c.diasOnline || 14) === n ? " selected" : ""}>${n} dias à frente</option>`).join("")}</select>
    <label for="nvPrazo">A cliente pode cancelar ou remarcar pelo link até</label>
    <select id="nvPrazo">${[[-1, "Não pode (só pelo WhatsApp)"], [2, "2 horas antes"], [6, "6 horas antes"], [12, "12 horas antes"], [24, "24 horas antes"], [48, "48 horas antes"]].map(([v, t]) => `<option value="${v}"${prazoH() === v ? " selected" : ""}>${t}</option>`).join("")}</select>
    <p class="vazio" style="margin-top:6px">Os horários livres seguem o horário de atendimento logo abaixo, em Ajustes, e o tempo de cada serviço.</p>
    <div class="acoes"><button class="btn pri" data-nv="salvar">Salvar e publicar</button></div>
    <p class="vazio" id="nvSt" style="margin-top:6px"></p>
    <label for="nvLink">Link para as clientes</label><input id="nvLink" readonly value="${esc(link)}">
    <div class="acoes"><button class="btn" data-nv="copiar">Copiar link</button>
      <a class="btn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="https://wa.me/?text=${encodeURIComponent(conv)}" target="_blank" rel="noopener">Mandar no WhatsApp</a></div>
    <p class="vazio" style="margin-top:6px">Coloque esse link no seu status ou na sua bio. As clientes só veem os horários livres, nunca o nome das outras clientes.</p>
    <h3 class="sec">Aviso de novo pedido no celular</h3>
    <p class="vazio">Chega uma notificação no seu celular quando uma cliente pede horário, mesmo com este app fechado. Usa o app gratuito <b>ntfy</b>.</p>
    <label class="chk"><input type="checkbox" id="nvAvisoOn"${c.avisoOn ? " checked" : ""}> Receber aviso de novo pedido</label>
    <div id="nvAvisoBox"${c.avisoOn ? "" : " hidden"}>
      <ol class="vazio" style="margin:8px 0 0 18px;padding:0;line-height:1.5">
        <li>Instale o app <b>ntfy</b> na Play Store e abra.</li>
        <li>Toque no <b>+</b> e cole o nome do canal abaixo. Deixe o servidor como está e toque em <b>Inscrever</b>.</li>
        <li>Volte aqui e toque em <b>Mandar aviso de teste</b>.</li>
      </ol>
      <label for="nvCanal">Nome do canal (não mostre para ninguém)</label><input id="nvCanal" readonly value="${esc(c.aviso || "")}">
      <div class="acoes"><button class="btn" data-nv="copiarCanal">Copiar canal</button>
        <a class="btn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Baixar o ntfy</a></div>
      <div class="acoes"><button class="btn" data-nv="testeAviso">Mandar aviso de teste</button></div>
      <p class="vazio" id="nvAvisoSt"></p>
    </div>
    <h3 class="sec">Cópia na nuvem</h3>
    <p class="vazio">O app guarda sozinho uma cópia de tudo (agenda, clientes, ganhos e planos) na sua conta, sempre que algo muda. Se trocar ou perder o celular, é só entrar com o mesmo e-mail e restaurar.</p>
    <p class="vazio" id="nvCp" style="margin-top:6px"></p>
    <div class="acoes"><button class="btn" id="nvCpBt" data-nv="restaurarNuvem" hidden>Restaurar da nuvem</button>
      <button class="btn" id="nvCpManter" data-nv="manterAparelho" hidden>Manter este aparelho</button></div>
    <p class="vazio" id="nvCpAviso"></p>
    <button class="btn" data-nv="sair" style="margin-top:12px">Sair da conta</button>`;
  mostrarStatus(); mostrarCopia();
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-nv]"); if (!b) return;
  const a = b.dataset.nv;
  const msg = t => { aviso = t; const el = $("nvAviso"); if (el) el.textContent = t; };
  if (a === "entrar" || a === "criar") {
    const em = $("nvEmail").value.trim(), se = $("nvSenha").value;
    if (!em || !se) return msg("Preencha o e-mail e a senha.");
    b.disabled = true; msg(a === "criar" ? "Criando a conta…" : "Entrando…");
    try { await (a === "criar" ? nuvem.criarConta(em, se) : nuvem.entrar(em, se)); aviso = ""; }
    catch (err) { msg(msgErro(err)); }
    b.disabled = false;
  } else if (a === "esqueci") {
    const em = $("nvEmail").value.trim(); if (!em) return msg("Escreva o seu e-mail primeiro.");
    try { await nuvem.recuperarSenha(em); msg("Mandamos um e-mail para você criar uma senha nova."); } catch (err) { msg(msgErro(err)); }
  } else if (a === "salvar") {
    const fechado = [0, 1, 2, 3, 4, 5, 6].filter(d => !document.querySelector(`.nvDia[value="${d}"]`).checked);
    A.setCfg({ whats: $("nvWhats").value.trim(), endereco: $("nvEnd").value.trim(), mapa: $("nvMapa").value.trim(), fechado, diasOnline: +$("nvAdiante").value, prazo: +$("nvPrazo").value, online: $("nvOnline").checked });
    clearTimeout(timer); await publicar(); b.textContent = "Salvo ✓"; setTimeout(() => { b.textContent = "Salvar e publicar"; }, 2000);
  } else if (a === "copiar") {
    const i = $("nvLink"); i.select();
    try { await navigator.clipboard.writeText(i.value); b.textContent = "Copiado ✓"; } catch (err) { try { document.execCommand("copy"); b.textContent = "Copiado ✓"; } catch (e2) { b.textContent = "Selecione e copie"; } }
  } else if (a === "restaurarNuvem") {
    if (!copiaNuvem) return;
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = `Toque de novo para trocar pela cópia de ${hora(copiaNuvem.t)}`; return; }
    if (A.restaurar(copiaNuvem.texto)) { marcar(copiaNuvem.t); clearTimeout(timerCp); desenharAjustes(); const n = $("nvCpAviso"); if (n) n.textContent = "Agenda restaurada da nuvem ✓"; }
  } else if (a === "manterAparelho") {
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Toque de novo: a cópia da nuvem será substituída"; return; }
    b.disabled = true; await guardarCopia(true);
  } else if (a === "copiarCanal") {
    const i = $("nvCanal"); i.select();
    try { await navigator.clipboard.writeText(i.value); b.textContent = "Copiado ✓"; } catch (err) { try { document.execCommand("copy"); b.textContent = "Copiado ✓"; } catch (e2) { b.textContent = "Selecione e copie"; } }
  } else if (a === "testeAviso") {
    const st = $("nvAvisoSt"); st.textContent = "Mandando…";
    const r = await mandarNtfy(A.cfg().aviso, "Teste da agenda", "Tudo certo! Quando uma cliente pedir horário, o aviso chega assim.", 4, location.href.split(/[?#]/)[0]);
    st.textContent = r === "ok" || r === "enviado" ? "Aviso mandado. Se não chegou em alguns segundos, confira o nome do canal no ntfy."
      : r === "erro" ? "O ntfy recusou o aviso agora. Espere um minuto e tente de novo."
      : "Não consegui falar com o ntfy. Confira a internet ou se algum bloqueador de anúncios está ligado.";
  } else if (a === "sair") {
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Toque de novo para sair"; return; }
    await nuvem.sair();
  }
});

document.addEventListener("change", e => {
  if (e.target.id !== "nvAvisoOn") return;
  const on = e.target.checked, c = A.cfg();
  const canal = c.aviso || ("agenda-" + Array.from(crypto.getRandomValues(new Uint8Array(12)), x => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join(""));
  A.setCfg({ avisoOn: on, aviso: canal }); $("nvCanal").value = canal; $("nvAvisoBox").hidden = !on; clearTimeout(timer); publicar();
});

// manda a notificação pelo ntfy abrindo o endereço /publish de verdade (numa moldura escondida),
// do mesmo jeito que abrir o link no navegador.
async function mandarNtfy(canal, titulo, msg, prio, click) {
  const q = new URLSearchParams({ message: msg, title: titulo, tags: "nail_care", priority: String(prio || 4) });
  if (click) q.set("click", click);
  const url = "https://ntfy.sh/" + encodeURIComponent(canal) + "/publish?" + q.toString();
  if (!navigator.onLine) return "sem-rede";
  try {
    const f = document.createElement("iframe");
    f.style.cssText = "position:absolute;width:1px;height:1px;border:0;opacity:0;pointer-events:none;left:-9999px";
    f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.referrerPolicy = "no-referrer";
    f.src = url; document.body.appendChild(f);
    setTimeout(() => f.remove(), 15000);
    return "enviado";
  } catch (e) { return "sem-rede"; }
}

// ---------- pedidos das clientes ----------
function enderecoMsg() {
  const c = A.cfg(), url = /https?:\/\/\S+/i;
  let e = String(c.endereco || "").trim(), m = String(c.mapa || "").trim();
  const achou = e.match(url);            // link colado junto com o endereço
  if (achou) { if (!m) m = achou[0]; e = e.replace(url, "").replace(/\s*Localiza[çc][ãa]o:?\s*$/i, "").trim(); }
  if (!e && !m) return "";
  if (!m) m = "https://maps.google.com/?q=" + encodeURIComponent(e);
  return (e ? `\n\n📍 Endereço: ${e}` : "") + `\n\nLocalização: ${m}`;
}

const CHK = "agenda-online-chamadas";
const chamadas = () => { try { return JSON.parse(localStorage.getItem(CHK)) || {}; } catch (e) { return {}; } };
const hojeStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function msgEspera(e, h) {
  return `Oi, ${String(e.nome).split(" ")[0]}! Aqui é do ${salao()}. Abriu ${h ? "um horário" : "vaga"} ${A.dia(e.d)}${h ? " às " + h : ""} e você está na nossa lista de espera. Quer? ${user ? "Marque aqui: " + linkCliente() : "Me responda por aqui."}`;
}
// uma linha da lista de espera, com chamar no WhatsApp e tirar da lista
function linhaEspera(e, h) {
  const w = zap(e.tel, msgEspera(e, h)), ch = chamadas()[e.id];
  return `<div class="lin"><div><b>${esc(e.nome)}</b><span>${esc(A.dia(e.d))} · ${esc(e.svNome || "")}${e.obs ? " · " + esc(e.obs) : ""}${ch ? " · chamada ✓" : ""}</span></div>
    ${w ? `<a class="btn${ch ? "" : " pri"}" href="${w}" target="_blank" rel="noopener" data-es="chamou" data-id="${esc(e.id)}">${ch ? "Chamar de novo" : "Chamar no WhatsApp"}</a>` : ""}
    <button class="btn" data-es="tirar" data-id="${esc(e.id)}">Tirar da lista</button></div>`;
}
window.esperaDia = key => {
  const l = esperas.filter(e => e.d === key);
  return l.length ? `<h3 class="sec">Lista de espera deste dia (${l.length})</h3><div class="extra" style="padding:4px 10px">${l.map(e => linhaEspera(e)).join("")}</div>` : "";
};
function desenharPedidos() {
  const el = $("pedidosOnline"), n = pedidos.length, bd = $("agBadge");
  if (bd) { bd.hidden = !n; bd.textContent = n; }
  document.title = (n ? `(${n}) ` : "") + document.title.replace(/^\(\d+\) /, "");
  if (!el) return;
  const alerta = user && erroPub ? `<p class="alertaNv" role="alert">Agenda online: não consegui atualizar os horários livres para as clientes (${esc(erroPub)}). Confira a internet; o app tenta de novo a cada mudança.</p>` : "";
  const esp = esperas.slice().sort((p, q) => p.d.localeCompare(q.d));
  const espHtml = esp.length ? `<details class="extra" style="margin-top:12px"><summary>⏳ Lista de espera (${esp.length})</summary>${esp.map(e => linhaEspera(e)).join("")}</details>` : "";
  if (!n && !feitos.length) { el.innerHTML = alerta + espHtml; return; }
  const lista = pedidos.slice().sort((p, q) => (p.d + p.h).localeCompare(q.d + q.h));
  el.innerHTML = alerta + `<section class="pedidos"><h2>${n ? `Pedidos de agendamento (${n})` : "Pedidos de agendamento"}</h2>`
    + lista.map(p => {
      const livre = A.livre(p.d, p.h, p.dur), nf = A.faltas(p.nome, p.tel);
      return `<div class="ped"><b>${esc(p.nome)}</b>${p.troca ? `<span class="avisoP" style="color:var(--accent)">Quer remarcar o horário de ${esc(A.dia(p.trocaD || ""))} às ${esc(p.trocaH || "")} para:</span>` : ""}
        <span>${esc(A.dia(p.d))} às ${esc(p.h)} · ${esc(p.svNome || "")} (${+p.dur || 30} min)</span>
        ${p.tel ? `<span>WhatsApp: ${esc(p.tel)}</span>` : ""}${p.obs ? `<span>Obs.: ${esc(p.obs)}</span>` : ""}
        ${nf ? `<span class="avisoP">Atenção: essa cliente faltou ${nf} ${nf === 1 ? "vez" : "vezes"}.</span>` : ""}
        ${livre ? "" : `<span class="avisoP">Atenção: esse horário já está ocupado na sua agenda.</span>`}
        <div class="bt"><button class="btn pri" data-pd="aceitar" data-id="${esc(p.id)}">Aceitar</button>
        <button class="btn" data-pd="recusar" data-id="${esc(p.id)}">Recusar</button>
        <button class="btn" data-pd="ver" data-id="${esc(p.id)}">Ver o dia</button></div></div>`;
    }).join("")
    + feitos.map((f, i) => {
      let tit, txt, extra = "";
      if (f.tipo === "cancelou") {
        const l = esperas.filter(e => e.d === f.d);
        tit = `Cancelado pela cliente: ${esc(f.nome)}`;
        txt = `Olá, ${f.nome}! Aqui é do ${salao()}. Recebi o cancelamento do seu horário de ${A.dia(f.d)} às ${f.h}. Quando quiser, é só marcar de novo: ${linkCliente()}`;
        extra = l.length ? `<span style="margin-top:6px"><b style="display:inline">${l.length} na lista de espera deste dia.</b> Chame alguém para o horário que abriu:</span>${l.map(e => linhaEspera(e, f.h)).join("")}` : "";
      } else if (f.tipo === "aceitar") {
        tit = `${f.troca ? "Remarcado" : "Aceito"}: ${esc(f.nome)}`;
        txt = f.troca
          ? `Olá, ${f.nome}! Aqui é do ${salao()}. Seu horário foi remarcado de ${A.dia(f.trocaD)} às ${f.trocaH} para ${A.dia(f.d)} às ${f.h}. Até lá!${enderecoMsg()}${txtCancelar(f)}`
          : `Olá, ${f.nome}! Aqui é do ${salao()}. Seu horário de ${f.svNome} está confirmado para ${A.dia(f.d)} às ${f.h}. Até lá!${enderecoMsg()}${txtCancelar(f)}`;
      } else {
        tit = `Recusado: ${esc(f.nome)}`;
        txt = f.troca
          ? `Olá, ${f.nome}! Aqui é do ${salao()}. Infelizmente não consigo te atender ${A.dia(f.d)} às ${f.h}. Seu horário de ${A.dia(f.trocaD)} às ${f.trocaH} continua marcado.`
          : `Olá, ${f.nome}! Aqui é do ${salao()}. Infelizmente não consigo te atender ${A.dia(f.d)} às ${f.h}. Pode escolher outro horário por aqui? ${linkCliente()}`;
      }
      const w = zap(f.tel, txt);
      return `<div class="ped feito"><b>${tit}</b><span>${esc(A.dia(f.d))} às ${esc(f.h)} · ${esc(f.svNome || "")}</span>
        <div class="bt">${w ? `<a class="btn${f.tipo === "cancelou" ? "" : " pri"}" href="${w}" target="_blank" rel="noopener">Avisar a cliente no WhatsApp</a>` : `<span>Sem WhatsApp no pedido.</span>`}
        <button class="btn" data-pd="ok" data-i="${i}">Fechar</button></div>${extra ? `<div class="extra" style="margin-top:8px;padding:6px 10px">${extra}</div>` : ""}</div>`;
    }).join("") + `</section>` + espHtml;
}

// lista de espera: chamar e tirar
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-es]"); if (!b || !user) return;
  if (b.dataset.es === "chamou") {
    const c = chamadas(); c[b.dataset.id] = hojeStr();
    try { localStorage.setItem(CHK, JSON.stringify(c)); } catch (err) {}
    setTimeout(desenharPedidos, 400);
  } else if (b.dataset.es === "tirar") {
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Toque de novo para tirar"; return; }
    b.closest(".lin")?.remove();
    await nuvem.apagarEspera(user.uid, b.dataset.id);
  }
});

// cancelamentos feitos pela cliente no link
async function processarCanc(lista) {
  if (lista) cancPend = lista;
  if (!user || !pedidosProntos) return;
  for (const c of cancPend) {
    if (cancFeitos.has(c.id)) continue;
    cancFeitos.add(c.id);
    let f = null;
    const r = A.cancelarPedido(c.p, c.cod);
    if (r) f = { id: c.p, nome: r.cli, tel: r.tel, d: r.d, h: r.h, svNome: r.svNome };
    else {
      const pd = pedidos.find(z => z.id === c.p && z.cod && z.cod === c.cod);
      if (pd) {
        try { await nuvem.atualizarPedido(user.uid, pd.id, { status: "cancelado" }); } catch (e) {}
        nuvem.apagarReserva && nuvem.apagarReserva(user.uid, pd.d, pd.h);
        pedidos = pedidos.filter(z => z.id !== pd.id);
        f = { id: pd.id, nome: pd.nome, tel: pd.tel, d: pd.d, h: pd.h, svNome: pd.svNome };
      }
    }
    if (f) { try { await nuvem.atualizarPedido(user.uid, c.p, { status: "cancelado" }); } catch (e) {} feitos.unshift({ ...f, tipo: "cancelou" }); }
    await nuvem.apagarCanc(user.uid, c.id);
  }
  desenharPedidos();
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-pd]"); if (!b) return;
  const a = b.dataset.pd, p = pedidos.find(z => z.id === b.dataset.id);
  if (a === "ok") { feitos.splice(+b.dataset.i, 1); desenharPedidos(); return; }
  if (!p) return;
  if (a === "ver") { A.abrirDia(p.d); return; }
  if (a === "aceitar" && !A.livre(p.d, p.h, p.dur) && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = "Aceitar mesmo assim"; return; }
  b.disabled = true;
  try {
    await nuvem.atualizarPedido(user.uid, p.id, { status: a === "aceitar" ? "aceito" : "recusado" });
    // a reserva sai depois que o horário já foi publicado como ocupado (ao aceitar) ou na hora (ao recusar)
    if (nuvem.apagarReserva) setTimeout(() => nuvem.apagarReserva(user.uid, p.d, p.h), a === "aceitar" ? 8000 : 0);
    if (a === "aceitar") {
      if (p.troca) { const r = A.cancelarPedido(p.troca, p.trocaCod); if (r) { try { await nuvem.atualizarPedido(user.uid, p.troca, { status: "remarcado" }); } catch (e) {} } }
      A.aceitar(p);
    }
    pedidos = pedidos.filter(z => z.id !== p.id);
    feitos.unshift({ ...p, tipo: a });
    desenharPedidos();
  } catch (err) { b.disabled = false; b.textContent = msgErro(err); }
});

// ---------- início ----------
let pararPedidos = null, pararCanc = null, pararEspera = null;
if (configurado) {
  nuvem.aoMudarUsuario(u => {
    user = u; pedidos = []; feitos = []; esperas = []; pedidosProntos = false; cancPend = [];
    [pararPedidos, pararCanc, pararEspera].forEach(f => { if (typeof f === "function") f(); });
    pararPedidos = pararCanc = pararEspera = null;
    if (u) {
      pararPedidos = nuvem.ouvirPedidos(u.uid, (l, err) => { if (l) { pedidos = l; pedidosProntos = true; desenharPedidos(); processarCanc(); } });
      if (nuvem.ouvirCanc) pararCanc = nuvem.ouvirCanc(u.uid, l => { if (l) processarCanc(l); });
      if (nuvem.ouvirEspera) pararEspera = nuvem.ouvirEspera(u.uid, l => {
        if (!l) return; const hj = hojeStr();
        l.filter(e => !e.d || e.d < hj).forEach(e => nuvem.apagarEspera(u.uid, e.id));   // dias que já passaram saem sozinhos
        esperas = l.filter(e => e.d && e.d >= hj); desenharPedidos();
      });
      publicar(); iniciarCopia();
    }
    desenharPedidos(); desenharAjustes();
  });
}
desenharAjustes();
