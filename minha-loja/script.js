/* ══════════════════════════════════════════
   MINHA LOJA — Estoque e Lucro (protótipo)
   Sem servidor e sem login: tudo fica no localStorage deste navegador.
══════════════════════════════════════════ */
'use strict';

// ?completo na URL abre a versão de divulgação (15 produtos e 30 dias de movimento).
// Sem isso, a cliente começa com poucos produtos e quase nenhum movimento, para ir cadastrando.
const DEMO_COMPLETA = new URLSearchParams(location.search).has('completo');
const STORE_KEY = DEMO_COMPLETA ? 'minha-loja-demo-completa' : 'minha-loja-v1';

const PAGAMENTOS = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' };

/* Produtos de exemplo.
   ritmo = unidades vendidas por dia (média) · lote = tamanho do pacote do fornecedor
   porVenda = máximo de unidades numa mesma venda · diario = fornecedor entrega todo dia */
const PRODUTOS_EXEMPLO = [
  { nome: 'Jornal do dia',              categoria: 'Jornais e revistas',  custo: 2.80,  preco: 4.50,  min: 10, estoque: 18, ritmo: 14,  lote: 1,   porVenda: 1, diario: true },
  { nome: 'Revista semanal',            categoria: 'Jornais e revistas',  custo: 9.50,  preco: 14.90, min: 3,  estoque: 5,  ritmo: 1.2, lote: 5,   porVenda: 1 },
  { nome: 'Revista de palavras cruzadas', categoria: 'Jornais e revistas', custo: 4.20, preco: 7.90,  min: 4,  estoque: 9,  ritmo: 2,   lote: 10,  porVenda: 1 },
  { nome: 'Figurinhas (pacote)',        categoria: 'Jornais e revistas',  custo: 2.60,  preco: 4.00,  min: 20, estoque: 14, ritmo: 10,  lote: 50,  porVenda: 4 },
  { nome: 'Bala de goma (pacote)',      categoria: 'Balas e doces',       custo: 1.20,  preco: 2.50,  min: 15, estoque: 32, ritmo: 6,   lote: 24,  porVenda: 2 },
  { nome: 'Chiclete (unidade)',         categoria: 'Balas e doces',       custo: 0.22,  preco: 0.50,  min: 40, estoque: 85, ritmo: 18,  lote: 100, porVenda: 3 },
  { nome: 'Chocolate ao leite 90 g',    categoria: 'Balas e doces',       custo: 4.10,  preco: 7.50,  min: 10, estoque: 6,  ritmo: 5,   lote: 12,  porVenda: 2 },
  { nome: 'Água mineral 500 ml',        categoria: 'Bebidas',             custo: 0.95,  preco: 3.00,  min: 24, estoque: 40, ritmo: 16,  lote: 12,  porVenda: 2 },
  { nome: 'Refrigerante lata 350 ml',   categoria: 'Bebidas',             custo: 2.70,  preco: 5.50,  min: 24, estoque: 30, ritmo: 12,  lote: 12,  porVenda: 2 },
  { nome: 'Energético 250 ml',          categoria: 'Bebidas',             custo: 5.40,  preco: 10.00, min: 6,  estoque: 3,  ritmo: 3,   lote: 6,   porVenda: 1 },
  { nome: 'Cigarro (maço)',             categoria: 'Cigarros e tabacaria', custo: 8.90, preco: 10.50, min: 20, estoque: 46, ritmo: 9,   lote: 10,  porVenda: 2 },
  { nome: 'Isqueiro',                   categoria: 'Cigarros e tabacaria', custo: 2.10, preco: 5.00,  min: 5,  estoque: 11, ritmo: 1.5, lote: 12,  porVenda: 1 },
  { nome: 'Recarga de celular R$ 20',   categoria: 'Recargas',            custo: 19.30, preco: 20.00, min: 5,  estoque: 12, ritmo: 2.5, lote: 5,   porVenda: 1 },
  { nome: 'Recarga de celular R$ 50',   categoria: 'Recargas',            custo: 48.40, preco: 50.00, min: 3,  estoque: 1,  ritmo: 0.8, lote: 5,   porVenda: 1 },
  { nome: 'Pilha AA (par)',             categoria: 'Diversos',            custo: 3.80,  preco: 8.00,  min: 4,  estoque: 2,  ritmo: 1,   lote: 12,  porVenda: 1 },
];

let db = null; // { produtos, vendas, entradas, seq }

const ui = {
  aba: 'inicio',
  busca: '',
  categoria: 'Todas',
  vendaBusca: '',
  vendaProdutoId: null,
  vendaQtd: 1,
  vendaPag: 'pix',
  vendaModo: 'vender',     // 'vender' ou 'hoje' (lista das vendas do dia)
  vendaEditId: null,       // venda sendo corrigida
  periodo: DEMO_COMPLETA ? 30 : 7,
  editandoId: null,
  confirmar: null,
};

/* ══════════════════════════════════════════
   HELPERS
══════════════════════════════════════════ */
const $ = id => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function brl(v) {
  return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function brlCurto(v) {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1000) return 'R$ ' + (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return 'R$ ' + Math.round(n).toLocaleString('pt-BR');
}
function pct(v) {
  return (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%';
}
function num(v) { return Number(v).toLocaleString('pt-BR'); }

function inicioDoDia(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function chaveDia(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function chaveMes(ts) { return chaveDia(ts).slice(0, 7); }
function fmtDia(ts) { return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); }
function fmtHora(ts) { return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
function nomeMes(chave, curto) {
  const [y, m] = chave.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: curto ? 'short' : 'long' }).replace('.', '');
}
function dataInputHoje() { return chaveDia(Date.now()); }
function dataInputParaTs(str) {
  if (!str || str === dataInputHoje()) return Date.now();
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getTime();
}
function arred(v) { return Math.round(v * 100) / 100; }

let toastTimer = null;
function toast(msg, erro) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('erro', !!erro);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ══════════════════════════════════════════
   DADOS (localStorage)
══════════════════════════════════════════ */
function carregar() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.produtos)) { db = data; return; }
    }
  } catch (e) { /* dados corrompidos: recria o exemplo */ }
  db = dadosIniciais();
  salvar();
}

let avisouSemSalvar = false;
function salvar() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  catch (e) {
    // Navegador sem localStorage: a demonstração segue funcionando só nesta aba
    if (!avisouSemSalvar) { avisouSemSalvar = true; toast('Este navegador não guarda dados: as mudanças valem só até fechar a página.', true); }
  }
}

