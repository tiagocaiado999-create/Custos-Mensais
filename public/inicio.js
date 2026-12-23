// @ts-check
// Início e navegação (index.html): cartão do mês, quem gastou o quê (Casal), últimos movimentos, barra de baixo e painel «Mais».
// Usa a lógica que já existe (mostrarTab, vistaMes, renderTudo).
(function(){
  var TITULOS = { poupanca: 'Poupança', extrato: 'Extrato', grafico: 'Análise', investimentos: 'Investimentos', pesquisar: 'Pesquisar', faturas: 'Faturas' };

  // ---------- Cartão do mês: quanto sobra, quanto dá por dia e para onde foi ----------
  function criar(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt !== undefined) e.textContent = txt; return e; }
  function centimos(n){ return Math.round(n * 100) / 100 || 0; }   // «|| 0» evita -0,00
  function desenharCartao(){
    var v = vistaMes(pessoaAtual, anoAtual, mesAtual), casal = pessoaAtual === 'casal';
    var partes = [
      { nome: 'Fixos', v: somaLista(v.fixo), cls: 'p-fixo', href: '#extrato', filtro: 'fixo' },
      { nome: 'Opcionais', v: somaLista(v.opcional), cls: 'p-opc', href: '#extrato', filtro: 'opcional' },
      { nome: 'Poupança', v: somaLista(v.poupanca), cls: 'p-poup', href: '#poupanca' },
      { nome: 'Investido', v: somaLista(v.investido), cls: 'p-inv', href: '#extrato', filtro: 'todos', seccao: 'secaoInvestido' }
    ];
    var saiu = partes.reduce(function(s, i){ return s + i.v; }, 0), entrou = Number(v.salario) || 0, saldo = centimos(entrou - saiu);
    var hoje = new Date(), dif = (anoAtual - hoje.getFullYear()) * 12 + mesAtual - hoje.getMonth();
    byId('cartaoMes').classList.toggle('negativo', saldo < 0);
    byId('cmEtiqueta').textContent = saldo < 0 ? (casal ? 'Gastaram mais do que entrou' : 'Gastaste mais do que entrou') : dif < 0 ? 'Sobrou neste mês' : casal ? 'Ainda podem gastar' : 'Ainda podes gastar';
    byId('cmValor').textContent = euros(saldo);
    var dia = byId('cmDia'); dia.textContent = '';
    if(entrou <= 0){ dia.textContent = 'Falta o salário deste mês. '; var a = criar('a', '', 'Escrever'); a.href = '#extrato'; dia.appendChild(a); }
    else if(dif === 0 && saldo > 0){
      var faltam = new Date(anoAtual, mesAtual + 1, 0).getDate() - hoje.getDate() + 1;   // conta com o dia de hoje
      dia.appendChild(criar('b', '', euros(Math.floor(saldo / faltam * 100) / 100) + ' por dia'));
      dia.appendChild(document.createTextNode(faltam === 1 ? ' (último dia do mês)' : ' até ao fim do mês'));
    } else dia.textContent = 'Entraram ' + euros(entrou) + ', saíram ' + euros(saiu);
    var barra = byId('cmBarra'), leg = byId('cmPartes'); barra.textContent = ''; leg.textContent = '';
    var total = Math.max(entrou, saiu);
    partes.forEach(function(i){
      if(i.v > 0){ var seg = criar('i', i.cls); seg.style.flexGrow = String(i.v / total); barra.appendChild(seg); }
      var l = criar('a', 'cm-parte'); l.href = i.href;
      l.appendChild(criar('i', i.cls)); l.appendChild(criar('span', '', i.nome)); l.appendChild(criar('b', '', euros(i.v)));
      if(i.filtro) l.addEventListener('click', function(){ movEscolher(i.filtro); irPara = i.seccao || ''; });
      leg.appendChild(l);
    });
    if(saldo > 0){ var resto = criar('i', 'p-resto'); resto.style.flexGrow = String(saldo / total); barra.appendChild(resto); }
  }

  // ---------- Quem gastou o quê (só no Casal): a largura segue o valor, com um mínimo para o texto caber ----------
  function desenharQuemGastou(){
    var cont = byId('quemGastou');
    cont.hidden = pessoaAtual !== 'casal'; cont.textContent = '';
    if(cont.hidden) return;
    var k = ['tiago', 'claudia'].map(function(p){
      var v = vistaMes(p, anoAtual, mesAtual);
      return { p: p, gasto: somaLista(v.fixo) + somaLista(v.opcional), guardou: somaLista(v.poupanca) + somaLista(v.investido) };
    });
    var soma = k[0].gasto + k[1].gasto, parte = soma > 0 ? Math.min(0.62, Math.max(0.38, k[0].gasto / soma)) : 0.5;
    cont.appendChild(criar('h2', '', 'Quem gastou o quê'));
    var fila = criar('div', 'qg-fila');
    k.forEach(function(x, i){
      var b = criar('button', 'qg ' + x.p); b.type = 'button'; b.style.flexGrow = String(i ? 1 - parte : parte);
      b.setAttribute('aria-label', 'Ver ' + nomesPessoa[x.p] + ': gastou ' + euros(x.gasto) + ', guardou ' + euros(x.guardou));
      b.appendChild(criar('span', '', nomesPessoa[x.p])); b.appendChild(criar('b', '', euros(x.gasto))); b.appendChild(criar('small', '', 'guardou ' + euros(x.guardou)));
      b.addEventListener('click', function(){ var t = /** @type {any} */ (document.querySelector('.pessoa-tabs button[data-p="' + x.p + '"]')); t.click(); t.focus(); });
      fila.appendChild(b);
    });
    cont.appendChild(fila);
    var junto = somaLista(casalOpcionalMes(anoAtual, mesAtual).opcional);
    if(junto > 0) cont.appendChild(criar('p', 'qg-junto', 'Mais ' + euros(junto) + ' em gastos conjuntos'));
  }

  // ---------- Recentes: os 6 últimos movimentos do mês (gastos e receitas, por data) ----------
  function desenharRecentes(){
    var cont = document.getElementById('recentesLista');
    if(!cont || typeof vistaMes !== 'function') return;
    var v = vistaMes(pessoaAtual, anoAtual, mesAtual);
    var receitas = v.receitas.map(function(i){ i.receita = true; return i; });
    var lista = v.fixo.concat(v.opcional, receitas).map(function(i, k){ i.ordem = k; return i; })
      .sort(function(a, b){ return (b.data || '').localeCompare(a.data || '') || b.ordem - a.ordem; }).slice(0, 6);
    cont.textContent = '';
    if(!lista.length){ var vazio = document.createElement('div'); vazio.className = 'rec-vazio'; vazio.textContent = 'Ainda sem gastos neste mês.'; cont.appendChild(vazio); return; }
    var hoje = hojeISO();
    var ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
    var ontemISO = ontem.getFullYear() + '-' + String(ontem.getMonth() + 1).padStart(2, '0') + '-' + String(ontem.getDate()).padStart(2, '0');
    lista.forEach(function(i){
      var linha = document.createElement('a');
      linha.href = '#extrato'; linha.className = 'rec';
      var quando = i.data === hoje ? 'Hoje' : i.data === ontemISO ? 'Ontem' : formatarData(i.data);
      var ic = document.createElement('div'); ic.className = 'rec-ic';
      if(i.receita) { ic.innerHTML = iconeCategoria('receita'); ic.className += ' entrada'; }   // SVG fixo do código
      else ic.innerHTML = iconeCategoria(i.categoria || 'outros');   // SVG fixo do código
      var txt = document.createElement('div'); txt.className = 'rec-txt';
      var n = document.createElement('b'); n.textContent = i.nome || (i.receita ? 'Receita' : nomeCategoria(i.categoria));
      var s = document.createElement('span'); s.textContent = (quando ? quando + ' · ' : '') + (i.receita ? 'Receita' : nomeCategoria(i.categoria));
      txt.appendChild(n); txt.appendChild(s);
      var val = document.createElement('div'); val.className = 'rec-val' + (i.receita ? ' entrada' : '');
      val.textContent = (i.receita ? '+' : '−') + euros(i.valor);
      linha.appendChild(ic); linha.appendChild(txt); linha.appendChild(val);
      cont.appendChild(linha);
    });
  }

  // ---------- Secção Poupança (#poupanca): acumulado até ao mês escolhido, gráfico de 12 meses e lista por mês ----------
  // Lê os dados diretamente (sem mesPessoa/vistaMes) para não criar meses vazios só por olhar.
  // Casal = Tiago + Cláudia + conjunto, como em vistaMes.
  function somaCampoMes(campo, k){
    var fontes = pessoaAtual === 'casal' ? [dados.tiago[k], dados.claudia[k], dados.casalOpcional[k]] : [dados[pessoaAtual] && dados[pessoaAtual][k]];
    return fontes.reduce(function(s, m){ return s + (m && m[campo] ? somaLista(m[campo]) : 0); }, 0);
  }
  function acumuladoAteMes(campo, ano, mes){
    var limite = chave(ano, mes), chaves = {}, total = 0;
    ['tiago','claudia','casalOpcional'].forEach(function(p){ Object.keys(dados[p] || {}).forEach(function(k){ chaves[k] = 1; }); });
    Object.keys(chaves).forEach(function(k){ if(k <= limite) total += somaCampoMes(campo, k); });
    return total;
  }
  var irPara = '';   // secção do extrato para onde deslocar ao abri-lo
  function desenharPoupanca(){
    var cont = document.getElementById('peMeia');
    if(!cont) return;
    var total = acumuladoAteMes('poupanca', anoAtual, mesAtual);
    var esteMes = somaCampoMes('poupanca', chave(anoAtual, mesAtual));
    var investido = acumuladoAteMes('investido', anoAtual, mesAtual);
    var ini = anoAtual * 12 + mesAtual - 12;   // mês antes do primeiro ponto: dá o que entrou no primeiro mês
    var anterior = acumuladoAteMes('poupanca', Math.floor(ini / 12), ini % 12);
    var pontos = [], soma = anterior;
    for(var k = 11; k >= 0; k--){
      var idx = anoAtual * 12 + mesAtual - k, a = Math.floor(idx / 12), m = idx % 12;
      var entrou = somaCampoMes('poupanca', chave(a, m));
      soma += entrou;
      pontos.push({ a: a, m: m, v: soma, entrou: entrou });
    }
    var maximo = pontos.reduce(function(s, p){ return Math.max(s, p.v); }, 0);
    var nomeMes = function(p){ return meses[p.m].charAt(0).toUpperCase() + meses[p.m].slice(1) + ' ' + p.a; };
    var sinal = function(v){ return (v > 0 ? '+' : '') + euros(v); };
    cont.textContent = '';
    var topo = document.createElement('div'); topo.className = 'pm-topo';
    topo.textContent = 'Acumulado até ' + meses[mesAtual] + ' ' + anoAtual;
    var val = document.createElement('b'); val.className = 'pm-total'; val.textContent = euros(total);
    var sub = document.createElement('div'); sub.className = 'pm-sub';
    if(total <= 0 && esteMes <= 0){
      sub.textContent = 'Ainda sem poupança. Usa "+ Pôr na poupança" para registar a primeira transferência.';
    } else {
      var mais = document.createElement('span'); mais.className = 'pm-mes' + (esteMes > 0 ? ' sobe' : '');
      mais.textContent = sinal(esteMes) + ' em ' + meses[mesAtual];
      sub.appendChild(mais);
      if(investido > 0){ var inv = document.createElement('span'); inv.textContent = 'Investido: ' + euros(investido); sub.appendChild(inv); }
    }
    cont.appendChild(topo); cont.appendChild(val); cont.appendChild(sub);
    if(maximo > 0){
      var graf = document.createElement('div'); graf.className = 'pm-graf';
      // passar o rato (ou tocar) numa barra: fica a azul forte e mostra o que foi poupado nesse mês
      pontos.forEach(function(p, i){
        var col = document.createElement('div');
        col.className = 'pm-col' + (i === pontos.length - 1 ? ' atual' : '') + (i < 2 ? ' esq' : i > pontos.length - 3 ? ' dir' : '');
        col.tabIndex = 0;
        col.setAttribute('aria-label', nomeMes(p) + ': ' + sinal(p.entrou) + ', total ' + euros(p.v));
        var barra = document.createElement('i'); barra.style.height = Math.max(p.v > 0 ? 4 : 0, Math.round(p.v / maximo * 100)) + '%';
        var dica = document.createElement('span'); dica.className = 'pm-dica'; dica.setAttribute('aria-hidden', 'true');
        var dMes = document.createElement('small'); dMes.textContent = nomeMes(p);
        var dVal = document.createElement('b'); dVal.textContent = sinal(p.entrou);
        var dTot = document.createElement('small'); dTot.textContent = 'total ' + euros(p.v);
        dica.appendChild(dMes); dica.appendChild(dVal); dica.appendChild(dTot);
        barra.appendChild(dica);
        var letra = document.createElement('small'); letra.textContent = mesesAbrev[p.m].charAt(0);
        col.appendChild(barra); col.appendChild(letra);
        graf.appendChild(col);
      });
      cont.appendChild(graf);
    }
    // lista por mês (mais recente primeiro): quanto entrou e o acumulado nesse mês
    var lista = document.getElementById('pmMeses');
    if(!lista) return;
    lista.textContent = '';
    var linhas = pontos.filter(function(p){ return p.entrou !== 0; }).reverse();
    if(!linhas.length){ var vazio = document.createElement('div'); vazio.className = 'rec-vazio'; vazio.textContent = 'Sem transferências nos últimos 12 meses.'; lista.appendChild(vazio); return; }
    linhas.forEach(function(p){
      var linha = document.createElement('div'); linha.className = 'pm-linha';
      var n = document.createElement('b'); n.textContent = nomeMes(p);
      var acum = document.createElement('span'); acum.textContent = 'total ' + euros(p.v);
      var v = document.createElement('em'); v.textContent = sinal(p.entrou);
      linha.appendChild(n); linha.appendChild(acum); linha.appendChild(v);
      lista.appendChild(linha);
    });
  }
  var pmVer = document.getElementById('pmVerExtrato');
  if(pmVer) pmVer.addEventListener('click', function(){ movEscolher('todos'); irPara = 'secaoPoupanca'; });
  var bPoup = document.getElementById('btnNovaPoupanca');
  if(bPoup) bPoup.addEventListener('click', function(){ qaAbrir(); qaNatureza('poupanca'); });

  var bDesp = document.getElementById('btnNovaDespesa'), bRec = document.getElementById('btnNovaReceita');
  if(bDesp) bDesp.addEventListener('click', function(){ qaAbrir(); });
  if(bRec) bRec.addEventListener('click', function(){ qaAbrir(); qaNatureza('receita'); });

  function desenharInicio(){ desenharCartao(); desenharQuemGastou(); desenharRecentes(); }
  var renderOriginal = renderTudo;
  renderTudo = function(){ renderOriginal(); desenharInicio(); if(location.hash === '#poupanca') desenharPoupanca(); };

  // ---------- Painel «Mais» ----------
  var mais = byId('maisOverlay');
  function maisFechar(foco){ if(mais.hidden) return; mais.hidden = true; if(foco) byId('btnMais').focus(); }
  byId('btnMais').addEventListener('click', function(){ mais.hidden = false; byId('maisFechar').focus(); });
  byId('maisFechar').addEventListener('click', function(){ maisFechar(true); });
  mais.addEventListener('click', function(e){ if(e.target === mais || e.target.closest('a')) maisFechar(e.target === mais); });
  mais.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){ maisFechar(true); return; }
    if(e.key !== 'Tab') return;
    var f = mais.querySelectorAll('a, button'), pri = f[0], ult = f[f.length - 1];
    if(e.shiftKey && document.activeElement === pri){ e.preventDefault(); ult.focus(); }
    else if(!e.shiftKey && document.activeElement === ult){ e.preventDefault(); pri.focus(); }
  });

  // ---------- Início / secções ----------
  function aplicar(){
    var sec = location.hash.replace('#', '');
    var tit = document.getElementById('detalheTitulo');
    if(TITULOS[sec]){
      document.body.classList.remove('home');
      document.body.classList.add('detalhe');
      if(tit) tit.textContent = TITULOS[sec];
      mostrarTab(sec);
      if(sec === 'poupanca') desenharPoupanca();
    } else {
      document.body.classList.remove('detalhe');
      document.body.classList.add('home');
      desenharInicio();
    }
    maisFechar();
    var naBarra = !TITULOS[sec] ? '' : sec === 'extrato' || sec === 'grafico' ? sec : 'mais';
    Array.prototype.forEach.call(document.querySelectorAll('.barra [data-s]'), function(l){
      var sim = l.getAttribute('data-s') === naBarra;
      l.classList.toggle('ativo', sim);
      if(sim) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if(irPara && sec === 'extrato'){
      var alvo = document.getElementById(irPara);
      if(alvo) alvo.scrollIntoView({ block: 'start' });
    }
    irPara = '';
  }

  // pela barra ou por «Ver tudo», o extrato abre sempre completo
  Array.prototype.forEach.call(document.querySelectorAll('.barra a[href="#extrato"], .recentes-topo a[href="#extrato"]:not([id])'), function(l){ l.addEventListener('click', function(){ movEscolher('todos'); }); });
  window.addEventListener('hashchange', aplicar);

  // as secções precisam dos dados carregados: esperar que a app apareça
  var app = document.getElementById('app');
  if(app && app.hidden){
    var obs = new MutationObserver(function(){
      if(!app.hidden){ obs.disconnect(); aplicar(); }
    });
    obs.observe(app, { attributes: true, attributeFilter: ['hidden'] });
  } else {
    aplicar();
  }
})();
