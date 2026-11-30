// ======================================
// DADOS (mesmas chaves do localStorage de antes)
// ======================================
const CHAVES = {
    produtos: "produtosMenuZap",
    categorias: "categoriasMenuZap",
    fotosCat: "fotosCategoriasMenuZap",
    pedidos: "pedidosMenuZap",
    loja: "personalizacaoLoja"
};
const STATUS = ["Novo pedido", "Em preparação", "Saiu para entrega", "Pronto para retirada", "Concluído", "Cancelado"];
const LOJA_PADRAO = {
    nome: "", slogan: "", whatsapp: "", cor: "#e6b800", fundo: "#111111", texto: "#ffffff", foto: "",
    aberto: true, horario: "", endereco: "", tempoEntrega: "", taxaEntrega: 0, pedidoMinimo: 0,
    pagamentos: { Dinheiro: true, Pix: true, "Cartão": true }, chavePix: ""
};

function ler(chave, padrao) {
    try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch (e) { return padrao; }
}
function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (e) { toast("Armazenamento cheio. Use imagens menores ou exclua itens.", "erro"); return false; }
}

let produtos = ler(CHAVES.produtos, []);
let categorias = ler(CHAVES.categorias, []);
let fotosCategorias = ler(CHAVES.fotosCat, {});
let pedidos = ler(CHAVES.pedidos, []);
let loja = { ...LOJA_PADRAO, ...ler(CHAVES.loja, {}) };
loja.pagamentos = { ...LOJA_PADRAO.pagamentos, ...(loja.pagamentos || {}) };

// produtos antigos ganham id e status de disponibilidade
let migrou = false;
produtos.forEach((p, i) => {
    if (!p.id) { p.id = Date.now() + i; migrou = true; }
    if (p.disponivel === undefined) { p.disponivel = true; migrou = true; }
});
if (migrou) gravar(CHAVES.produtos, produtos);

let paginaAtual = "inicio";
let fotoLojaAtual = "";
let fotoProdutoAtual = "";
let fotoCategoriaAtual = "";
let editandoId = null;
let filtroStatus = "Todos";
let periodoFat = 7;

// ======================================
// UTILITÁRIOS
// ======================================
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const R = v => "R$ " + Number(v || 0).toFixed(2).replace(".", ",");
const $ = id => document.getElementById(id);
const gravarLoja = () => gravar(CHAVES.loja, loja);

function toast(msg, tipo = "ok") {
    let area = $("toasts");
    if (!area) { area = document.createElement("div"); area.id = "toasts"; document.body.appendChild(area); }
    const t = document.createElement("div");
    t.className = "toast " + (tipo === "erro" ? "erro" : "");
    t.textContent = msg;
    area.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}

// reduz a imagem antes de salvar, para não encher o localStorage
function comprimir(arquivo, max = 900, tipo = "image/jpeg") {
    return new Promise((ok, falha) => {
        if (!arquivo || !arquivo.type.startsWith("image/")) return falha("Escolha um arquivo de imagem.");
        const leitor = new FileReader();
        leitor.onerror = () => falha("Não foi possível ler a imagem.");
        leitor.onload = e => {
            const img = new Image();
            img.onerror = () => falha("Imagem inválida.");
            img.onload = () => {
                const f = Math.min(1, max / Math.max(img.width, img.height));
                const c = document.createElement("canvas");
                c.width = Math.round(img.width * f);
                c.height = Math.round(img.height * f);
                c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
                ok(c.toDataURL(tipo, 0.8));
            };
            img.src = e.target.result;
        };
        leitor.readAsDataURL(arquivo);
    });
}

const inicioDia = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const concluidos = lista => lista.filter(p => p.status === "Concluído");
const soma = lista => lista.reduce((t, p) => t + Number(p.total || 0), 0);

// dias = 1 (hoje), 7, 30 ou 0 (tudo)
function pedidosDoPeriodo(dias) {
    if (!dias) return pedidos;
    const corte = inicioDia(Date.now());
    corte.setDate(corte.getDate() - (dias - 1));
    return pedidos.filter(p => p.numero >= corte.getTime());
}

function serieDiaria(dias) {
    const n = Math.min(dias || 30, 30), saida = [];
    for (let i = n - 1; i >= 0; i--) {
        const ini = inicioDia(Date.now()); ini.setDate(ini.getDate() - i);
        const fim = new Date(ini); fim.setDate(fim.getDate() + 1);
        const lista = pedidos.filter(p => p.numero >= ini.getTime() && p.numero < fim.getTime());
        saida.push({ rotulo: ini.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), valor: soma(concluidos(lista)) });
    }
    return saida;
}

