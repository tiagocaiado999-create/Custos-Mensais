// Visual «Calmo»: barra de baixo, painel «Mais», extrato por dia, separador Casal e teclado do valor.
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page, request }) => {
  await request.get('/__reset?logado=1');
  page.on('pageerror', (e) => { throw e; });
  await page.goto('/');
  await expect(page.locator('#app')).toBeVisible();
});

test('painel Mais: abre as secções, fecha com Escape e devolve o foco', async ({ page }) => {
  await page.click('#btnMais');
  await page.keyboard.press('Escape');
  await expect(page.locator('#maisOverlay')).toBeHidden();
  await expect(page.locator('#btnMais')).toBeFocused();
  for (const [nome, vista] of [['Poupança', '#viewPoupanca'], ['Investimentos', '#viewInvestimentos'], ['Pesquisar', '#viewPesquisar'], ['Faturas', '#viewFaturas']]) {
    await page.click('#btnMais');
    await page.locator('.mais-lista').getByText(nome).click();
    await expect(page.locator(vista)).toBeVisible();
    await expect(page.locator('#detalheTitulo')).toHaveText(nome);
    await expect(page.locator('#maisOverlay')).toBeHidden();
    await expect(page.locator('#btnMais')).toHaveAttribute('aria-current', 'page');
  }
  await page.click('#btnMais');
  await expect(page.getByRole('link', { name: 'Negócio' })).toHaveAttribute('href', '/negocio.html');
  await expect(page.getByRole('link', { name: 'Gestão' })).toHaveAttribute('href', '/gestao.html');
});

test('extrato: filtrar, procurar, ver por categoria e editar um lançamento', async ({ page, request }) => {
  await page.locator('.cm-parte', { hasText: 'Fixos' }).click();
  const linhas = page.locator('#movLista .rec');
  await expect(linhas).toHaveCount(1);
  await expect(linhas).toContainText('Renda');
  await page.locator('.barra a[data-s="extrato"]').click();
  await expect(linhas).toHaveCount(2);
  await page.fill('#movTexto', 'super');
  await expect(linhas).toHaveCount(1);
  await linhas.click();
  await page.locator('#movLista .linha input[type=number]').fill('99.5');
  await page.locator('#movLista .linha input[type=number]').press('Tab');
  await expect(linhas).toContainText(/99,50\s€/);
  await expect.poll(async () => Object.values((await (await request.get('/__estado')).json()).dados.tiago)[0].opcional[0].valor).toBe(99.5);
  await page.selectOption('#extratoOrdem', 'categoria');
  await expect(page.locator('#secaoFixo .cat-head')).toHaveCount(1);
  await expect(page.locator('#movLista')).toBeHidden();
  await page.locator('#movFiltros button', { hasText: 'Entradas' }).click();
  await expect(page.locator('#salarioBox')).toBeVisible();
  await expect(page.locator('#secaoFixo')).toBeHidden();
});

test('Casal: mostra quanto gastou cada um; tocar passa para essa pessoa', async ({ page }) => {
  await expect(page.locator('#quemGastou')).toBeHidden();
  await page.click('.pessoa-tabs button[data-p="casal"]');
  await expect(page.locator('.qg.tiago')).toContainText(/810,00\s€/);
  await expect(page.locator('.qg.claudia')).toContainText(/115,00\s€/);
  await page.click('.qg.claudia');
  await expect(page.locator('.pessoa-tabs button[data-p="claudia"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#quemGastou')).toBeHidden();
});

test('telemóvel: o valor escreve-se nas teclas da app e grava', async ({ browser, browserName, baseURL, request }) => {
  test.skip(browserName === 'firefox', 'o Firefox do Playwright não simula ecrã de toque');
  const ctx = await browser.newContext({ baseURL, viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.locator('#btnNovaDespesa').tap();
  await expect(page.locator('#qaTeclas')).toBeVisible();
  for (const t of ['1', '2', 'Vírgula', '5', '0', '9', 'Apagar']) await page.locator('#qaTeclas').getByRole('button', { name: t, exact: true }).tap();
  await expect(page.locator('#qaValor')).toHaveValue('12.5');
  await page.locator('#qaGuardar').tap();
  await expect(page.locator('#qaOverlay')).toBeHidden();
  await expect.poll(async () => Object.values((await (await request.get('/__estado')).json()).dados.tiago)[0].opcional.map((i) => i.valor)).toContain(12.5);
  await ctx.close();
});
