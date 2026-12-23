// @ts-check
  // ---------- Extrato: movimentos do mês, por dia ----------
  // Cada linha é só para ler; tocar abre por baixo a linha de edição (criarLinha, em extrato.js).
  // «Por categoria» no seletor Organizar mostra as listas agrupadas (renderSecao).
  var movFiltro = 'todos', movAberto = null;   // não se guardam
  /** Agrupa por data, mantendo a ordem recebida. @param {*[]} itens @returns {{ data: string, itens: *[], total: number }[]} */
  function gruposPorDia(itens){
    var grupos = [], porData = {};
    itens.forEach(function(i){
      var d = i.data || '';
      if(!porData[d]){ porData[d] = { data: d, itens: [], total: 0 }; grupos.push(porData[d]); }
      porData[d].itens.push(i);
    });
    grupos.forEach(function(g){ g.total = Math.round(somaLista(g.itens) * 100) / 100; });
    return grupos;
  }
  /** 'Hoje', 'Ontem' ou 'terça, 22/12'. @param {string} iso @returns {string} */
  function nomeDoDia(iso){
    if(!iso) return 'Sem data';
    var o = new Date(); o.setDate(o.getDate() - 1);
    var ontem = o.getFullYear() + '-' + String(o.getMonth() + 1).padStart(2, '0') + '-' + String(o.getDate()).padStart(2, '0');
    if(iso === hojeISO()) return 'Hoje';
    if(iso === ontem) return 'Ontem';
    var p = iso.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]);
    if(isNaN(d.getTime())) return 'Sem data';
    return ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'][d.getDay()] + ', ' + formatarData(iso);
  }
  function linhaMovimento(i){
    var caixa = document.createElement('div'); caixa.className = 'mov';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rec';
    var ic = document.createElement('span'); ic.className = 'rec-ic'; ic.innerHTML = iconeCategoria(i.categoria || 'outros');   // SVG fixo do código
    var txt = document.createElement('span'); txt.className = 'rec-txt';
    var n = document.createElement('b'); n.textContent = i.nome || nomeCategoria(i.categoria);
    var s = document.createElement('span');
    s.textContent = nomeCategoria(i.categoria) + (i.tipo === 'fixo' ? ' · Fixo' : '') + (pessoaAtual === 'casal' ? ' · ' + (i.origem ? nomesPessoa[i.origem] : 'Conjunto') : '');
    txt.appendChild(n); txt.appendChild(s);
    var v = document.createElement('span'); v.className = 'rec-val'; v.textContent = euros(i.valor);
    b.appendChild(ic); b.appendChild(txt); b.appendChild(v);
    caixa.appendChild(b);
    function mostrar(){
      var aberto = movAberto === i.id;
      b.setAttribute('aria-expanded', String(aberto));
      caixa.classList.toggle('aberto', aberto);
      if(aberto && !caixa.querySelector('.linha')) caixa.appendChild(criarLinha(i, i.tipo));
    }
    b.addEventListener('click', function(){
      movAberto = movAberto === i.id ? null : i.id;
      renderMovimentos();
      var novo = /** @type {any} */ (document.querySelector('#movLista .mov.aberto .rec')); if(novo) novo.focus();
    });
    mostrar();
    return caixa;
  }
  function renderMovimentos(){
    var cont = byId('movLista'), porCategoria = extratoOrdem === 'categoria', entradas = movFiltro === 'entradas';
    var tudo = movFiltro === 'todos';
    // o que cada filtro mostra
    byId('salarioBox').hidden = !(tudo || entradas);
    byId('secaoPoupanca').hidden = byId('secaoInvestido').hidden = !tudo;
    if(!tudo && !entradas) byId('receitasMes').hidden = true;
    byId('secaoFixo').hidden = !porCategoria || !(tudo || movFiltro === 'fixo');
    byId('secaoOpcional').hidden = !porCategoria || !(tudo || movFiltro === 'opcional');
    byId('extratoOrdem').hidden = entradas;
    byId('movTexto').disabled = porCategoria || entradas;
    cont.hidden = porCategoria || entradas;
    cont.textContent = '';
    if(porCategoria){
      renderSecao('secaoFixo', 'fixo', 'Custos fixos', 'fixo');
      renderSecao('secaoOpcional', 'opcional', 'Custos opcionais', 'opcional');
      return;
    }
    byId('secaoFixo').textContent = ''; byId('secaoOpcional').textContent = '';
    if(entradas) return;

    var vista = vistaMes(pessoaAtual, anoAtual, mesAtual), lista = /** @type {any[]} */ ([]);
    ['fixo', 'opcional'].forEach(function(t){
      if(tudo || movFiltro === t) vista[t].forEach(function(i){ i.tipo = t; lista.push(i); });
    });
    var procura = byId('movTexto').value.trim().toLowerCase();
    if(procura) lista = lista.filter(function(i){ return ((i.nome || '') + ' ' + nomeCategoria(i.categoria)).toLowerCase().indexOf(procura) >= 0; });

    var box = document.createElement('div'); box.className = 'extrato mov-caixa';
    var topo = document.createElement('div'); topo.className = 'mov-topo';
    var tt = document.createElement('span'); tt.textContent = movFiltro === 'fixo' ? 'Custos fixos' : movFiltro === 'opcional' ? 'Custos opcionais' : 'Gastos do mês';
    var tv = document.createElement('b'); tv.textContent = euros(somaLista(lista));
    topo.appendChild(tt); topo.appendChild(tv); box.appendChild(topo);
    var copiar = !vista.fixo.length && movFiltro !== 'opcional' ? botaoCopiarFixos() : null;
    if(!lista.length || copiar){
      var vazio = document.createElement('div'); vazio.className = 'vazio';
      var vt = document.createElement('span');
      vt.textContent = lista.length ? 'Ainda sem custos fixos.' : procura ? 'Nada encontrado neste mês.' : 'Sem gastos ainda. Usa o + para juntar o primeiro.';
      vazio.appendChild(vt); if(copiar) vazio.appendChild(copiar);
      box.appendChild(vazio);
    }
    var ordenada = ordenar(lista);
    if(extratoOrdem === 'caro' || extratoOrdem === 'barato') ordenada.forEach(function(i){ box.appendChild(linhaMovimento(i)); });
    else gruposPorDia(ordenada).forEach(function(g){
      var d = document.createElement('div'); d.className = 'mov-dia';
      var dn = document.createElement('span'); dn.textContent = nomeDoDia(g.data);
      var dt = document.createElement('span'); dt.textContent = euros(g.total);
      d.appendChild(dn); d.appendChild(dt); box.appendChild(d);
      g.itens.forEach(function(i){ box.appendChild(linhaMovimento(i)); });
    });
    cont.appendChild(box);
  }
  function movEscolher(f){
    movFiltro = f;
    Array.prototype.forEach.call(document.querySelectorAll('#movFiltros button'), function(b){
      var sim = b.getAttribute('data-f') === f;
      b.classList.toggle('ativo', sim); b.setAttribute('aria-pressed', String(sim));
    });
    renderReceitasMes(); renderMovimentos();
  }
  Array.prototype.forEach.call(document.querySelectorAll('#movFiltros button'), function(b){
    b.addEventListener('click', function(){ movEscolher(b.getAttribute('data-f')); });
  });
  byId('movTexto').addEventListener('input', renderMovimentos);