function grafico(serie) {
    const max = Math.max(...serie.map(s => s.valor), 1);
    return `<div class="barras">${serie.map(s => `
        <div class="barra" title="${s.rotulo}: ${R(s.valor)}">
            <div class="barra-valor" style="height:${(s.valor / max) * 100}%"></div>
            <small>${serie.length > 14 ? "" : s.rotulo}</small>
        </div>`).join("")}</div>`;
}

const classeStatus = s => s === "Concluído" ? "ok" : s === "Cancelado" ? "erro" : s === "Novo pedido" ? "aviso" : "info";
const cartao = (titulo, valor, destaque) => `<div class="card ${destaque ? "destaque" : ""}"><span>${titulo}</span><h2>${valor}</h2></div>`;
const vazio = (titulo, texto) => `<div class="painel vazio"><h3>${titulo}</h3><p>${texto}</p></div>`;

function atualizarBadge() {
    const n = pedidos.filter(p => p.status === "Novo pedido").length;
    const b = $("badgePedidos");
    if (!b) return;
    b.textContent = n;
    b.hidden = n === 0;
}

// ======================================
// NAVEGAÇÃO
// ======================================
const paginas = {};
const depois = {};

function abrirPagina(nome) {
    paginaAtual = nome;
    fotoLojaAtual = ""; fotoProdutoAtual = ""; fotoCategoriaAtual = ""; editandoId = null;
    $("conteudo").innerHTML = paginas[nome]();
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("ativo", b.dataset.p === nome));
    if (depois[nome]) depois[nome]();
    atualizarBadge();
}

// ======================================
// INÍCIO
// ======================================
paginas.inicio = () => {
    const hoje = pedidosDoPeriodo(1);
    const novos = pedidos.filter(p => p.status === "Novo pedido").length;
    const ultimos = pedidos.slice(-5).reverse();
    return `
        <div class="cabeca">
            <div><h2>Visão geral</h2><p>Resumo do seu estabelecimento hoje.</p></div>
            <button class="btn ${loja.aberto ? "" : "btn-sec"}" onclick="alternarLoja()">
                ${loja.aberto ? "● Loja aberta" : "○ Loja fechada"}
            </button>
        </div>
        <div class="grade">
            ${cartao("Faturamento hoje", R(soma(concluidos(hoje))), true)}
            ${cartao("Pedidos hoje", hoje.length)}
            ${cartao("Aguardando atendimento", novos)}
            ${cartao("Produtos ativos", produtos.filter(p => p.disponivel !== false).length + " de " + produtos.length)}
        </div>
        <div class="duas">
            <div class="painel"><h3>Faturamento dos últimos 7 dias</h3>${grafico(serieDiaria(7))}</div>
            <div class="painel"><h3>Últimos pedidos</h3>
                ${ultimos.length === 0 ? `<p>Nenhum pedido ainda. Compartilhe o link do seu cardápio para receber o primeiro.</p>` :
                ultimos.map(p => `
                    <div class="linha-dado">
                        <span>#${String(p.numero).slice(-6)} · ${esc(p.cliente)}</span>
                        <span><span class="pill ${classeStatus(p.status)}">${esc(p.status)}</span> ${R(p.total)}</span>
                    </div>`).join("")}
            </div>
        </div>`;
};

function alternarLoja() {
    loja.aberto = !loja.aberto;
    if (gravarLoja()) { toast(loja.aberto ? "Loja aberta para pedidos." : "Loja fechada para pedidos."); abrirPagina("inicio"); }
}

// ======================================
// MEU CARDÁPIO
// ======================================
paginas.meuCardapio = () => `
    <div class="cabeca">
        <div><h2>Meu cardápio</h2><p>Veja como seus clientes enxergam sua loja.</p></div>
        <div class="acoes" style="margin:0">
            <button class="btn btn-sec" onclick="copiarLink()">Copiar link</button>
            <button class="btn" onclick="abrirCardapioNovaAba()">Abrir em outra aba</button>
        </div>
    </div>
    <iframe src="../cardapio.html" title="Meu Cardápio MenuZap"></iframe>`;

function abrirCardapioNovaAba() { window.open("../cardapio.html", "_blank"); }

async function copiarLink() {
    const link = new URL("../cardapio.html", location.href).href;
    try { await navigator.clipboard.writeText(link); toast("Link copiado."); }
    catch (e) { toast("Não foi possível copiar. Link: " + link, "erro"); }
}