function novoId() { db.seq += 1; return db.seq; }
function produtoPorId(id) { return db.produtos.find(p => p.id === Number(id)); }

function dadosIniciais() { return DEMO_COMPLETA ? gerarExemplo() : gerarInicial(); }

/* Começo pequeno para a cliente: 8 produtos com pouco estoque, uma entrada e algumas vendas
   de ontem e de hoje, só para as telas não ficarem vazias. Ela cadastra o resto. */
function gerarInicial() {
  const d = { produtos: [], vendas: [], entradas: [], seq: 0 };
  [
    ['Jornal do dia',            'Jornais e revistas', 2.80, 4.50, 5, 12],
    ['Água mineral 500 ml',      'Bebidas',            0.95, 3.00, 6, 17],
    ['Refrigerante lata 350 ml', 'Bebidas',            2.70, 5.50, 6, 11],
    ['Bala de goma (pacote)',    'Balas e doces',      1.20, 2.50, 5, 13],
    ['Chiclete (unidade)',       'Balas e doces',      0.22, 0.50, 20, 40],
    ['Chocolate ao leite 90 g',  'Balas e doces',      4.10, 7.50, 5, 3],
    ['Cigarro (maço)',           'Cigarros e tabacaria', 8.90, 10.50, 5, 9],
    ['Recarga de celular R$ 20', 'Recargas',           19.30, 20.00, 3, 2],
  ].forEach(([nome, categoria, custo, preco, estoqueMin, estoque]) =>
    d.produtos.push({ id: ++d.seq, nome, categoria, custo, preco, estoqueMin, estoque }));

  const agora = Date.now();
  const hoje0 = inicioDoDia(agora).getTime();
  const ontem0 = hoje0 - 86400e3;
  const H = 3600e3;
  const prod = nome => d.produtos.find(p => p.nome === nome);
  const entrada = (nome, qtd, ts) => { const p = prod(nome);
    d.entradas.push({ id: ++d.seq, produtoId: p.id, nome: p.nome, qtd, custoUnit: p.custo, ts }); };
  const venda = (nome, qtd, pagamento, ts) => { const p = prod(nome);
    d.vendas.push({ id: ++d.seq, produtoId: p.id, nome: p.nome, qtd, precoUnit: p.preco, custoUnit: p.custo, pagamento, ts }); };
  // hoje: vendas de alguns minutos atrás (nunca antes da meia-noite)
  const atras = min => Math.max(hoje0 + 60e3, agora - min * 60e3);

  entrada('Jornal do dia', 15, ontem0 + 6.5 * H);
  entrada('Água mineral 500 ml', 12, ontem0 + 8 * H);
  venda('Jornal do dia', 1, 'dinheiro', ontem0 + 7.2 * H);
  venda('Água mineral 500 ml', 2, 'pix', ontem0 + 11 * H);
  venda('Cigarro (maço)', 1, 'dinheiro', ontem0 + 15 * H);
  venda('Refrigerante lata 350 ml', 1, 'cartao', ontem0 + 17.5 * H);
  venda('Jornal do dia', 1, 'pix', atras(45));
  venda('Bala de goma (pacote)', 2, 'dinheiro', atras(25));
  venda('Água mineral 500 ml', 1, 'pix', atras(10));
  d.vendas.sort((a, b) => a.ts - b.ts);
  return d;
}

/* Gerador pseudoaleatório com semente: os dados de exemplo saem sempre parecidos */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* 15 produtos + vendas e entradas dos últimos 30 dias (contando hoje) */
function gerarExemplo() {
  const rnd = mulberry32(20261208);
  const d = { produtos: [], vendas: [], entradas: [], seq: 0 };
  const agora = Date.now();
  const hoje0 = inicioDoDia(agora).getTime();
  const HORA = 3600e3;

  PRODUTOS_EXEMPLO.forEach(p => {
    d.produtos.push({
      id: ++d.seq, nome: p.nome, categoria: p.categoria,
      custo: p.custo, preco: p.preco, estoqueMin: p.min, estoque: p.estoque,
    });
  });

  for (let i = 29; i >= 0; i--) {
    const dia = new Date(hoje0);
    dia.setDate(dia.getDate() - i);
    const dia0 = dia.getTime();
    const fimDeSemana = dia.getDay() === 0 || dia.getDay() === 6;

    let ini = dia0 + 6 * HORA;
    let fim = dia0 + 20 * HORA;
    let fator = fimDeSemana ? 1.15 : 1;
    if (i === 0) {
      // Hoje: só vendas até agora, proporcionais ao tempo já passado
      fim = Math.max(dia0 + 60e3, agora - 60e3);
      ini = Math.max(dia0, Math.min(ini, fim - 2 * HORA));
      fator *= Math.max(0.3, Math.min(1, (fim - ini) / (14 * HORA)));
    }

    PRODUTOS_EXEMPLO.forEach((p, idx) => {
      const prod = d.produtos[idx];
      let unidades = Math.round(p.ritmo * fator * (0.6 + rnd() * 0.8));
      while (unidades > 0) {
        const q = Math.min(unidades, 1 + Math.floor(rnd() * p.porVenda));
        unidades -= q;
        const r = rnd();
        const pagamento = p.categoria === 'Recargas'
          ? (r < 0.75 ? 'pix' : 'cartao')
          : (r < 0.42 ? 'pix' : r < 0.75 ? 'dinheiro' : 'cartao');
        d.vendas.push({
          id: ++d.seq, produtoId: prod.id, nome: prod.nome, qtd: q,
          precoUnit: p.preco, custoUnit: p.custo, pagamento,
          ts: Math.round(ini + rnd() * (fim - ini)),
        });
      }

      // Entradas: jornal todo dia; o resto uma vez por semana, em dias alternados
      const entra = p.diario || ((29 - i) % 7 === idx % 7);
      if (entra) {
        const qtd = p.diario ? Math.round(p.ritmo * 1.1) : Math.ceil((p.ritmo * 7) / p.lote) * p.lote;
        let ts = dia0 + 7 * HORA + idx * 60e3;
        if (i === 0) ts = Math.min(ts, agora - 120e3);
        d.entradas.push({ id: ++d.seq, produtoId: prod.id, nome: prod.nome, qtd, custoUnit: p.custo, ts });
      }
    });
  }

  d.vendas.sort((a, b) => a.ts - b.ts);
  d.entradas.sort((a, b) => a.ts - b.ts);
  return d;
}

