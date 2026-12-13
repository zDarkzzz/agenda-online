// Agenda online da manicure: login, publicar os horários e receber os pedidos das clientes.
import nuvem, { configurado, modoTeste, semConexao, msgErro } from "./nuvem.js";

const A = window.agendaAPI;
const $ = id => document.getElementById(id);
const esc = A.esc;
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
let pendente = false, copiaNuvem = null, copiaErro = "", copiaPronta = false, timerCp = null;
let user = null, pedidos = [], feitos = [], ultPub = null, erroPub = "", timer = null, aviso = "";

const zap = (tel, msg) => { const t = String(tel || "").replace(/\D/g, ""); return t ? `https://wa.me/${t.length >= 12 ? t : "55" + t}?text=${encodeURIComponent(msg)}` : ""; };
const salao = () => A.nomeSalao() || "salão";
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
    A.setCfg({ whats: $("nvWhats").value.trim(), endereco: $("nvEnd").value.trim(), mapa: $("nvMapa").value.trim(), fechado, diasOnline: +$("nvAdiante").value, online: $("nvOnline").checked });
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
    try {
      const r = await fetch("https://ntfy.sh/", { method: "POST", body: JSON.stringify({ topic: A.cfg().aviso, title: "Teste da agenda",
        message: "Tudo certo! Quando uma cliente pedir horário, o aviso chega assim.", tags: ["nail_care"], priority: 4,
        click: location.href.split(/[?#]/)[0] }) });
      st.textContent = r.ok ? "Aviso mandado. Se não chegou em alguns segundos, confira o nome do canal no ntfy." : "Não consegui mandar o aviso agora. Tente de novo.";
    } catch (e) { st.textContent = "Não consegui mandar o aviso. Confira a internet."; }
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

function desenharPedidos() {
  const el = $("pedidosOnline"), n = pedidos.length, bd = $("agBadge");
  if (bd) { bd.hidden = !n; bd.textContent = n; }
  document.title = (n ? `(${n}) ` : "") + document.title.replace(/^\(\d+\) /, "");
  if (!el) return;
  const alerta = user && erroPub ? `<p class="alertaNv" role="alert">Agenda online: não consegui atualizar os horários livres para as clientes (${esc(erroPub)}). Confira a internet; o app tenta de novo a cada mudança.</p>` : "";
  if (!n && !feitos.length) { el.innerHTML = alerta; return; }
  const lista = pedidos.slice().sort((p, q) => (p.d + p.h).localeCompare(q.d + q.h));
  el.innerHTML = alerta + `<section class="pedidos"><h2>${n ? `Pedidos de agendamento (${n})` : "Pedidos de agendamento"}</h2>`
    + lista.map(p => {
      const livre = A.livre(p.d, p.h, p.dur);
      return `<div class="ped"><b>${esc(p.nome)}</b><span>${esc(A.dia(p.d))} às ${esc(p.h)} · ${esc(p.svNome || "")} (${+p.dur || 30} min)</span>
        ${p.tel ? `<span>WhatsApp: ${esc(p.tel)}</span>` : ""}${p.obs ? `<span>Obs.: ${esc(p.obs)}</span>` : ""}
        ${livre ? "" : `<span class="avisoP">Atenção: esse horário já está ocupado na sua agenda.</span>`}
        <div class="bt"><button class="btn pri" data-pd="aceitar" data-id="${esc(p.id)}">Aceitar</button>
        <button class="btn" data-pd="recusar" data-id="${esc(p.id)}">Recusar</button>
        <button class="btn" data-pd="ver" data-id="${esc(p.id)}">Ver o dia</button></div></div>`;
    }).join("")
    + feitos.map((f, i) => {
      const txt = f.tipo === "aceitar"
        ? `Olá, ${f.nome}! Aqui é do ${salao()}. Seu horário de ${f.svNome} está confirmado para ${A.dia(f.d)} às ${f.h}. Até lá!${enderecoMsg()}`
        : `Olá, ${f.nome}! Aqui é do ${salao()}. Infelizmente não consigo te atender ${A.dia(f.d)} às ${f.h}. Pode escolher outro horário por aqui? ${linkCliente()}`;
      const w = zap(f.tel, txt);
      return `<div class="ped feito"><b>${f.tipo === "aceitar" ? "Aceito" : "Recusado"}: ${esc(f.nome)}</b><span>${esc(A.dia(f.d))} às ${esc(f.h)} · ${esc(f.svNome || "")}</span>
        <div class="bt">${w ? `<a class="btn pri" href="${w}" target="_blank" rel="noopener">Avisar a cliente no WhatsApp</a>` : `<span>Sem WhatsApp no pedido.</span>`}
        <button class="btn" data-pd="ok" data-i="${i}">Fechar</button></div></div>`;
    }).join("") + `</section>`;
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
    if (a === "aceitar") A.aceitar(p);
    pedidos = pedidos.filter(z => z.id !== p.id);
    feitos.unshift({ ...p, tipo: a });
    desenharPedidos();
  } catch (err) { b.disabled = false; b.textContent = msgErro(err); }
});

// ---------- início ----------
let pararPedidos = null;
if (configurado) {
  nuvem.aoMudarUsuario(u => {
    user = u; pedidos = []; feitos = [];
    if (typeof pararPedidos === "function") pararPedidos();
    pararPedidos = null;
    if (u) {
      pararPedidos = nuvem.ouvirPedidos(u.uid, (l, err) => { if (l) { pedidos = l; desenharPedidos(); } });
      publicar(); iniciarCopia();
    }
    desenharPedidos(); desenharAjustes();
  });
}
desenharAjustes();