// ======================================
// PERSONALIZAR
// ======================================
paginas.personalizar = () => `
    <div class="cabeca"><div><h2>Personalizar cardápio</h2><p>Identidade visual, regras de entrega e formas de pagamento.</p></div></div>
    <div class="duas">
        <div>
            <div class="painel">
                <h3>Identidade</h3>
                <label>Logo da loja</label>
                <div class="acoes" style="margin:0">
                    <label for="p_foto" class="btn btn-sec btn-mini" style="margin:0;cursor:pointer">Escolher logo</label>
                    <button class="btn btn-perigo btn-mini" onclick="removerLogo()">Remover</button>
                </div>
                <input type="file" id="p_foto" accept="image/*" onchange="escolherLogo(this)">
                <label>Nome do estabelecimento</label>
                <input id="p_nome" value="${esc(loja.nome)}" placeholder="Ex: Burger House" oninput="atualizarPrevia()">
                <label>Slogan</label>
                <input id="p_slogan" value="${esc(loja.slogan)}" placeholder="Ex: O melhor sabor da cidade" oninput="atualizarPrevia()">
                <label>WhatsApp para receber pedidos</label>
                <input id="p_whats" type="tel" value="${esc(loja.whatsapp)}" placeholder="62999999999">
                <div class="linha">
                    <div><label>Cor principal</label><input id="p_cor" type="color" value="${loja.cor}" oninput="atualizarPrevia()"></div>
                    <div><label>Cor de fundo</label><input id="p_fundo" type="color" value="${loja.fundo}" oninput="atualizarPrevia()"></div>
                    <div><label>Cor do texto</label><input id="p_texto" type="color" value="${loja.texto}" oninput="atualizarPrevia()"></div>
                </div>
            </div>
            <div class="painel">
                <h3>Funcionamento e entrega</h3>
                <label>Horário de funcionamento</label>
                <input id="p_horario" value="${esc(loja.horario)}" placeholder="Ex: Ter a Dom, 18h às 23h" oninput="atualizarPrevia()">
                <label>Endereço da loja</label>
                <input id="p_endereco" value="${esc(loja.endereco)}" placeholder="Rua, número, bairro" oninput="atualizarPrevia()">
                <div class="linha">
                    <div><label>Taxa de entrega (R$)</label><input id="p_taxa" type="number" min="0" step="0.01" value="${loja.taxaEntrega}" oninput="atualizarPrevia()"></div>
                    <div><label>Pedido mínimo (R$)</label><input id="p_minimo" type="number" min="0" step="0.01" value="${loja.pedidoMinimo}" oninput="atualizarPrevia()"></div>
                </div>
                <label>Tempo médio de entrega</label>
                <input id="p_tempo" value="${esc(loja.tempoEntrega)}" placeholder="Ex: 40 a 60 min" oninput="atualizarPrevia()">
                <label>Loja</label>
                <label class="check"><input type="checkbox" id="p_aberto" ${loja.aberto ? "checked" : ""} onchange="atualizarPrevia()"> Aberta para receber pedidos</label>
            </div>
            <div class="painel">
                <h3>Formas de pagamento aceitas</h3>
                ${Object.keys(loja.pagamentos).map(k => `
                    <label class="check"><input type="checkbox" data-pg="${esc(k)}" ${loja.pagamentos[k] ? "checked" : ""} onchange="atualizarPrevia()"> ${esc(k)}</label>`).join("")}
                <label>Chave Pix</label>
                <input id="p_pix" value="${esc(loja.chavePix)}" placeholder="CPF, CNPJ, e-mail ou telefone">
            </div>
            <button class="btn" onclick="salvarPersonalizacao()">Salvar personalização</button>
        </div>
        <div>
            <div class="painel" style="position:sticky;top:20px"><h3>Prévia</h3><div id="previaLoja"></div></div>
        </div>
    </div>`;

depois.personalizar = () => { fotoLojaAtual = loja.foto || ""; atualizarPrevia(); };

function lerFormLoja() {
    const v = id => $(id).value;
    const pagamentos = {};
    document.querySelectorAll("[data-pg]").forEach(c => pagamentos[c.dataset.pg] = c.checked);
    return {
        ...loja,
        nome: v("p_nome").trim(), slogan: v("p_slogan").trim(), whatsapp: v("p_whats").replace(/\D/g, ""),
        cor: v("p_cor"), fundo: v("p_fundo"), texto: v("p_texto"), foto: fotoLojaAtual,
        horario: v("p_horario").trim(), endereco: v("p_endereco").trim(), tempoEntrega: v("p_tempo").trim(),
        taxaEntrega: Number(v("p_taxa")) || 0, pedidoMinimo: Number(v("p_minimo")) || 0,
        aberto: $("p_aberto").checked, pagamentos, chavePix: v("p_pix").trim()
    };
}

