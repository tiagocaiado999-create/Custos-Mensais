// @ts-check
  // ---------- Painel +: poupança e anexos ----------
  function qaNatureza(nat){
    qaNat = nat;
    var simples = nat !== 'gasto';
    byId('qaNatReceita').classList.toggle('ativo', nat === 'receita');
    if(nat === 'receita' && byId('qaPessoa').value === 'casal') byId('qaPessoa').value = 'tiago';   // o salário é de cada pessoa
    byId('qaPessoa').querySelector('option[value="casal"]').disabled = nat === 'receita';
    byId('qaNatGasto').classList.toggle('ativo', nat === 'gasto');
    byId('qaNatPoup').classList.toggle('ativo', nat === 'poupanca');
    byId('qaNatInvest').classList.toggle('ativo', nat === 'investido');
    byId('qaCats').hidden = simples;
    byId('qaFaturaBtn').hidden = simples;
    qaMostrarFatura(!simples && !!qaImagem);
    byId('qaTipo').hidden = simples;
    var nomes = { gasto: ['Novo gasto', 'Guardar gasto'], poupanca: ['Nova poupança', 'Guardar poupança'], investido: ['Novo investimento', 'Guardar investimento'], receita: ['Nova receita', 'Guardar receita'] };
    byId('qaTitulo').textContent = nomes[nat][0]; byId('qaGuardar').textContent = nomes[nat][1];
    byId('qaNome').placeholder = simples ? 'Nota (opcional)' : 'Nome (opcional)';
  }
  // nota da garantia e foto: escondidas até se tocar em «Fatura», para o painel caber no ecrã
  function qaMostrarFatura(sim){
    byId('qaAnexoBox').hidden = !sim;
    byId('qaFaturaBtn').setAttribute('aria-expanded', String(sim));
  }
  byId('qaFaturaBtn').addEventListener('click', function(){ qaMostrarFatura(byId('qaAnexoBox').hidden); });
  function qaAtualizarAnexo(){
    var th = byId('qaThumb');
    if(qaImagem){ th.src = qaImagem; th.hidden = false; } else { th.removeAttribute('src'); th.hidden = true; }
    byId('qaAnexoRem').hidden = !qaImagem;
  }
  byId('qaNatGasto').addEventListener('click', function(){ qaNatureza('gasto'); });
  byId('qaNatPoup').addEventListener('click', function(){ qaNatureza('poupanca'); });
  byId('qaNatInvest').addEventListener('click', function(){ qaNatureza('investido'); });
  byId('qaNatReceita').addEventListener('click', function(){ qaNatureza('receita'); });
  byId('qaAnexo').addEventListener('change', /** @this {HTMLInputElement} */ async function(){
    var fi = this.files && this.files[0];
    this.value = '';
    if(!fi) return;
    try{
      var bmp = await createImageBitmap(fi);
      qaImagem = comprimirImagem(bmp, bmp.width, bmp.height, 1280);
      qaAtualizarAnexo();
    }catch(e){ qaMostrarToast('Não consegui ler a foto.'); }
  });
  byId('qaAnexoRem').addEventListener('click', function(){ qaImagem = null; qaAtualizarAnexo(); });

  /** @param {string} txt @param {() => void} [anular] se existir, o aviso leva o botão «Anular» e fica mais tempo */
  function qaMostrarToast(txt, anular){
    var t = byId('qaToast');
    t.textContent = txt;
    if(anular){
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Anular';
      b.addEventListener('click', function(){ clearTimeout(qaToastTimer); t.hidden = true; anular(); });
      t.appendChild(b);
    }
    t.hidden = false;
    clearTimeout(qaToastTimer);
    qaToastTimer = setTimeout(function(){ t.hidden = true; }, anular ? 8000 : 3000);
  }
  /** Remove já, mas deixa anular. obterAlvo é chamado outra vez ao anular, porque uma sincronização pode ter trocado os dados.
   *  @param {() => *} obterAlvo @param {string} campo @param {string} id @param {() => void} redesenhar */
  function removerComAnular(obterAlvo, campo, id, redesenhar){
    var tirado = tirarItem(obterAlvo(), campo, id);
    if(!tirado) return;
    guardar(); redesenhar();
    qaMostrarToast('Removido: ' + (tirado.item.nome || 'lançamento'), function(){
      reporItem(obterAlvo(), campo, tirado);
      guardar(); redesenhar();
    });
  }
  function qaGuardar(){
    if(byId('qaOverlay').hidden) return;   // já foi gravado (duplo clique, Enter repetido, toque duplo): não repetir o lançamento
    var valor = Math.round(parseFloat(byId('qaValor').value) * 100) / 100;
    if(!(valor >= 0.01 && valor <= 1000000000)){ byId('qaValor').focus(); return; }   // de 1 cêntimo a mil milhões; NaN e Infinity também ficam de fora
    var data = byId('qaData').value || hojeISO();
    var ano = parseInt(data.slice(0, 4), 10), mes = parseInt(data.slice(5, 7), 10) - 1;
    if(isNaN(ano) || isNaN(mes)){ data = hojeISO(); ano = parseInt(data.slice(0, 4), 10); mes = parseInt(data.slice(5, 7), 10) - 1; }
    var pessoa = byId('qaPessoa').value;
    var nomeTxt = byId('qaNome').value.trim().slice(0, 100);

    if(qaNat === 'receita'){   // valor ganho: soma-se ao salário do mês (mesma estrutura de dados de sempre)
      var mp = mesPessoa(pessoa === 'casal' ? 'tiago' : pessoa, ano, mes);
      registarReceita(mp, valor, nomeTxt, data);
      guardar();
      qaFechar();
      renderTudo();
      qaMostrarToast('Receita: ' + euros(valor) + ' (' + nomesPessoa[pessoa === 'casal' ? 'tiago' : pessoa] + ', ' + mesesAbrev[mes] + ')');
      return;
    }
    if(qaNat !== 'gasto'){
      var cfg = LISTAS_MES[qaNat];
      var alvo = pessoa === 'casal' ? casalOpcionalMes(ano, mes) : mesPessoa(pessoa, ano, mes);
      if(!alvo[cfg.campo]) alvo[cfg.campo] = [];
      alvo[cfg.campo].push({ id: uid(), nome: nomeTxt || cfg.padrao, valor: valor, data: data });
      guardar();
      qaFechar();
      renderTudo();
      qaMostrarToast((qaNat === 'investido' ? 'Investimento: ' : 'Poupança: ') + euros(valor) + ' (' + nomesPessoa[pessoa] + ', ' + mesesAbrev[mes] + ')');
      return;
    }

    var tipo = pessoa === 'casal' ? 'opcional' : byId('qaTipo').value;
    var novo = { id: uid(), nome: nomeTxt || nomeCategoria(qaCat), valor: valor, categoria: qaCat, data: data };
    if(qaFatura) novo.fatura = qaFatura;
    var nota = byId('qaNota').value.trim().slice(0, 300);
    if(qaImagem || qaQrTexto || nota){
      var fid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      novo.anexo = fid;
      var loja = qaNif && dados.lojas[qaNif] ? dados.lojas[qaNif].nome : '';
      enfileirarFatura(fid, {
        nome: nomeTxt || loja || nomeCategoria(qaCat), loja: loja || '', total: valor, data: data, nif: qaNif || '',
        doc: qaFatura ? qaFatura.split('|').slice(1).join('|') : '', categoria: qaCat, pessoa: nomesPessoa[pessoa],
        nota: nota, qr: qaQrTexto || '', criado: Date.now()
      }, qaImagem);
    }
    if(qaNif){
      var antigo = dados.lojas[qaNif] || {};
      dados.lojas[qaNif] = { nome: nomeTxt || antigo.nome || '', categoria: qaCat };
    }
    if(pessoa === 'casal') casalOpcionalMes(ano, mes).opcional.push(novo);
    else mesPessoa(pessoa, ano, mes)[tipo].push(novo);
    setCatAberta(tipo, qaCat, true);
    guardar();
    qaFechar();
    renderTudo();
    qaMostrarToast('Adicionado: ' + nomeCategoria(qaCat) + ' · ' + euros(valor) + ' (' + nomesPessoa[pessoa] + ', ' + mesesAbrev[mes] + ')');
  }

