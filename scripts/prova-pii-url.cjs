// Prova do §5.8.6 do CRM_CODIGO_CURTO_MAPA: dado pessoal do pré-agendamento NÃO vai na URL de página do site (GA4).
// WhatsApp interceptado, edge simulada (200 {"code":"K7M4"}), GA/Meta abortados mas OBSERVADOS (URL de toda requisição).
//
//   npm run build && (npx next start -p 3100 &) ; node scripts/prova-pii-url.cjs [porta]
//   (Playwright: NODE_PATH=<node_modules com playwright>)
const { chromium } = require('playwright');

const PORTA = process.argv[2] || '3100';
const HOST = 'examineagora.com.br';
const BASE = `http://${HOST}`;
const GCLID = 'GCLIDea0000000000000000001';
const NOME = 'Maria Teste';
const CELULAR = '(61) 98765-4321';
const OBS = `Meu celular é ${CELULAR}`;
const PII = ['maria', 'teste', '98765', '4321', 'celular'];

const dec = (u) => { let s = u; for (let i = 0; i < 3; i++) { try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch { break; } } return s; };
const vazaPii = (u) => { const s = dec(u).toLowerCase(); return PII.filter((p) => s.includes(p)); };

async function contexto(browser, edgeCodigo) {
  const ctx = await browser.newContext();
  const log = { urls: [], saidas: [], chamadas: 0 };
  ctx.on('request', (r) => { if (!/^https:\/\/wa\.me\//.test(r.url())) log.urls.push(r.url()); });
  await ctx.route(/googletagmanager|google-analytics|doubleclick|googleadservices|facebook|connect\.facebook/, (r) => r.abort());
  await ctx.route('**/functions/v1/crm-click-ref', async (r) => {
    log.chamadas++;
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: edgeCodigo }), headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  await ctx.route(/^https:\/\/wa\.me\//, (r) => { log.saidas.push(r.request().url()); r.fulfill({ status: 204 }); });
  return { ctx, log };
}
async function espera(log) {
  const t0 = Date.now();
  while (!log.saidas.length && Date.now() - t0 < 9000) await new Promise((s) => setTimeout(s, 100));
  await new Promise((s) => setTimeout(s, 300));
}
function paginas(ctx) { return ctx.pages().map((p) => p.url()); }

(async () => {
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1:${PORTA}`] });
  let ok = 0, total = 0;
  const res = { a: true, b: true, c: true };
  const confere = (letra, nome, falhas) => {
    total++;
    if (falhas.length) { res[letra] = false; console.log(`FALHA  (${letra}) ${nome}\n        ${falhas.join('\n        ')}`); }
    else { ok++; console.log(`ok     (${letra}) ${nome}`); }
  };

  // (a) + (b): formulário completo, clique do Google, edge K7M4
  {
    const { ctx, log } = await contexto(browser, 'K7M4');
    const page = await ctx.newPage();
    const navs = [];
    const segue = (p) => p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs.push(f.url()); });
    segue(page);
    ctx.on('page', segue);
    await page.goto(`${BASE}/agende-seu-exame?gclid=${GCLID}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: /pré-agendamento/i }).first().click();
    await page.getByPlaceholder('Nome de quem vai fazer o exame').fill(NOME);
    await page.locator('textarea').fill(OBS);
    const popupP = ctx.waitForEvent('page');
    await page.getByRole('link', { name: /Enviar no WhatsApp/i }).click();
    const popup = await popupP;
    await espera(log);
    const falhas = [];
    if (!log.saidas.length) falhas.push('não saiu pro WhatsApp');
    else {
      const texto = new URL(log.saidas[0]).searchParams.get('text');
      if (!texto.includes(NOME)) falhas.push(`sem o nome: ${JSON.stringify(texto)}`);
      if (!texto.includes(OBS)) falhas.push(`sem a observação: ${JSON.stringify(texto)}`);
      if (texto.split('\n').pop() !== '(ref: K7M4)') falhas.push(`última linha=${JSON.stringify(texto.split('\n').pop())}`);
      if (texto.includes(GCLID)) falhas.push('clique longo na mensagem');
      console.log('        mensagem final:', JSON.stringify(texto));
    }
    confere('a', 'mensagem do WhatsApp tem o nome e termina em (ref: K7M4)', falhas);

    const todas = [...navs, ...paginas(ctx), ...log.urls];
    const vazou = todas.map((u) => [u, vazaPii(u)]).filter(([, v]) => v.length);
    const f2 = vazou.map(([u, v]) => `${v.join(',')} em ${u.slice(0, 160)}`);
    const degrau = navs.filter((u) => u.includes('/whatsapp'));
    if (!degrau.length) f2.push('nenhuma navegação ao degrau observada (prova sem alvo)');
    console.log(`        ${navs.length} navegações, ${log.urls.length} requisições observadas; degrau: ${degrau.join(' | ')}`);
    // o storage foi consumido (apagado na 1ª leitura)
    const resto = await popup.evaluate(() => localStorage.getItem('ea:mensagem-privada')).catch(() => 'n/a');
    if (resto && resto !== 'n/a') f2.push('chave ea:mensagem-privada sobrou no degrau');
    confere('b', 'nenhuma navegação/URL de página contém Maria, Teste nem o celular', f2);
    await ctx.close();
  }

  // (c): direto, sem formulário → (ref: K7M4) no v2
  // ⚖️ Era (via site); no v2 toda origem pede código (CODIGOS_SEMANA_CLIENTE_MAPA §5.b); a edge é a simulada acima.
  {
    const { ctx, log } = await contexto(browser, 'K7M4');
    const page = await ctx.newPage();
    const msg = 'Olá! Vim pelo site da Examine Agora e gostaria de mais informações.';
    await page.goto(`${BASE}/whatsapp?m=${encodeURIComponent(msg)}`, { waitUntil: 'commit' }).catch(() => {});
    await espera(log);
    const falhas = [];
    if (!log.saidas.length) falhas.push('não saiu pro WhatsApp');
    else {
      const texto = new URL(log.saidas[0]).searchParams.get('text');
      if (texto !== `${msg}\n\n(ref: K7M4)`) falhas.push(`texto=${JSON.stringify(texto)}`);
    }
    confere('c', 'direto sem formulário sai com (ref: K7M4)', falhas);
    await ctx.close();
  }

  await browser.close();
  console.log(`\nPII fora da URL: ${ok}/${total} · (a) ${res.a ? 'ok' : 'falha'} · (b) ${res.b ? 'ok' : 'falha'} · (c) ${res.c ? 'ok' : 'falha'}`);
  process.exit(ok === total ? 0 : 1);
})();