function atualizarPrevia() {
    const el = $("previaLoja");
    if (!el) return;
    const l = lerFormLoja();
    const aceitos = Object.keys(l.pagamentos).filter(k => l.pagamentos[k]);
    const info = [
        l.horario && "🕒 " + esc(l.horario),
        l.endereco && "📍 " + esc(l.endereco),
        l.tempoEntrega && "🛵 " + esc(l.tempoEntrega),
        "Taxa de entrega: " + (l.taxaEntrega ? R(l.taxaEntrega) : "grátis"),
        l.pedidoMinimo > 0 && "Pedido mínimo: " + R(l.pedidoMinimo),
        aceitos.length && "Pagamento: " + aceitos.map(esc).join(", ")
    ].filter(Boolean);
    el.innerHTML = `
        <div class="previa" style="background:${l.fundo};color:${l.texto};border-top:5px solid ${l.cor}">
            ${l.foto ? `<img src="${l.foto}" alt="Logo">` : ""}
            <h2 style="color:${l.cor}">${esc(l.nome || "Nome da sua loja")}</h2>
            <p>${esc(l.slogan || "Seu slogan aparece aqui")}</p>
            <span class="selo ${l.aberto ? "ok" : "erro"}">${l.aberto ? "Aberto agora" : "Fechado"}</span>
            <ul>${info.map(i => `<li>${i}</li>`).join("")}</ul>
            <div class="previa-botao" style="background:${l.cor};color:${l.fundo}">Adicionar ao carrinho</div>
        </div>`;
}

async function escolherLogo(input) {
    try { fotoLojaAtual = await comprimir(input.files[0], 400, "image/png"); atualizarPrevia(); }
    catch (e) { toast(e, "erro"); }
}
function removerLogo() { fotoLojaAtual = ""; atualizarPrevia(); }

function salvarPersonalizacao() {
    const nova = lerFormLoja();
    if (!nova.nome) return toast("Digite o nome do estabelecimento.", "erro");
    if (nova.whatsapp && nova.whatsapp.length < 10) return toast("WhatsApp incompleto. Use DDD + número.", "erro");
    const antiga = loja;
    loja = nova;
    if (gravarLoja()) toast("Personalização salva.");
    else loja = antiga;
}

// ======================================
// PRODUTOS
// ======================================
paginas.produtos = () => `
    <div class="cabeca"><div><h2>Meus produtos</h2><p>Cadastre, edite, pause ou exclua itens do cardápio.</p></div></div>
    <div class="painel">
        <h3 id="tituloFormProduto">Novo produto</h3>
        <div class="linha">
            <div><label>Nome</label><input id="nomeProduto"></div>
            <div><label>Preço (R$)</label><input id="precoProduto" type="number" min="0" step="0.01"></div>
            <div><label>Categoria</label>
                <select id="categoriaProduto">
                    <option value="">${categorias.length ? "Selecione" : "Sem categoria"}</option>
                    ${categorias.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
                </select>
            </div>
        </div>
        <label>Descrição</label>
        <input id="descricaoProduto" placeholder="Ingredientes, tamanho, observações">
        <label>Foto</label>
        <div class="acoes" style="margin:0">
            <label for="imagemProduto" class="btn btn-sec btn-mini" style="margin:0;cursor:pointer">📷 Escolher foto</label>
            <button class="btn btn-perigo btn-mini" onclick="removerFotoProduto()">Remover foto</button>
        </div>
        <input type="file" id="imagemProduto" accept="image/*" onchange="escolherFotoProduto(this)">
        <div id="previaFoto" style="margin-top:10px"></div>
        <div class="acoes">
            <button class="btn" id="btnSalvarProduto" onclick="salvarProduto()">Cadastrar produto</button>
            <button class="btn btn-sec" id="btnCancelarEdicao" onclick="abrirPagina('produtos')" hidden>Cancelar edição</button>
        </div>
    </div>
    <div class="painel">
        <div class="linha" style="margin-bottom:6px">
            <input id="buscaProduto" placeholder="Buscar produto" oninput="mostrarProdutos()">
            <select id="filtroCategoria" onchange="mostrarProdutos()">
                <option value="">Todas as categorias</option>
                ${categorias.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
            </select>
        </div>
        <div id="listaProdutos"></div>
    </div>`;

depois.produtos = mostrarProdutos;

