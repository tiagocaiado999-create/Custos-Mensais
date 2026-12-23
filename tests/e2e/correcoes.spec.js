// Anular um lançamento removido, cópia completa com o Negócio, reenvio do carro e destino do login.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

test.beforeEach(async ({ request }) => { await request.get('/__reset?logado=1'); });

test('extrato: remover mostra «Anular», que repõe o lançamento mesmo depois de mudar de pessoa', async ({ page, request }) => {
  await page.goto('/#extrato');
  await expect(page.locator('#app')).toBeVisible();
  await page.locator('#movLista .rec', { hasText: 'Supermercado' }).click();
  await page.locator('#movLista button[title="Remover"]').click();
  await expect(page.locator('#qaToast')).toContainText('Removido: Supermercado');
  const noServidor = async () => { const e = await (await request.get('/__estado')).json(); return Object.values(e.dados.tiago)[0].opcional.length; };
  await expect.poll(noServidor).toBe(0);
  await page.click('.pessoa-tabs button[data-p="claudia"]');
  await page.click('#qaToast button');
  await expect(page.locator('#qaToast')).toBeHidden();
  await expect.poll(noServidor).toBe(1);
});

test('gestão: a cópia completa leva o Negócio e a importação repõe-no', async ({ page, request }) => {
  const negocio = { compras: [{ id: 'c1', nome: 'Placa', valor: 50 }], vendas: [], dac7: {} };
  await request.post('/api/negocio', { data: { versao: 0, dados: negocio } });
  await page.goto('/gestao.html');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('#btnCopia')]);
  const texto = fs.readFileSync(await descarga.path(), 'utf8');
  expect(JSON.parse(texto).negocio).toEqual(negocio);

  await request.post('/api/negocio', { data: { versao: 1, dados: { compras: [], vendas: [], dac7: {} } } });
  await page.evaluate((t) => document.dispatchEvent(new CustomEvent('admin-importar-texto', { detail: t })), texto);
  page.once('dialog', (d) => d.accept());
  await page.click('#btnImportar');
  await expect(page.locator('#resImport')).toContainText('Cópia restaurada.');
  expect((await (await request.get('/__estado')).json()).negocio.dados).toEqual(negocio);
});

test('gestão: se o Negócio não puder ser lido, a cópia não é dada como feita', async ({ page }) => {
  await page.route('**/api/negocio', (r) => r.fulfill({ status: 500, body: '{}' }));
  await page.goto('/gestao.html');
  await page.click('#btnCopia');
  await expect(page.locator('#progCopia')).toContainText('Falhou');
});

test('carro: um envio falhado volta a ser tentado sozinho', async ({ page }) => {
  let envios = 0;
  await page.route('**/api/carro', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: { versao: 0, dados: null } });
    envios++;
    return envios === 1 ? r.abort() : r.fulfill({ json: { ok: true, versao: 1 } });
  });
  await page.goto('/carro.html');
  await expect(page.locator('#estado')).toContainText('Valores iniciais');
  await page.locator('input[type=number][data-k]:visible').first().fill('1234');
  await expect.poll(() => envios, { timeout: 10000 }).toBe(2);
  await expect(page.locator('#estado')).toHaveText('Guardado');
});

test('login: só volta a páginas deste site', async ({ page, baseURL }) => {
  for (const v of ['/%09/evil.example', '//evil.example', '/%5Cevil.example', 'https://evil.example/', '/.//evil.example', 'javascript:alert(1)']) {
    await page.goto('/login.html?volta=' + v);
    await page.waitForURL((u) => u.pathname !== '/login.html');
    expect(new URL(page.url()).origin).toBe(new URL(baseURL).origin);
  }
  await page.goto('/login.html?volta=/negocio.html%23dac7');
  await page.waitForURL('**/negocio.html#dac7');
});
