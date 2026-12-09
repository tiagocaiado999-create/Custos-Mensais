// @ts-check
  var STORAGE_KEY = 'custos-mensais-pessoas-v2';
  /**
   * Tipos dos dados (só documentação: o VS Code mostra-os ao passar o rato; não há build).
   * @typedef {{ id: string, nome: string, valor: number, categoria?: string, data?: string, fatura?: string, recuperada?: string }} Item
   * @typedef {{ salario: number, fixo: Item[], opcional: Item[], poupanca: Item[], investido: Item[], receitas?: Item[] }} Mes
   *   receitas = histórico das receitas lançadas no botão «+ Receita» (o valor já está somado ao salário; dados antigos não têm o campo)
   * @typedef {{ id: string, nome: string, valor: number, data?: string, ticker?: string }} Ativo
   * @typedef {{ ativos: Ativo[], retirados: object[] }} Investimentos
   * @typedef {{ tiago: Object<string, Mes>, claudia: Object<string, Mes>, casalOpcional: Object<string, Mes>,
   *   lojas: Object<string, { nome: string, categoria?: string }>,
   *   investimentos: { tiago: Investimentos, claudia: Investimentos, casal: Investimentos },
   *   orcamentos: { tiago: Object<string, number>, claudia: Object<string, number>, casal: Object<string, number> } }} Dados
   */
  var meses = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  var mesesAbrev = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  var nomesPessoa = { tiago:'Tiago', claudia:'Cláudia', casal:'Casal' };
  var CATEGORIAS = [
    { id:'comida', nome:'Comida' },
    { id:'restaurante', nome:'Restaurante' },
    { id:'lazer', nome:'Lazer' },
    { id:'transporte', nome:'Transporte' },
    { id:'saude', nome:'Saúde' },
    { id:'compras', nome:'Compras' },
    { id:'prendas', nome:'Prendas' },
    { id:'outros', nome:'Outros' }
  ];
  // Ícone (emoji) de cada categoria. Texto fixo do código, sem texto do utilizador: seguro para innerHTML.
  var ICONES_CAT = { comida: '🍴', restaurante: '🍔', lazer: '🎟️', transporte: '🚗', saude: '❤️', compras: '🛍️', prendas: '🎁', outros: '📦' };
  function iconeCategoria(id){
    return '<span class="ic-cat" aria-hidden="true">' + (ICONES_CAT[id] || ICONES_CAT.outros) + '</span>';
  }
  function nomeCategoria(id){
    var c = CATEGORIAS.filter(function(c){ return c.id === id; })[0];
    return c ? c.nome : 'Outros';
  }
  function hojeISO(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function formatarData(iso){
    if(!iso) return '';
    var p = iso.split('-');
    if(p.length !== 3) return '';
    return p[2] + '/' + p[1];
  }

  var agora = new Date();
  var anoAtual = agora.getFullYear();
  var mesAtual = agora.getMonth();
  var pessoaAtual = 'tiago';

  /** @param {number} ano @param {number} mes mês de 0 a 11 @returns {string} 'AAAA-MM' */
  function chave(ano, mes){ return ano + '-' + String(mes+1).padStart(2,'0'); }
  function mesVazio(){ return { salario: 0, fixo: [], opcional: [], poupanca: [], investido: [] }; }
  function uid(){ return 'x' + Math.random().toString(36).slice(2,9); }
  // escapa texto escrito pelo utilizador antes de o pôr em innerHTML
  /** @param {*} s @returns {string} */
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  /** @param {number} n @returns {string} */
  function euros(n){ return new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(n||0); }
  /** @param {Item[]} lista @returns {number} */
  function somaLista(lista){ return lista.reduce(function(s,i){ return s + (Number(i.valor)||0); }, 0); }

  // ---------- Receitas ----------
  // Uma receita soma-se ao salário do mês (assim os totais de sempre continuam certos) e fica registada em m.receitas,
  // para se saber quanto entrou, quando e porquê. Apagar tira-a da lista e desconta-a do salário (nunca abaixo de 0), menos as recuperadas das cópias.
  /** @param {*} m mês da pessoa @param {number} valor @param {string} nome @param {string} data @returns {Item} */
  function registarReceita(m, valor, nome, data){
    var r = { id: uid(), nome: nome || 'Receita', valor: valor, data: data || '' };
    m.salario = Math.round(((Number(m.salario) || 0) + valor) * 100) / 100;
    if(!Array.isArray(m.receitas)) m.receitas = [];
    m.receitas.push(r);
    return r;
  }
  /** @param {*} m @param {string} id @returns {boolean} true se apagou */
  function apagarReceita(m, id){
    var lista = Array.isArray(m.receitas) ? m.receitas : [];
    var i = lista.findIndex(function(r){ return r.id === id; });
    if(i < 0) return false;
    var r = lista.splice(i, 1)[0];
    if(r.recuperada) return true;   // recuperada das cópias: nunca mexeu no salário, só sai o registo
    m.salario = Math.max(0, Math.round(((Number(m.salario) || 0) - (Number(r.valor) || 0)) * 100) / 100);
    return true;
  }

  // Receitas lançadas antes de haver registo: só ficaram somadas ao salário. As cópias de hora a hora (/api/backups?salarios=1)
  // mostram o salário de cada mês ao longo do tempo; cada subida (sem contar as receitas já registadas) é uma receita
  // candidata, entre duas cópias. pontos = [{ quando, salarios: { tiago: { 'AAAA-MM': { s, r } } } }] por ordem.
  /** @param {*[]} pontos @param {string} pessoa @param {string} k 'AAAA-MM' @param {Item[]} [registadas] receitas do mês
   *  @returns {{ valor: number, de: string, ate: string, chave: string }[]} */
  function receitasNasCopias(pontos, pessoa, k, registadas){
    var feitas = {};
    (registadas || []).forEach(function(r){ if(r && r.recuperada) feitas[r.recuperada] = 1; });
    var out = [], antes = null;
    (pontos || []).forEach(function(p, i){
      var x = p && p.salarios && p.salarios[pessoa] && p.salarios[pessoa][k];
      var val = x ? (Number(x.s) || 0) - (Number(x.r) || 0) : 0;
      if(i > 0){
        var dif = Math.round((val - antes) * 100) / 100;
        var ch = pontos[i - 1].quando + '|' + p.quando;
        if(dif >= 0.01 && !feitas[ch]) out.push({ valor: dif, de: pontos[i - 1].quando, ate: p.quando, chave: ch });
      }
      antes = val;
    });
    return out;
  }
  /** Regista uma receita encontrada nas cópias: já está no salário, por isso o salário não muda.
   *  @param {*} m @param {number} valor @param {string} data @param {string} chave @param {string} [nome] @returns {Item} */
  function recuperarReceita(m, valor, data, chave, nome){
    var r = { id: uid(), nome: nome || 'Receita (recuperada)', valor: valor, data: data || '', recuperada: chave };
    if(!Array.isArray(m.receitas)) m.receitas = [];
    m.receitas.push(r);
    return r;
  }

  function investVazio(){ return { ativos: [], retirados: [] }; }
  var dadosDefault = { tiago:{}, claudia:{}, casalOpcional:{}, lojas:{}, investimentos:{ tiago: investVazio(), claudia: investVazio(), casal: investVazio() }, orcamentos:{ tiago:{}, claudia:{}, casal:{} } };

  // ---------- Orçamentos por categoria ----------
  // dados.orcamentos[pessoa][categoria] = limite mensal em euros (sem a chave = sem limite). O casal tem os seus próprios limites.
  var ORC_PERTO = 0.8;   // a partir de 80% do limite avisa que está perto
  /**
   * Compara o gasto de uma categoria com o seu limite mensal.
   * @param {number} gasto @param {*} limite
   * @returns {{ limite: number, pct: number, resto: number, estado: 'ok'|'perto'|'acima' } | null} null quando não há limite
   */
  function estadoOrcamento(gasto, limite){
    var lim = Number(limite);
    if(!(lim > 0)) return null;
    var g = Number(gasto) || 0;
    var resto = Math.round((lim - g) * 100) / 100;
    return { limite: lim, pct: Math.round(g / lim * 100), resto: resto, estado: resto < 0 ? 'acima' : (g >= lim * ORC_PERTO ? 'perto' : 'ok') };
  }

  // Armazenamento partilhado (api/data.js + Redis) com versões: cada gravação junta as alterações em vez de substituir tudo.
  var guardarTimer = null;
  var statusEl = null;

  function migrarItens(lista){
    (lista || []).forEach(function(item){
      if(!item.categoria) item.categoria = 'outros';
      if(item.data === undefined) item.data = '';
    });
  }
  /** Migra dados antigos para a estrutura atual. @param {*} d @returns {Dados} */
  function normalizar(d){
    if(!d) d = {};
    if(!d.tiago) d.tiago = {};
    if(!d.claudia) d.claudia = {};
    if(!d.casalOpcional) d.casalOpcional = {};
    if(!d.lojas) d.lojas = {};
    if(!d.investimentos || Array.isArray(d.investimentos.ativos)){
      var antigo = d.investimentos;
      d.investimentos = { tiago: antigo || investVazio(), claudia: investVazio(), casal: investVazio() };
    }
    if(!d.investimentos.tiago) d.investimentos.tiago = investVazio();
    if(!d.investimentos.claudia) d.investimentos.claudia = investVazio();
    if(!d.investimentos.casal) d.investimentos.casal = investVazio();
    // orçamentos: dados antigos não têm o campo; limites que não sejam um número positivo são retirados
    if(!d.orcamentos || typeof d.orcamentos !== 'object' || Array.isArray(d.orcamentos)) d.orcamentos = {};
    ['tiago','claudia','casal'].forEach(function(p){
      var o = d.orcamentos[p];
      if(!o || typeof o !== 'object' || Array.isArray(o)) o = d.orcamentos[p] = {};
      Object.keys(o).forEach(function(c){ if(!(Number(o[c]) > 0)) delete o[c]; else o[c] = Number(o[c]); });
    });
    ['tiago','claudia'].forEach(function(p){
      Object.keys(d[p]).forEach(function(k){
        migrarItens(d[p][k].fixo);
        migrarItens(d[p][k].opcional);
        if(!d[p][k].poupanca) d[p][k].poupanca = [];
        if(!d[p][k].investido) d[p][k].investido = [];
      });
    });
    Object.keys(d.casalOpcional).forEach(function(k){
      migrarItens(d.casalOpcional[k].opcional);
      if(!d.casalOpcional[k].poupanca) d.casalOpcional[k].poupanca = [];
      if(!d.casalOpcional[k].investido) d.casalOpcional[k].investido = [];
    });
    ['tiago','claudia','casal'].forEach(function(p){
      (d.investimentos[p].ativos || []).forEach(function(i){
        if(i.data === undefined) i.data = '';
        if(i.valorAtual === undefined) i.valorAtual = '';
        if(i.ticker === undefined) i.ticker = '';
        if(i.precoCompra === undefined) i.precoCompra = '';
      });
      (d.investimentos[p].retirados || []).forEach(function(i){
        if(i.dataInvestido === undefined) i.dataInvestido = '';
        if(i.data === undefined) i.data = '';
      });
    });
    return d;
  }

  // ---------- Estado visual das categorias (só neste dispositivo) ----------
  var UI_KEY = 'custos-mensais-ui-cats';
  var catAbertas = {};
  try{ catAbertas = JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {}; }catch(e){ catAbertas = {}; }
  function catAberta(tipo, id){ return !!catAbertas[tipo + ':' + id]; }
  function setCatAberta(tipo, id, aberta){
    catAbertas[tipo + ':' + id] = !!aberta;
    try{ localStorage.setItem(UI_KEY, JSON.stringify(catAbertas)); }catch(e){}
  }

  // Procuram sempre nos dados atuais (os dados podem ser substituídos por uma sincronização)
  function investAtual(){ return dados.investimentos[pessoaAtual]; }
  function acharAtivo(id){ return investAtual().ativos.filter(function(i){ return i.id === id; })[0]; }