async function escolherFotoProduto(input) {
    try {
        fotoProdutoAtual = await comprimir(input.files[0], 800);
        $("previaFoto").innerHTML = `<img src="${fotoProdutoAtual}" style="width:120px;height:120px;object-fit:cover;border-radius:10px">`;
    } catch (e) { toast(e, "erro"); }
}
function removerFotoProduto() { fotoProdutoAtual = ""; $("previaFoto").innerHTML = ""; $("imagemProduto").value = ""; }

function salvarProduto() {
    const nome = $("nomeProduto").value.trim();
    const preco = Number($("precoProduto").value);
    const categoria = $("categoriaProduto").value;
    if (!nome || !(preco > 0)) return toast("Informe o nome e um preço maior que zero.", "erro");
    if (categorias.length > 0 && !categoria) return toast("Escolha uma categoria.", "erro");

    const dados = { nome, descricao: $("descricaoProduto").value.trim(), preco, categoria: categoria || "Sem categoria", imagem: fotoProdutoAtual };
    const copia = JSON.stringify(produtos);
    if (editandoId) Object.assign(produtos.find(p => p.id === editandoId), dados);
    else produtos.push({ id: Date.now(), disponivel: true, ...dados });

    if (!gravar(CHAVES.produtos, produtos)) { produtos = JSON.parse(copia); return; }
    toast(editandoId ? "Produto atualizado." : "Produto cadastrado.");
    abrirPagina("produtos");
}

