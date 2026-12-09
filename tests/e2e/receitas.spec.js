// Testes de browser das receitas (botão «+ Receita»): o valor soma-se ao salário e fica à vista no início e no extrato.
// Correr: npx playwright test   (usa tests/e2e/servidor.js, sem dados reais)
const { test, expect } = require('@playwright/test');

function semErros(page) { const erros = []; page.on('pageerror', (e) => erros.push(e.message)); return erros; }
const mesAgora = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

test.describe('Receitas', () => {
  test.beforeEach(async ({ request }) => { await request.get('/__reset?logado=1'); });

  test('a receita aparece nos Recentes e no extrato; apagar desconta do salário', async ({ page, request }) => {
    const erros = semErros(page);
    await page.goto('/');
    await expect(page.locator('#app')).toBeVisible();
    const salarioAntes = await page.evaluate(() => mesPessoa('tiago', anoAtual, mesAtual).salario || 0);

    await page.click('#btnNovaReceita');
    await page.fill('#qaValor', '123.45');
    await page.fill('#qaNome', 'Venda da bicicleta');
    await page.click('#qaGuardar');

    // início: aparece nos Recentes com o sinal +
    const linha = page.locator('#recentesLista .rec', { hasText: 'Venda da bicicleta' });
    await expect(linha).toBeVisible();
    await expect(linha.locator('.rec-val')).toHaveText(/^\+123,45\s€$/);

    // extrato: lista de receitas do mês e salário somado
    await page.goto('/#extrato');
    const caixa = page.locator('#receitasMes');
    await expect(caixa).toBeVisible();
    await expect(caixa.locator('.rc-linha', { hasText: 'Venda da bicicleta' })).toContainText('123,45');
    expect(await page.evaluate(() => mesPessoa('tiago', anoAtual, mesAtual).salario)).toBeCloseTo(salarioAntes + 123.45, 2);

    // fica guardado no servidor (simulado)
    await expect.poll(async () => {
      const srv = await (await request.get('/__estado')).json();
      const m = srv.dados.tiago && srv.dados.tiago[mesAgora()];
      return m && m.receitas ? m.receitas.map((r) => r.valor) : [];
    }, { timeout: 10000 }).toEqual([123.45]);

    // apagar: pede confirmação, tira da lista e desconta do salário
    page.once('dialog', (d) => d.accept());
    await caixa.getByRole('button', { name: /Apagar receita/ }).click();
    await expect(caixa).toBeHidden();   // sem receitas, a caixa por baixo do salário desaparece
    expect(await page.evaluate(() => mesPessoa('tiago', anoAtual, mesAtual).salario || 0)).toBeCloseTo(salarioAntes, 2);
    expect(erros).toEqual([]);
  });

  test('receitas antigas: procura nas cópias, marca uma como receita e o salário fica igual', async ({ page, request }) => {
    const erros = semErros(page);
    const k = mesAgora();
    // salário simulado do Tiago: 1500 numa cópia, 1800 noutra (receita antiga de 300 sem registo), 1800 agora
    await request.post('/__pontos', { data: [
      { quando: '2026-01-01T09:00:00Z', salarios: { tiago: { [k]: { s: 1500, r: 0 } } } },
      { quando: '2026-01-02T15:00:00Z', salarios: { tiago: { [k]: { s: 1800, r: 0 } } } },
      { quando: 'agora', salarios: { tiago: { [k]: { s: 1800, r: 0 } } } }
    ] });
    await page.goto('/#extrato');
    await expect(page.locator('#app')).toBeVisible();
    // a caixa por baixo do salário só aparece quando há receitas registadas
    await expect(page.locator('#receitasMes')).toBeHidden();
    await page.getByRole('button', { name: 'Receitas antigas' }).click();
    const painel = page.locator('#rcConteudo');
    const linha = painel.locator('.rc-linha:not(.rc-nota)');
    await expect(linha).toHaveCount(1);
    await expect(linha).toContainText(/\+300,00\s€/);
    await painel.getByLabel(/Nota da receita de 300,00/).fill('Prenda pais');
    await painel.getByRole('button', { name: /Registar 300,00\s€ como receita/ }).click();

    await expect(painel.locator('.rc-linha')).toHaveCount(0);
    await expect(painel.locator('.rc-info')).toContainText('Nenhuma subida');
    await page.locator('#rcFechar').click();
    await expect(page.locator('#rcOverlay')).toBeHidden();
    const caixa = page.locator('#receitasMes');
    await expect(caixa.locator('.rc-linha', { hasText: 'Prenda pais' })).toContainText('300,00');
    expect(await page.evaluate(() => mesPessoa('tiago', anoAtual, mesAtual).salario)).toBe(1800);   // não mexe no salário
    await expect(page.locator('#recentesLista .rec', { hasText: 'Prenda pais' })).toHaveCount(1);

    // tirar o registo de uma recuperada: o salário continua igual
    page.once('dialog', (d) => d.accept());
    await caixa.getByRole('button', { name: /Apagar receita de 300,00\s€ \(o salário não muda\)/ }).click();
    await expect(caixa.locator('.rc-linha', { hasText: 'Prenda pais' })).toHaveCount(0);
    expect(await page.evaluate(() => mesPessoa('tiago', anoAtual, mesAtual).salario)).toBe(1800);
    expect(erros).toEqual([]);
  });
});