/* ══════════════════════════════════════════
   CÁLCULOS
══════════════════════════════════════════ */
const totalVenda = v => v.qtd * v.precoUnit;
const lucroVenda = v => v.qtd * (v.precoUnit - v.custoUnit);
const totalEntrada = e => e.qtd * e.custoUnit;
const soma = (lista, fn) => lista.reduce((s, x) => s + fn(x), 0);

function margem(p) { return p.preco > 0 ? (p.preco - p.custo) / p.preco : 0; }
function estoqueBaixo(p) { return p.estoque <= p.estoqueMin; }

function entre(lista, ini, fim) { return lista.filter(x => x.ts >= ini && x.ts < fim); }

function periodoAtual() {
  const hoje0 = inicioDoDia(Date.now());
  const fim = hoje0.getTime() + 86400e3;
  if (ui.periodo === 'mes') {
    const ini = new Date(hoje0.getFullYear(), hoje0.getMonth(), 1).getTime();
    return { ini, fim };
  }
  const ini = new Date(hoje0);
  ini.setDate(ini.getDate() - (ui.periodo - 1));
  return { ini: ini.getTime(), fim };
}

function categorias() {
  return [...new Set(db.produtos.map(p => p.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function semAcento(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

/* ══════════════════════════════════════════
   NAVEGAÇÃO
══════════════════════════════════════════ */
function irPara(aba) {
  ui.aba = aba;
  document.querySelectorAll('.tab-content').forEach(el => el.classList.toggle('active', el.id === 'tab-' + aba));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.toggle('active', el.dataset.tab === aba));
  $('content').scrollTop = 0;
  renderAba();
}

function renderAba() {
  ({ inicio: renderInicio, produtos: renderProdutos, venda: renderVenda,
     entrada: renderEntrada, relatorios: renderRelatorios })[ui.aba]();
}

/* ══════════════════════════════════════════
   1. INÍCIO
══════════════════════════════════════════ */
function renderInicio() {
  const agora = new Date();
  const hoje0 = inicioDoDia(agora).getTime();
  const amanha = hoje0 + 86400e3;
  const mes0 = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime();
  const mesNome = nomeMes(chaveMes(agora), false);

  const vendasHoje = entre(db.vendas, hoje0, amanha);
  const vendasMes = entre(db.vendas, mes0, amanha);
  const entradasMes = entre(db.entradas, mes0, amanha);

  $('i-vendas-dia').textContent = brl(soma(vendasHoje, totalVenda));
  $('i-vendas-qtd').textContent = vendasHoje.length === 1 ? '1 venda registrada' : `${vendasHoje.length} vendas registradas`;
  $('i-lucro-dia').textContent = brl(soma(vendasHoje, lucroVenda));
  $('i-lucro-mes-label').textContent = `Lucro de ${mesNome}`;
  $('i-lucro-mes').textContent = brl(soma(vendasMes, lucroVenda));
  $('i-gasto-mes-label').textContent = `Gasto com mercadoria em ${mesNome}`;
  $('i-gasto-mes').textContent = brl(soma(entradasMes, totalEntrada));
  $('i-fat-mes').textContent = `Faturamento do mês: ${brl(soma(vendasMes, totalVenda))}`;

  const baixos = db.produtos.filter(estoqueBaixo)
    .sort((a, b) => (a.estoque / Math.max(1, a.estoqueMin)) - (b.estoque / Math.max(1, b.estoqueMin)));
  $('i-baixo-count').textContent = baixos.length ? `${baixos.length} ${baixos.length === 1 ? 'produto' : 'produtos'}` : '';
  $('i-estoque-baixo').innerHTML = baixos.length
    ? baixos.map(p => `
      <div class="alert-item">
        <div class="alert-info">
          <div class="alert-name">${escapeHtml(p.nome)}</div>
          <div class="alert-meta">Restam <b>${num(p.estoque)}</b> · mínimo ${num(p.estoqueMin)}</div>
        </div>
        <button class="repor-btn" data-action="repor" data-id="${p.id}">Repor</button>
      </div>`).join('')
    : '<div class="ok-box">✓ Nenhum produto abaixo do estoque mínimo.</div>';
}

/* ══════════════════════════════════════════
   2. PRODUTOS
══════════════════════════════════════════ */
function renderProdutos() {
  const cats = ['Todas', ...categorias()];
  if (!cats.includes(ui.categoria)) ui.categoria = 'Todas';
  $('p-categorias').innerHTML = cats.map(c =>
    `<button class="chip ${c === ui.categoria ? 'active' : ''}" data-action="categoria" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
  ).join('');

  const termo = semAcento(ui.busca.trim());
  const lista = db.produtos
    .filter(p => ui.categoria === 'Todas' || p.categoria === ui.categoria)
    .filter(p => !termo || semAcento(p.nome).includes(termo) || semAcento(p.categoria).includes(termo))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  $('p-count').textContent = `${lista.length} de ${db.produtos.length}`;
  $('p-lista').innerHTML = lista.length
    ? lista.map(p => {
        const m = margem(p);
        const baixo = estoqueBaixo(p);
        return `
        <button class="prod-item" data-action="editarProduto" data-id="${p.id}">
          <div class="prod-info">
            <div class="prod-name">${escapeHtml(p.nome)}</div>
            <div class="prod-cat">${escapeHtml(p.categoria)}</div>
            <div class="prod-precos">Custo <b>${brl(p.custo)}</b> · Venda <b>${brl(p.preco)}</b></div>
          </div>
          <div class="prod-side">
            <span class="margem-badge ${m < 0.1 ? 'baixa' : ''}">${pct(m)} <small>margem</small></span>
            <span class="estoque-pill ${baixo ? 'baixo' : ''}">${baixo ? '⚠ ' : ''}Estoque: ${num(p.estoque)}</span>
          </div>
        </button>`;
      }).join('')
    : '<div class="empty-state">Nenhum produto encontrado.</div>';
}

function abrirProduto(id) {
  const p = id ? produtoPorId(id) : null;
  ui.editandoId = p ? p.id : null;
  $('mp-titulo').textContent = p ? 'Editar produto' : 'Novo produto';
  $('mp-nome').value = p ? p.nome : '';
  $('mp-categoria').value = p ? p.categoria : (ui.categoria !== 'Todas' ? ui.categoria : '');
  $('mp-custo').value = p ? p.custo.toFixed(2) : '';
  $('mp-preco').value = p ? p.preco.toFixed(2) : '';
  $('mp-min').value = p ? p.estoqueMin : '';
  $('mp-estoque').value = '';
  $('mp-estoque-group').style.display = p ? 'none' : '';
  $('mp-estoque-info').textContent = p ? `Estoque atual: ${num(p.estoque)} un. Para repor, use a tela Entrada.` : '';
  $('mp-excluir').style.display = p ? '' : 'none';
  $('mp-erro').textContent = '';
  $('lista-categorias').innerHTML = categorias().map(c => `<option value="${escapeHtml(c)}">`).join('');
  previewMargem();
  abrirModal('modal-produto');
  if (!p) setTimeout(() => $('mp-nome').focus(), 50);
}

function previewMargem() {
  const custo = parseFloat($('mp-custo').value);
  const preco = parseFloat($('mp-preco').value);
  const el = $('mp-margem');
  if (!(preco > 0) || !(custo >= 0)) { el.innerHTML = ''; return; }
  const lucro = preco - custo;
  el.innerHTML = lucro >= 0
    ? `Margem: <b>${pct(lucro / preco)}</b> · lucro de <b>${brl(lucro)}</b> por unidade`
    : `<span style="color:var(--danger)">Atenção: o preço de venda está abaixo do custo.</span>`;
}

function salvarProduto() {
  const nome = $('mp-nome').value.trim().slice(0, 60);
  const categoria = $('mp-categoria').value.trim().slice(0, 40) || 'Diversos';
  const custo = parseFloat($('mp-custo').value);
  const preco = parseFloat($('mp-preco').value);
  const min = parseInt($('mp-min').value || '0', 10);
  const erro = msg => { $('mp-erro').textContent = msg; };

  if (!nome) return erro('Informe o nome do produto.');
  if (!(custo >= 0)) return erro('Informe o custo.');
  if (!(preco > 0)) return erro('Informe o preço de venda.');
  if (!(min >= 0)) return erro('O estoque mínimo não pode ser negativo.');
  const repetido = db.produtos.find(p => semAcento(p.nome) === semAcento(nome) && p.id !== ui.editandoId);
  if (repetido) return erro('Já existe um produto com esse nome.');

  if (ui.editandoId) {
    Object.assign(produtoPorId(ui.editandoId), { nome, categoria, custo: arred(custo), preco: arred(preco), estoqueMin: min });
    toast('Produto atualizado');
  } else {
    const estoque = Math.max(0, parseInt($('mp-estoque').value || '0', 10) || 0);
    db.produtos.push({ id: novoId(), nome, categoria, custo: arred(custo), preco: arred(preco), estoqueMin: min, estoque });
    toast('Produto cadastrado');
  }
  salvar();
  fecharModais();
  renderAba();
}

function excluirProduto() {
  const p = produtoPorId(ui.editandoId);
  if (!p) return;
  pedirConfirmacao('Excluir produto?', `"${p.nome}" sai da lista. As vendas e entradas já registradas continuam nos relatórios.`, 'Excluir', () => {
    db.produtos = db.produtos.filter(x => x.id !== p.id);
    salvar();
    toast('Produto excluído');
    renderAba();
  });
}

/* ══════════════════════════════════════════
   3. ENTRADA DE MERCADORIA
══════════════════════════════════════════ */
function renderEntrada(preselecionar) {
  const sel = $('e-produto');
  const atual = preselecionar ?? sel.value;
  sel.innerHTML = '<option value="">Escolha o produto…</option>' + categorias().map(c => {
    const itens = db.produtos.filter(p => p.categoria === c).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return `<optgroup label="${escapeHtml(c)}">${itens.map(p =>
      `<option value="${p.id}">${escapeHtml(p.nome)} (estoque ${num(p.estoque)})</option>`).join('')}</optgroup>`;
  }).join('');
  if (atual && produtoPorId(atual)) sel.value = String(atual);
  if (!$('e-data').value) $('e-data').value = dataInputHoje();
  $('e-data').max = dataInputHoje();
  if (preselecionar) {
    const p = produtoPorId(preselecionar);
    $('e-custo').value = p.custo.toFixed(2);
    $('e-qtd').value = Math.max(1, p.estoqueMin * 2 - p.estoque);
  }
  previewEntrada();

  const recentes = [...db.entradas].sort((a, b) => b.ts - a.ts).slice(0, 15);
  $('e-lista').innerHTML = recentes.length
    ? recentes.map(e => `
      <div class="mov-item">
        <div class="mov-main">
          <div class="mov-desc">${escapeHtml(e.nome)}</div>
          <div class="mov-meta">${fmtDia(e.ts)} · ${num(e.qtd)} un. × ${brl(e.custoUnit)}</div>
        </div>
        <div class="mov-right">
          <div class="mov-val neg">− ${brl(totalEntrada(e))}</div>
          <button class="undo-btn" data-action="desfazerEntrada" data-id="${e.id}">Desfazer</button>
        </div>
      </div>`).join('')
    : '<div class="empty-state">Nenhuma entrada registrada.</div>';
}

function previewEntrada() {
  const p = produtoPorId($('e-produto').value);
  const qtd = parseInt($('e-qtd').value, 10);
  const custo = parseFloat($('e-custo').value);
  const el = $('e-preview');
  if (!p || !(qtd > 0) || !(custo >= 0)) { el.innerHTML = ''; return; }
  const mudaCusto = Math.abs(custo - p.custo) >= 0.005;
  el.innerHTML = `Total pago: <b>${brl(qtd * custo)}</b><br>
    Estoque: ${num(p.estoque)} → <b>${num(p.estoque + qtd)}</b>
    ${mudaCusto ? `<br>O custo do produto passa de ${brl(p.custo)} para <b>${brl(custo)}</b> (nova margem ${pct(p.preco > 0 ? (p.preco - custo) / p.preco : 0)})` : ''}`;
}

function registrarEntrada() {
  const p = produtoPorId($('e-produto').value);
  const qtd = parseInt($('e-qtd').value, 10);
  const custo = parseFloat($('e-custo').value);
  const data = $('e-data').value;
  if (!p) return toast('Escolha o produto.', true);
  if (!(qtd > 0)) return toast('Informe a quantidade.', true);
  if (!(custo >= 0)) return toast('Informe o custo pago por unidade.', true);
  if (data && data > dataInputHoje()) return toast('A data não pode ser no futuro.', true);

  db.entradas.push({
    id: novoId(), produtoId: p.id, nome: p.nome, qtd,
    custoUnit: arred(custo), custoAnterior: p.custo, ts: dataInputParaTs(data),
  });
  p.estoque += qtd;
  p.custo = arred(custo);
  salvar();
  toast(`Entrada registrada: +${qtd} ${p.nome}`);
  $('e-produto').value = '';
  $('e-qtd').value = 1;
  $('e-custo').value = '';
  $('e-data').value = dataInputHoje();
  renderEntrada();
}

function desfazerEntrada(id) {
  const e = db.entradas.find(x => x.id === Number(id));
  if (!e) return;
  pedirConfirmacao('Desfazer entrada?', `${num(e.qtd)} un. de "${e.nome}" (${brl(totalEntrada(e))}) saem do estoque e do gasto.`, 'Desfazer', () => {
    const p = produtoPorId(e.produtoId);
    if (p) {
      p.estoque = Math.max(0, p.estoque - e.qtd);
      if (e.custoAnterior != null && p.custo === e.custoUnit) p.custo = e.custoAnterior;
    }
    db.entradas = db.entradas.filter(x => x.id !== e.id);
    salvar();
    toast('Entrada desfeita');
    renderAba();
  });
}

/* ══════════════════════════════════════════
   4. VENDA
══════════════════════════════════════════ */
function renderVenda() {
  document.querySelectorAll('#tab-venda .seg-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.modo === ui.vendaModo));
  $('v-modo-vender').hidden = ui.vendaModo !== 'vender';
  $('v-modo-lista').hidden = ui.vendaModo === 'vender';

  // Produtos mais vendidos nos últimos 30 dias aparecem primeiro
  const desde = Date.now() - 30 * 86400e3;
  const freq = {};
  db.vendas.forEach(v => { if (v.ts >= desde) freq[v.produtoId] = (freq[v.produtoId] || 0) + 1; });

  const termo = semAcento(ui.vendaBusca.trim());
  const lista = db.produtos
    .filter(p => !termo || semAcento(p.nome).includes(termo) || semAcento(p.categoria).includes(termo))
    .sort((a, b) => (freq[b.id] || 0) - (freq[a.id] || 0) || a.nome.localeCompare(b.nome, 'pt-BR'));

  $('v-grid').innerHTML = lista.length
    ? lista.map(p => `
      <button class="prod-tile" data-action="abrirVenda" data-id="${p.id}" ${p.estoque <= 0 ? 'disabled' : ''}>
        <span class="tile-name">${escapeHtml(p.nome)}</span>
        <span class="tile-bottom">
          <span class="tile-price">${brl(p.preco)}</span>
          <span class="tile-stock ${estoqueBaixo(p) ? 'baixo' : ''}">${p.estoque <= 0 ? 'Sem estoque' : num(p.estoque) + ' un.'}</span>
        </span>
      </button>`).join('')
    : '<div class="empty-state" style="grid-column:1/-1">Nenhum produto encontrado.</div>';

  const agora = new Date();
  const hoje0 = inicioDoDia(agora).getTime();
  const mes0 = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime();
  const mes1 = new Date(agora.getFullYear(), agora.getMonth() + 1, 1).getTime();
  const hoje = entre(db.vendas, hoje0, hoje0 + 86400e3).sort((a, b) => b.ts - a.ts);
  const mes = entre(db.vendas, mes0, mes1).sort((a, b) => b.ts - a.ts);
  $('v-seg-count').textContent = hoje.length || '';
  $('v-seg-mes').textContent = mes.length || '';
  if (ui.vendaModo === 'vender') return;

  const doMes = ui.vendaModo === 'mes';
  const vendas = doMes ? mes : hoje;
  const nomeMes = agora.toLocaleDateString('pt-BR', { month: 'long' });
  $('v-lista-titulo').textContent = doMes ? `Total de ${nomeMes}` : 'Total de hoje';
  $('v-hoje-total').textContent = brl(soma(vendas, totalVenda));
  $('v-pag-resumo').innerHTML = Object.entries(PAGAMENTOS).map(([k, nome]) =>
    `<div><span>${nome}</span><b>${brl(soma(vendas.filter(v => v.pagamento === k), totalVenda))}</b></div>`).join('');

  if (!vendas.length) {
    $('v-hoje-lista').innerHTML = `<div class="empty-state">${doMes ? 'Nenhuma venda neste mês ainda.' : 'Nenhuma venda hoje ainda.'}</div>`;
    return;
  }
  // No mês, as vendas ficam agrupadas por dia, com o total de cada dia
  let html = '', diaAtual = null;
  vendas.forEach(v => {
    const dia = inicioDoDia(v.ts).getTime();
    if (doMes && dia !== diaAtual) {
      diaAtual = dia;
      const doDia = vendas.filter(x => inicioDoDia(x.ts).getTime() === dia);
      const rotulo = dia === hoje0 ? 'Hoje' : dia === hoje0 - 86400e3 ? 'Ontem'
        : new Date(dia).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
      html += `<div class="dia-head"><span>${rotulo}</span><b>${brl(soma(doDia, totalVenda))}</b></div>`;
    }
    html += itemVenda(v);
  });
  $('v-hoje-lista').innerHTML = html;
}

function itemVenda(v) {
  return `
      <button class="mov-item mov-btn" data-action="editarVenda" data-id="${v.id}">
        <div class="mov-main">
          <div class="mov-desc">${v.qtd > 1 ? v.qtd + '× ' : ''}${escapeHtml(v.nome)}</div>
          <div class="mov-meta">${fmtHora(v.ts)} · ${PAGAMENTOS[v.pagamento]} · lucro ${brl(lucroVenda(v))}</div>
        </div>
        <div class="mov-right">
          <div class="mov-val">${brl(totalVenda(v))}</div>
          <span class="undo-btn">Editar</span>
        </div>
      </button>`;
}

function abrirVenda(id) {
  const p = produtoPorId(id);
  if (!p) return;
  ui.vendaEditId = null;
  ui.vendaProdutoId = p.id;
  ui.vendaQtd = 1;
  $('mv-label').textContent = 'Nova venda';
  $('mv-prod-wrap').hidden = true;
  $('mv-excluir').hidden = true;
  $('mv-ok').textContent = 'Confirmar venda';
  $('mv-erro').textContent = '';
  atualizarVenda();
  abrirModal('modal-venda');
}

/* Corrigir uma venda já lançada: produto, quantidade e pagamento */
function vendaEditada() { return ui.vendaEditId ? db.vendas.find(v => v.id === ui.vendaEditId) : null; }

// Quanto dá para vender: o estoque atual mais o que a venda em edição já tirou desse produto
function disponivelVenda(p) {
  const v = vendaEditada();
  return p.estoque + (v && v.produtoId === p.id ? v.qtd : 0);
}

// Na correção, o mesmo produto mantém o preço do momento da venda
function precoVenda(p) {
  const v = vendaEditada();
  return v && v.produtoId === p.id ? v.precoUnit : p.preco;
}

function editarVenda(id) {
  const v = db.vendas.find(x => x.id === Number(id));
  if (!v) return;
  ui.vendaEditId = v.id;
  ui.vendaProdutoId = v.produtoId;
  ui.vendaQtd = v.qtd;
  ui.vendaPag = v.pagamento;
  const opcoes = [...db.produtos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!produtoPorId(v.produtoId)) opcoes.unshift({ id: v.produtoId, nome: v.nome + ' (excluído)' });
  $('mv-produto').innerHTML = opcoes.map(p =>
    `<option value="${p.id}" ${p.id === v.produtoId ? 'selected' : ''}>${escapeHtml(p.nome)}</option>`).join('');
  const ehHoje = inicioDoDia(v.ts).getTime() === inicioDoDia(Date.now()).getTime();
  $('mv-label').textContent = ehHoje ? `Corrigir venda das ${fmtHora(v.ts)}` : `Corrigir venda de ${fmtDia(v.ts)} às ${fmtHora(v.ts)}`;
  $('mv-prod-wrap').hidden = false;
  $('mv-excluir').hidden = false;
  $('mv-ok').textContent = 'Salvar correção';
  $('mv-erro').textContent = '';
  atualizarVenda();
  abrirModal('modal-venda');
}

function atualizarVenda(mexerNoCampo = true) {
  const p = produtoPorId(ui.vendaProdutoId);
  if (!p) return;
  const disp = disponivelVenda(p);
  $('mv-nome').textContent = p.nome;
  $('mv-meta').textContent = `${brl(precoVenda(p))} a unidade · ${num(disp)} disponíveis`;
  if (mexerNoCampo) $('mv-qtd').value = ui.vendaQtd;
  $('mv-total').textContent = brl(ui.vendaQtd * precoVenda(p));
  document.querySelectorAll('.pag-btn').forEach(b => b.classList.toggle('active', b.dataset.pag === ui.vendaPag));
  $('mv-erro').textContent = ui.vendaQtd > disp ? `Só há ${num(disp)} em estoque.` : '';
}

function confirmarVenda() {
  if (ui.vendaEditId) return salvarCorrecaoVenda();
  const p = produtoPorId(ui.vendaProdutoId);
  if (!p) return;
  const qtd = ui.vendaQtd;
  if (!(qtd > 0)) return;
  if (qtd > p.estoque) { $('mv-erro').textContent = `Só há ${num(p.estoque)} em estoque.`; return; }

  db.vendas.push({
    id: novoId(), produtoId: p.id, nome: p.nome, qtd,
    precoUnit: p.preco, custoUnit: p.custo, pagamento: ui.vendaPag, ts: Date.now(),
  });
  p.estoque -= qtd;
  salvar();
  fecharModais();
  toast(`Venda registrada: ${brl(qtd * p.preco)} no ${PAGAMENTOS[ui.vendaPag]}`);
  renderVenda();
}

function salvarCorrecaoVenda() {
  const v = vendaEditada();
  const p = produtoPorId(ui.vendaProdutoId);
  if (!v) return fecharModais();
  if (!p) { $('mv-erro').textContent = 'Escolha um produto que ainda existe.'; return; }
  const qtd = ui.vendaQtd;
  if (!(qtd > 0)) return;
  if (qtd > disponivelVenda(p)) { $('mv-erro').textContent = `Só há ${num(disponivelVenda(p))} em estoque.`; return; }

  // devolve ao estoque o que a venda tinha tirado e tira de novo com os dados corrigidos
  const antigo = produtoPorId(v.produtoId);
  if (antigo) antigo.estoque += v.qtd;
  if (p.id !== v.produtoId) { v.precoUnit = p.preco; v.custoUnit = p.custo; }
  v.produtoId = p.id;
  v.nome = p.nome;
  v.qtd = qtd;
  v.pagamento = ui.vendaPag;
  p.estoque -= qtd;
  salvar();
  fecharModais();
  toast('Venda corrigida');
  renderAba();
}

function excluirVenda() {
  const id = ui.vendaEditId;
  fecharModais();
  desfazerVenda(id);
}

function desfazerVenda(id) {
  const v = db.vendas.find(x => x.id === Number(id));
  if (!v) return;
  pedirConfirmacao('Excluir esta venda?', `${v.qtd}× "${v.nome}" (${brl(totalVenda(v))}) sai das vendas e volta para o estoque.`, 'Excluir', () => {
    const p = produtoPorId(v.produtoId);
    if (p) p.estoque += v.qtd;
    db.vendas = db.vendas.filter(x => x.id !== v.id);
    salvar();
    toast('Venda excluída');
    renderAba();
  });
}

/* ══════════════════════════════════════════
   5. RELATÓRIOS
══════════════════════════════════════════ */
function renderRelatorios() {
  document.querySelectorAll('#r-periodo .chip').forEach(c =>
    c.classList.toggle('active', String(c.dataset.dias) === String(ui.periodo)));

  const { ini, fim } = periodoAtual();
  const vendas = entre(db.vendas, ini, fim);
  const entradas = entre(db.entradas, ini, fim);
  const fat = soma(vendas, totalVenda);
  const lucro = soma(vendas, lucroVenda);

  $('r-fat').textContent = brl(fat);
  $('r-lucro').textContent = brl(lucro);
  $('r-gasto').textContent = brl(soma(entradas, totalEntrada));
  $('r-margem').textContent = fat > 0 ? pct(lucro / fat) : '—';

  // Lucro por dia
  const dias = [];
  for (let t = ini; t < fim; t += 86400e3) {
    const d0 = inicioDoDia(t).getTime();
    const vs = entre(vendas, d0, d0 + 86400e3);
    dias.push({ ts: d0, lucro: soma(vs, lucroVenda), fat: soma(vs, totalVenda), n: vs.length });
  }
  const melhor = dias.reduce((a, b) => (b.lucro > a.lucro ? b : a), dias[0]);
  const media = dias.length ? soma(dias, d => d.lucro) / dias.length : 0;
  $('r-dia-sub').textContent = `Média de ${brl(media)} por dia · melhor dia ${fmtDia(melhor.ts)} (${brl(melhor.lucro)})`;
  graficoBarras($('r-chart-dia'), dias.map((d, i) => ({
    valor: d.lucro,
    rotulo: (dias.length <= 10 || i % Math.ceil(dias.length / 6) === 0 || i === dias.length - 1) ? fmtDia(d.ts) : '',
    dica: `<b>${fmtDia(d.ts)}</b><br>Lucro ${brl(d.lucro)}<br>Vendas ${brl(d.fat)} (${d.n})`,
    destaque: d.ts === melhor.ts,
  })), { series: [{ cor: 'var(--roxo)' }], altura: 170, rotuloValor: false });
  $('r-tabela-dia').innerHTML = `<table><thead><tr><th>Dia</th><th>Vendas</th><th>Lucro</th></tr></thead><tbody>${
    [...dias].reverse().map(d => `<tr><td>${fmtDia(d.ts)}</td><td>${brl(d.fat)}</td><td>${brl(d.lucro)}</td></tr>`).join('')
  }</tbody></table>`;

  // Por mês (todos os meses com movimento — não depende do filtro de período)
  const meses = {};
  const mes = k => (meses[k] ??= { fat: 0, lucro: 0, gasto: 0, primeiro: Infinity });
  db.vendas.forEach(v => { const m = mes(chaveMes(v.ts)); m.fat += totalVenda(v); m.lucro += lucroVenda(v); m.primeiro = Math.min(m.primeiro, v.ts); });
  db.entradas.forEach(e => { const m = mes(chaveMes(e.ts)); m.gasto += totalEntrada(e); m.primeiro = Math.min(m.primeiro, e.ts); });
  const chaves = Object.keys(meses).sort().slice(-6);
  const mesAtual = chaveMes(Date.now());
  const parcial = chaves.filter(k => new Date(meses[k].primeiro).getDate() > 1 || k === mesAtual);
  $('r-mes-sub').textContent = parcial.length
    ? 'Meses incompletos: ' + parcial.map(k => k === mesAtual ? `${nomeMes(k)} até hoje` : `${nomeMes(k)} desde ${fmtDia(meses[k].primeiro)}`).join(' · ')
    : 'Lucro de cada mês';

  graficoBarras($('r-chart-mes'), chaves.map(k => ({
    valor: meses[k].lucro,
    rotulo: nomeMes(k, true),
    dica: `<b>${nomeMes(k)}</b><br>Lucro ${brl(meses[k].lucro)}<br>Faturamento ${brl(meses[k].fat)}`,
  })), { series: [{ cor: 'var(--roxo)' }], altura: 150, rotuloValor: true });

  graficoBarras($('r-chart-gxf'), chaves.map(k => ({
    valores: [meses[k].fat, meses[k].gasto],
    rotulo: nomeMes(k, true),
    dica: `<b>${nomeMes(k)}</b><br>Faturamento ${brl(meses[k].fat)}<br>Gasto ${brl(meses[k].gasto)}`,
  })), { series: [{ cor: 'var(--roxo)' }, { cor: 'var(--coral)' }], altura: 170, rotuloValor: true });
  $('r-gxf-resumo').innerHTML = `<div class="gxf-resumo">${chaves.map(k => {
    const sobra = meses[k].fat - meses[k].gasto;
    return `<div class="gxf-linha"><span>${nomeMes(k)}: vendas − mercadoria</span><b class="${sobra < 0 ? 'neg' : ''}">${sobra < 0 ? '− ' : ''}${brl(Math.abs(sobra))}</b></div>`;
  }).join('')}</div>`;

  // Mais vendidos no período
  const porProduto = {};
  vendas.forEach(v => {
    const x = (porProduto[v.produtoId] ??= { nome: v.nome, qtd: 0, fat: 0, lucro: 0 });
    x.qtd += v.qtd; x.fat += totalVenda(v); x.lucro += lucroVenda(v);
  });
  const top = Object.values(porProduto).sort((a, b) => b.qtd - a.qtd).slice(0, 6);
  const maxQ = top[0]?.qtd || 1;
  $('r-top').innerHTML = top.length
    ? top.map((t, i) => `
      <div class="top-item">
        <div class="top-row"><span>${i + 1}. ${escapeHtml(t.nome)}</span><span>${num(t.qtd)} un. · ${brl(t.fat)}</span></div>
        <div class="top-track"><div class="top-bar" style="width:${(t.qtd / maxQ) * 100}%"></div></div>
      </div>`).join('')
    : '<div class="empty-state">Sem vendas no período.</div>';
}

/* ── Gráfico de barras em SVG (uma ou duas séries), com dica ao tocar ── */
function valorRedondo(max) {
  if (max <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / exp;
  const passo = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return passo * exp;
}

function caminhoBarra(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function graficoBarras(el, pontos, { series, altura, rotuloValor }) {
  const W = 340, H = altura, padL = 40, padT = rotuloValor ? 18 : 8, padB = 22;
  const plotW = W - padL, plotH = H - padT - padB;
  const valoresDe = p => p.valores ?? [p.valor];
  const maxV = valorRedondo(Math.max(0, ...pontos.flatMap(valoresDe)));
  const y = v => padT + plotH - (Math.max(0, v) / maxV) * plotH;

  const n = pontos.length || 1;
  const slot = plotW / n;
  const nS = series.length;
  const grupoW = Math.min(slot * (n > 12 ? 0.72 : 0.6), nS === 1 ? 44 : 80);
  const gap = nS > 1 ? 2 : 0;
  const barW = (grupoW - gap * (nS - 1)) / nS;

  let svg = '';
  [0, 0.5, 1].forEach(f => {
    const v = maxV * f;
    const yy = y(v);
    svg += `<line class="grid" x1="${padL}" x2="${W}" y1="${yy}" y2="${yy}"/>`;
    svg += `<text class="axis-label" x="${padL - 6}" y="${yy + 3}" text-anchor="end">${brlCurto(v).replace('R$ ', '')}</text>`;
  });

  pontos.forEach((p, i) => {
    const cx = padL + slot * i + slot / 2;
    const x0 = cx - grupoW / 2;
    valoresDe(p).forEach((v, s) => {
      const x = x0 + s * (barW + gap);
      const top = y(v);
      svg += `<path class="bar" data-i="${i}" d="${caminhoBarra(x, top, barW, padT + plotH - top, Math.min(4, barW / 2))}" fill="${series[s].cor}"/>`;
      if (rotuloValor && v > 0) {
        svg += `<text class="value-label" x="${x + barW / 2}" y="${top - 5}" text-anchor="middle">${brlCurto(v).replace('R$ ', '')}</text>`;
      }
    });
    if (p.rotulo) svg += `<text class="axis-label" x="${cx}" y="${H - 6}" text-anchor="middle">${escapeHtml(p.rotulo)}</text>`;
    svg += `<rect class="hit" data-i="${i}" x="${padL + slot * i}" y="0" width="${slot}" height="${padT + plotH}"/>`;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras">${svg}</svg><div class="chart-tip"></div>`;

  const tip = el.querySelector('.chart-tip');
  const svgEl = el.querySelector('svg');
  const mostrar = ev => {
    const alvo = ev.target.closest('[data-i]');
    if (!alvo) return esconder();
    const i = Number(alvo.dataset.i);
    el.classList.add('hovering');
    el.querySelectorAll('.bar').forEach(b => b.classList.toggle('on', Number(b.dataset.i) === i));
    tip.innerHTML = pontos[i].dica;
    const escala = svgEl.getBoundingClientRect().width / W;
    const cx = (padL + slot * i + slot / 2) * escala;
    const topo = y(Math.max(...valoresDe(pontos[i]))) * escala;
    const larg = tip.offsetWidth;
    const elW = el.clientWidth;
    tip.style.left = Math.min(Math.max(cx, larg / 2), elW - larg / 2) + 'px';
    tip.style.top = Math.max(topo - 8, tip.offsetHeight) + 'px';
    tip.classList.add('show');
  };
  const esconder = () => {
    el.classList.remove('hovering');
    el.querySelectorAll('.bar.on').forEach(b => b.classList.remove('on'));
    tip.classList.remove('show');
  };
  svgEl.addEventListener('pointermove', mostrar);
  svgEl.addEventListener('pointerdown', mostrar);
  svgEl.addEventListener('pointerleave', esconder);
}

/* ══════════════════════════════════════════
   MODAIS
══════════════════════════════════════════ */
function abrirModal(id) { $(id).classList.add('open'); }
function fecharModais() {
  document.querySelectorAll('.modal-bg.open').forEach(m => m.classList.remove('open'));
  ui.confirmar = null;
}
function pedirConfirmacao(titulo, desc, botao, acao) {
  fecharModais();
  $('mc-titulo').textContent = titulo;
  $('mc-desc').textContent = desc;
  $('mc-ok').textContent = botao;
  ui.confirmar = acao;
  abrirModal('modal-confirm');
}

function restaurarExemplo() {
  const desc = DEMO_COMPLETA
    ? 'Tudo será substituído pelos 15 produtos e 30 dias de exemplo.'
    : 'Tudo o que você cadastrou neste aparelho será apagado e o app volta ao começo, com 8 produtos de exemplo.';
  pedirConfirmacao('Recomeçar do início?', desc, 'Recomeçar', () => {
    db = dadosIniciais();
    salvar();
    toast('App recomeçado do início');
    renderAba();
  });
}

/* ══════════════════════════════════════════
   EVENTOS
══════════════════════════════════════════ */
function handleAction(action, t) {
  const id = t.dataset.id;
  const acoes = {
    goTab: () => { if (t.dataset.tab === 'venda') ui.vendaModo = 'vender'; irPara(t.dataset.tab); },
    repor: () => { irPara('entrada'); renderEntrada(Number(id)); },
    categoria: () => { ui.categoria = t.dataset.cat; renderProdutos(); },
    novoProduto: () => abrirProduto(null),
    editarProduto: () => abrirProduto(Number(id)),
    salvarProduto,
    excluirProduto,
    entradaQtd: () => {
      const v = Math.max(1, (parseInt($('e-qtd').value, 10) || 0) + Number(t.dataset.dir));
      $('e-qtd').value = v;
      previewEntrada();
    },
    registrarEntrada,
    desfazerEntrada: () => desfazerEntrada(id),
    abrirVenda: () => abrirVenda(Number(id)),
    vendaQtd: () => { ui.vendaQtd = Math.max(1, ui.vendaQtd + Number(t.dataset.dir)); atualizarVenda(); },
    vendaPag: () => { ui.vendaPag = t.dataset.pag; atualizarVenda(); },
    confirmarVenda,
    desfazerVenda: () => desfazerVenda(id),
    editarVenda: () => editarVenda(id),
    excluirVenda,
    vendaModo: () => { ui.vendaModo = t.dataset.modo; renderVenda(); },
    verVendasHoje: () => { ui.vendaModo = 'hoje'; irPara('venda'); },
    periodo: () => { ui.periodo = t.dataset.dias === 'mes' ? 'mes' : Number(t.dataset.dias); renderRelatorios(); },
    restaurar: restaurarExemplo,
    fecharModais,
    confirmarOk: () => { const acao = ui.confirmar; fecharModais(); acao?.(); },
  };
  acoes[action]?.();
}

function bindEvents() {
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-action]');
    if (!t || t.disabled) return;
    ev.preventDefault();
    handleAction(t.dataset.action, t);
  });

  // Tocar fora da folha fecha o modal
  document.querySelectorAll('.modal-bg').forEach(bg =>
    bg.addEventListener('click', ev => { if (ev.target === bg) fecharModais(); }));
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') fecharModais(); });

  $('p-busca').addEventListener('input', ev => { ui.busca = ev.target.value; renderProdutos(); });
  $('v-busca').addEventListener('input', ev => { ui.vendaBusca = ev.target.value; renderVenda(); });

  ['mp-custo', 'mp-preco'].forEach(id => $(id).addEventListener('input', previewMargem));

  $('e-produto').addEventListener('change', () => {
    const p = produtoPorId($('e-produto').value);
    if (p) $('e-custo').value = p.custo.toFixed(2);
    previewEntrada();
  });
  ['e-qtd', 'e-custo'].forEach(id => $(id).addEventListener('input', previewEntrada));

  $('mv-qtd').addEventListener('input', ev => {
    ui.vendaQtd = Math.max(1, parseInt(ev.target.value, 10) || 1);
    atualizarVenda(false);
  });
  $('mv-produto').addEventListener('change', ev => {
    ui.vendaProdutoId = Number(ev.target.value);
    atualizarVenda();
  });
}

function iniciar() {
  carregar();
  $('hoje-label').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  bindEvents();
  irPara('inicio');
}

iniciar();