function editarProduto(id) {
    const p = produtos.find(x => x.id === id);
    if (!p) return;
    editandoId = id;
    fotoProdutoAtual = p.imagem || "";
    $("nomeProduto").value = p.nome;
    $("precoProduto").value = p.preco;
    $("descricaoProduto").value = p.descricao || "";
    $("categoriaProduto").value = p.categoria === "Sem categoria" ? "" : p.categoria;
    $("previaFoto").innerHTML = fotoProdutoAtual ? `<img src="${fotoProdutoAtual}" style="width:120px;height:120px;object-fit:cover;border-radius:10px">` : "";
    $("tituloFormProduto").textContent = "Editando: " + p.nome;
    $("btnSalvarProduto").textContent = "Salvar alterações";
    $("btnCancelarEdicao").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function alternarProduto(id) {
    const p = produtos.find(x => x.id === id);
    if (!p) return;
    p.disponivel = p.disponivel === false;
    if (gravar(CHAVES.produtos, produtos)) { toast(p.disponivel ? "Produto reativado." : "Produto pausado."); mostrarProdutos(); }
    else p.disponivel = !p.disponivel;
}

function excluirProduto(id) {
    if (!confirm("Excluir este produto?")) return;
    produtos = produtos.filter(p => p.id !== id);
    if (gravar(CHAVES.produtos, produtos)) { toast("Produto excluído."); mostrarProdutos(); }
}

function mostrarProdutos() {
    const lista = $("listaProdutos");
    if (!lista) return;
    const busca = ($("buscaProduto")?.value || "").toLowerCase();
    const cat = $("filtroCategoria")?.value || "";
    const filtrados = produtos.filter(p => (!busca || p.nome.toLowerCase().includes(busca)) && (!cat || p.categoria === cat));
    if (!filtrados.length) {
        lista.innerHTML = `<div class="vazio"><p>${produtos.length ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda. Use o formulário acima."}</p></div>`;
        return;
    }
    lista.innerHTML = filtrados.map(p => `
        <div class="item">
            ${p.imagem ? `<img src="${p.imagem}" alt="">` : `<div class="sem-foto"></div>`}
            <div class="info">
                <strong>${esc(p.nome)}</strong> <span class="pill ${p.disponivel === false ? "aviso" : "ok"}">${p.disponivel === false ? "Pausado" : "Disponível"}</span>
                <p>${esc(p.categoria || "Sem categoria")}${p.descricao ? " · " + esc(p.descricao) : ""}</p>
                <strong>${R(p.preco)}</strong>
            </div>
            <div class="acoes" style="margin:0">
                <button class="btn btn-sec btn-mini" onclick="editarProduto(${p.id})">Editar</button>
                <button class="btn btn-sec btn-mini" onclick="alternarProduto(${p.id})">${p.disponivel === false ? "Reativar" : "Pausar"}</button>
                <button class="btn btn-perigo btn-mini" onclick="excluirProduto(${p.id})">Excluir</button>
            </div>
        </div>`).join("");
}

// ======================================
// CATEGORIAS
// ======================================
paginas.categorias = () => `
    <div class="cabeca"><div><h2>Categorias</h2><p>Organize o cardápio em seções.</p></div></div>
    <div class="painel">
        <label>Nome da categoria</label>
        <input id="nomeCategoria" placeholder="Ex: Hambúrgueres">
        <label>Foto da categoria</label>
        <label for="fotoCategoria" class="btn btn-sec btn-mini" style="cursor:pointer;display:inline-block;margin:0">📷 Escolher foto</label>
        <input type="file" id="fotoCategoria" accept="image/*" onchange="escolherFotoCategoria(this)">
        <div id="previaFotoCategoria" style="margin-top:10px"></div>
        <div class="acoes"><button class="btn" onclick="cadastrarCategoria()">Cadastrar categoria</button></div>
    </div>
    <div class="painel" id="listaCategorias"></div>`;

depois.categorias = mostrarCategorias;

async function escolherFotoCategoria(input) {
    try {
        fotoCategoriaAtual = await comprimir(input.files[0], 500);
        $("previaFotoCategoria").innerHTML = `<img src="${fotoCategoriaAtual}" style="width:90px;height:90px;object-fit:cover;border-radius:10px">`;
    } catch (e) { toast(e, "erro"); }
}

function cadastrarCategoria() {
    const nome = $("nomeCategoria").value.trim();
    if (!nome) return toast("Digite o nome da categoria.", "erro");
    if (categorias.some(c => c.toLowerCase() === nome.toLowerCase())) return toast("Essa categoria já existe.", "erro");
    categorias.push(nome);
    if (fotoCategoriaAtual) fotosCategorias[nome] = fotoCategoriaAtual;
    if (!gravar(CHAVES.categorias, categorias) || !gravar(CHAVES.fotosCat, fotosCategorias)) {
        categorias.pop(); delete fotosCategorias[nome]; return;
    }
    toast("Categoria cadastrada.");
    abrirPagina("categorias");
}

function mostrarCategorias() {
    const lista = $("listaCategorias");
    if (!lista) return;
    if (!categorias.length) { lista.innerHTML = `<div class="vazio"><p>Nenhuma categoria cadastrada ainda.</p></div>`; return; }
    lista.innerHTML = categorias.map((c, i) => {
        const qtd = produtos.filter(p => p.categoria === c).length;
        return `
        <div class="item">
            ${fotosCategorias[c] ? `<img src="${fotosCategorias[c]}" alt="">` : `<div class="sem-foto"></div>`}
            <div class="info"><strong>${esc(c)}</strong><p>${qtd} ${qtd === 1 ? "produto" : "produtos"}</p></div>
            <button class="btn btn-perigo btn-mini" onclick="excluirCategoria(${i})">Excluir</button>
        </div>`;
    }).join("");
}

function excluirCategoria(i) {
    const nome = categorias[i];
    if (produtos.some(p => p.categoria === nome)) return toast("Há produtos nesta categoria. Mova ou exclua os produtos antes.", "erro");
    if (!confirm("Excluir a categoria " + nome + "?")) return;
    categorias.splice(i, 1);
    delete fotosCategorias[nome];
    gravar(CHAVES.categorias, categorias);
    gravar(CHAVES.fotosCat, fotosCategorias);
    mostrarCategorias();
}

// ======================================
// PEDIDOS
// ======================================
paginas.pedidos = () => `
    <div class="cabeca"><div><h2>Pedidos</h2><p>Acompanhe e atualize os pedidos recebidos.</p></div></div>
    <div id="filtrosPedidos" class="chips"></div>
    <div id="listaPedidos"></div>`;

depois.pedidos = () => { filtroStatus = "Todos"; mostrarPedidos(); };

function definirFiltro(s) { filtroStatus = s; mostrarPedidos(); }

function mostrarPedidos() {
    const lista = $("listaPedidos");
    if (!lista) return;
    $("filtrosPedidos").innerHTML = ["Todos", ...STATUS].map(s => {
        const n = s === "Todos" ? pedidos.length : pedidos.filter(p => p.status === s).length;
        return `<button class="chip ${filtroStatus === s ? "ativo" : ""}" onclick="definirFiltro('${s}')">${s} (${n})</button>`;
    }).join("");

    const filtrados = pedidos.filter(p => filtroStatus === "Todos" || p.status === filtroStatus).slice().reverse();
    if (!filtrados.length) {
        lista.innerHTML = vazio("Nenhum pedido aqui", "Quando um cliente finalizar uma compra, o pedido aparece nesta lista.");
        return;
    }
    lista.innerHTML = filtrados.map(p => {
        const e = p.endereco || {};
        const entrega = p.recebimento === "entrega";
        return `
        <div class="painel">
            <div class="cabeca" style="margin-bottom:10px">
                <div><h3 style="margin:0">Pedido #${String(p.numero).slice(-6)} <span class="pill ${classeStatus(p.status)}">${esc(p.status)}</span></h3>
                    <p>${esc(p.data)}</p></div>
                <h3 style="margin:0">${R(p.total)}</h3>
            </div>
            <p><strong style="color:var(--texto)">${esc(p.cliente)}</strong> · ${esc(p.telefone)}</p>
            <p>${entrega ? `Entrega: ${esc(e.rua)}, ${esc(e.numero)} · ${esc(e.bairro)} · ${esc(e.cidade)}${e.referencia ? " (" + esc(e.referencia) + ")" : ""}` : "Retirada no estabelecimento"}</p>
            <div style="margin:10px 0">
                ${(p.produtos || []).map(i => `<div class="linha-dado"><span>${i.quantidade}x ${esc(i.nome)}</span><span>${R(i.preco * i.quantidade)}</span></div>`).join("")}
            </div>
            <p>Pagamento: ${esc(p.pagamento)}${p.pagamento === "Dinheiro" ? (p.troco === "Não precisa" ? " · sem troco" : " · troco para " + R(p.troco)) : ""}</p>
            <div class="acoes">
                <select style="width:auto" onchange="atualizarStatusPedido(${p.numero}, this.value)">
                    ${STATUS.map(s => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}
                </select>
                <button class="btn btn-sec btn-mini" onclick="whatsPedido(${p.numero})">Avisar no WhatsApp</button>
                <button class="btn btn-sec btn-mini" onclick="imprimirPedido(${p.numero})">Imprimir</button>
            </div>
        </div>`;
    }).join("");
}

function atualizarStatusPedido(numero, status) {
    const p = pedidos.find(x => x.numero === numero);
    if (!p) return;
    const antigo = p.status;
    p.status = status;
    if (gravar(CHAVES.pedidos, pedidos)) { toast("Status atualizado."); mostrarPedidos(); atualizarBadge(); }
    else p.status = antigo;
}

function whatsPedido(numero) {
    const p = pedidos.find(x => x.numero === numero);
    if (!p) return;
    let tel = String(p.telefone).replace(/\D/g, "");
    if (tel.length <= 11) tel = "55" + tel;
    const nomeLoja = loja.nome || "nossa loja";
    const msg = `Olá, ${p.cliente}! Seu pedido #${String(p.numero).slice(-6)} na ${nomeLoja} está: ${p.status}.`;
    window.open("https://wa.me/" + tel + "?text=" + encodeURIComponent(msg), "_blank");
}

function imprimirPedido(numero) {
    const p = pedidos.find(x => x.numero === numero);
    if (!p) return;
    const e = p.endereco || {};
    const w = window.open("", "_blank", "width=380,height=640");
    if (!w) return toast("Libere pop-ups para imprimir.", "erro");
    w.document.write(`<html><body style="font-family:monospace;font-size:13px;width:300px">
        <h3>${esc(loja.nome || "Pedido")}</h3>
        <p>#${String(p.numero).slice(-6)} · ${esc(p.data)}</p><hr>
        <p>${esc(p.cliente)} · ${esc(p.telefone)}</p>
        <p>${p.recebimento === "entrega" ? esc(`${e.rua}, ${e.numero} - ${e.bairro} - ${e.cidade}`) + (e.referencia ? "<br>Ref: " + esc(e.referencia) : "") : "RETIRADA NO LOCAL"}</p><hr>
        ${(p.produtos || []).map(i => `<p>${i.quantidade}x ${esc(i.nome)} — ${R(i.preco * i.quantidade)}</p>`).join("")}<hr>
        <p>Pagamento: ${esc(p.pagamento)}${p.pagamento === "Dinheiro" && p.troco !== "Não precisa" ? " (troco p/ " + R(p.troco) + ")" : ""}</p>
        <h3>TOTAL: ${R(p.total)}</h3>
        <script>window.onload=function(){window.print()}<\/script></body></html>`);
    w.document.close();
}

// ======================================
// FATURAMENTO
// ======================================
paginas.faturamento = () => `
    <div class="cabeca">
        <div><h2>Faturamento</h2><p>Considera somente pedidos com status Concluído.</p></div>
        <button class="btn btn-sec" onclick="exportarCSV()">Exportar CSV</button>
    </div>
    <div class="chips" id="filtrosPeriodo"></div>
    <div id="areaFaturamento"></div>`;

depois.faturamento = mostrarFaturamento;

function definirPeriodo(d) { periodoFat = d; mostrarFaturamento(); }

function mostrarFaturamento() {
    const area = $("areaFaturamento");
    if (!area) return;
    $("filtrosPeriodo").innerHTML = [[1, "Hoje"], [7, "7 dias"], [30, "30 dias"], [0, "Tudo"]]
        .map(([d, t]) => `<button class="chip ${periodoFat === d ? "ativo" : ""}" onclick="definirPeriodo(${d})">${t}</button>`).join("");

    const lista = pedidosDoPeriodo(periodoFat);
    const ok = concluidos(lista);
    const cancelados = lista.filter(p => p.status === "Cancelado");
    const andamento = lista.filter(p => p.status !== "Concluído" && p.status !== "Cancelado");
    const total = soma(ok);
    const ticket = ok.length ? total / ok.length : 0;

    const porPagamento = {};
    ok.forEach(p => porPagamento[p.pagamento] = (porPagamento[p.pagamento] || 0) + Number(p.total));
    const entregas = soma(ok.filter(p => p.recebimento === "entrega"));
    const retiradas = total - entregas;

    const itens = {};
    ok.forEach(p => (p.produtos || []).forEach(i => {
        itens[i.nome] = itens[i.nome] || { qtd: 0, valor: 0 };
        itens[i.nome].qtd += i.quantidade;
        itens[i.nome].valor += i.preco * i.quantidade;
    }));
    const top = Object.entries(itens).sort((a, b) => b[1].qtd - a[1].qtd).slice(0, 5);

    const barra = (nome, valor) => `
        <div style="margin:10px 0"><div class="linha-dado" style="border:0;padding:0"><span>${esc(nome)}</span><strong>${R(valor)}</strong></div>
        <div class="prog"><i style="width:${total ? (valor / total) * 100 : 0}%"></i></div></div>`;

    area.innerHTML = `
        <div class="grade">
            ${cartao("Faturamento", R(total), true)}
            ${cartao("Pedidos concluídos", ok.length)}
            ${cartao("Ticket médio", R(ticket))}
            ${cartao("Em andamento", andamento.length + " · " + R(soma(andamento)))}
            ${cartao("Cancelados", cancelados.length + " · " + R(soma(cancelados)))}
        </div>
        <div class="painel"><h3>Evolução diária</h3>${grafico(serieDiaria(periodoFat === 1 ? 7 : periodoFat))}</div>
        <div class="duas">
            <div class="painel"><h3>Por forma de pagamento</h3>
                ${Object.keys(porPagamento).length ? Object.entries(porPagamento).map(([k, v]) => barra(k, v)).join("") : "<p>Sem vendas concluídas no período.</p>"}
            </div>
            <div class="painel"><h3>Entrega x retirada</h3>${barra("Entrega", entregas)}${barra("Retirada", retiradas)}</div>
        </div>
        <div class="painel"><h3>Produtos mais vendidos</h3>
            ${top.length ? top.map(([n, d]) => `<div class="linha-dado"><span>${esc(n)}</span><span>${d.qtd} un. · ${R(d.valor)}</span></div>`).join("") : "<p>Sem vendas concluídas no período.</p>"}
        </div>`;
}

function exportarCSV() {
    const lista = pedidosDoPeriodo(periodoFat);
    if (!lista.length) return toast("Não há pedidos neste período.", "erro");
    const campo = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const linhas = [["Pedido", "Data", "Cliente", "Telefone", "Recebimento", "Pagamento", "Status", "Total"]]
        .concat(lista.map(p => [String(p.numero).slice(-6), p.data, p.cliente, p.telefone, p.recebimento, p.pagamento, p.status, Number(p.total).toFixed(2).replace(".", ",")]));
    const csv = "\uFEFF" + linhas.map(l => l.map(campo).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "pedidos-menuzap.csv";
    a.click();
    URL.revokeObjectURL(a.href);
}

// ======================================
// INICIAR
// ======================================
// novos pedidos feitos no cardápio (outra aba ou iframe) aparecem sem recarregar
window.addEventListener("storage", e => {
    if (e.key !== CHAVES.pedidos) return;
    pedidos = ler(CHAVES.pedidos, []);
    atualizarBadge();
    if (["inicio", "pedidos", "faturamento"].includes(paginaAtual)) {
        const filtro = filtroStatus;
        abrirPagina(paginaAtual);
        filtroStatus = filtro;
        if (paginaAtual === "pedidos") mostrarPedidos();
    }
});

abrirPagina("inicio");