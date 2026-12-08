// A4 do CRM_CODIGO_CURTO_MAPA §5.8.5: prova no navegador (Chromium) da marca de origem na mensagem do /whatsapp.
// A saída pro WhatsApp é INTERCEPTADA (nada abre) e a edge é SEMPRE SIMULADA: nenhuma rota chega à rede (v2: toda origem pede código).
// Contrato v2: rizzo-os → docs/CODIGOS_SEMANA_CLIENTE_MAPA.md §5.b.
// O domínio de produção é mapeado pro servidor local (`npx next start`), porque a medição/captura só roda nele.
//
//   npm run build && (npx next start -p 3100 &) ; node scripts/prova-origem.cjs [porta]
//   (Playwright: NODE_PATH=<node_modules com playwright>)
const { chromium } = require('playwright');

const PORTA = process.argv[2] || '3100';
const HOST = 'examineagora.com.br';
const BASE = `http://${HOST}`;
const GCLID = 'TESTEea0000000000000000001';
const BASE_MSG = 'Olá! Vim pelo site da Examine Agora e gostaria de mais informações.';
const OK = (code) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ code }) });

const GATE = '/whatsapp?m=' + encodeURIComponent(BASE_MSG);
const casos = [
  { nome: 'gclid + código → (ref: K7M4)', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1 },
  { nome: 'gclid, edge 503 → sem marca', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => ({ status: 503, body: '' }), esperado: '', chamadas: 1 },
  { nome: 'gclid, edge 429 → sem marca', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => ({ status: 429, body: '' }), esperado: '', chamadas: 1 },
  { nome: 'gclid, edge 2,5 s → sem marca', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => ({ ...OK('K7M4'), delay: 2500 }), esperado: '', chamadas: 1 },
  { nome: 'gclid, código fora do alfabeto (K0M4) → sem marca', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => OK('K0M4'), esperado: '', chamadas: 1 },
  { nome: 'chegada direta no portão com gclid → (ref)', visitas: [`${GATE}&gclid=${GCLID}`], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1 },
  // ⚖️ Era "zero chamada fora do Google"; no v2 toda origem pede código (CODIGOS_SEMANA_CLIENTE_MAPA §5.b).
  { nome: 'fbclid → (ref), origem meta_ads, sem clique no corpo', visitas: ['/?fbclid=abc123', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1, origem: 'meta_ads' },
  { nome: 'utm_source=meta + campanha → (ref), campanha vai no corpo', visitas: ['/?utm_source=meta&utm_medium=cpc&utm_campaign=exames_dez', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1, origem: 'meta_ads', campanha: 'exames_dez' },
  { nome: 'fbclid, edge 503 → (via anúncio)', visitas: ['/?fbclid=abc123', GATE], edge: () => ({ status: 503, body: '' }), esperado: '(via Instagram/Facebook – anúncio)', chamadas: 1 },
  { nome: 'instagram+bio+fbclid → (ref), origem instagram', visitas: ['/?utm_source=instagram&utm_medium=bio&fbclid=abc123', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1, origem: 'instagram' },
  { nome: 'instagram+bio, edge 503 → (via Instagram)', visitas: ['/?utm_source=instagram&utm_medium=bio', GATE], edge: () => ({ status: 503, body: '' }), esperado: '(via Instagram)', chamadas: 1 },
  { nome: 'utm_source=gmb → (ref), origem google_maps', visitas: ['/?utm_source=gmb', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1, origem: 'google_maps' },
  { nome: 'gmb, edge 503 → (via Google Maps)', visitas: ['/?utm_source=gmb', GATE], edge: () => ({ status: 503, body: '' }), esperado: '(via Google Maps)', chamadas: 1 },
  { nome: 'direta → (ref), origem site', visitas: ['/', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 1, origem: 'site' },
  { nome: 'direta, edge 503 → (via site)', visitas: ['/', GATE], edge: () => ({ status: 503, body: '' }), esperado: '(via site)', chamadas: 1 },
  { nome: 'direta, recarregar o degrau → mesmo toque, 1 chamada só', visitas: ['/', GATE, GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 'any' },
  { nome: 'Recusar + gclid → (via site), 0 chamada', consent: 'recusado', visitas: [`/?gclid=${GCLID}`, GATE], edge: () => OK('K7M4'), esperado: '(via site)', chamadas: 0, semGuardado: true },
  { nome: 'Recusar + direta → (via site), 0 chamada', consent: 'recusado', visitas: ['/', GATE], edge: () => OK('K7M4'), esperado: '(via site)', chamadas: 0, semGuardado: true },
  { nome: 'gclid depois bio → (ref) do toque da bio', visitas: [`/?gclid=${GCLID}`, '/?utm_source=instagram&utm_medium=bio', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 'any' },
  { nome: 'gclid depois direta → segue (ref)', visitas: [`/?gclid=${GCLID}`, '/', GATE], edge: () => OK('K7M4'), esperado: '(ref: K7M4)', chamadas: 'any' },
];

(async () => {
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1:${PORTA}`] });
  let ok = 0;
  for (const c of casos) {
    const ctx = await browser.newContext();
    if (c.consent) await ctx.addInitScript((v) => { try { localStorage.setItem('ea_medicao', v); } catch {} }, c.consent);
    let chamadas = 0;
    const corpos = [];
    const saidas = [];
    await ctx.route(/googletagmanager|google-analytics|doubleclick|googleadservices/, (r) => r.abort());
    await ctx.route('**/functions/v1/crm-click-ref', async (r) => {
      chamadas++;
      try { corpos.push(JSON.parse(r.request().postData() || '{}')); } catch { corpos.push({}); }
      const { delay, ...resp } = (c.edge || (() => OK('K7M4')))();
      if (delay) await new Promise((s) => setTimeout(s, delay));
      await r.fulfill({ ...resp, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
    });
    await ctx.route(/^https:\/\/wa\.me\//, (r) => { saidas.push(r.request().url()); r.fulfill({ status: 204 }); });
    const page = await ctx.newPage();
    for (const v of c.visitas) {
      // O degrau troca a página pelo WhatsApp (interceptado, 204): o `goto` do degrau pode não fechar o `load`.
      await page.goto(BASE + v, { waitUntil: v.startsWith('/whatsapp') ? 'commit' : 'load', timeout: 15000 }).catch(() => {});
      if (!v.startsWith('/whatsapp')) await page.waitForTimeout(600); // hidratação: a captura roda num efeito
    }
    const t0 = Date.now();
    while (!saidas.length && Date.now() - t0 < 8000) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    const falhas = [];
    if (!saidas.length) falhas.push('não saiu pro WhatsApp');
    else {
      const texto = new URL(saidas[0]).searchParams.get('text');
      const ultima = texto.split('\n').pop();
      const esperadoTexto = c.esperado ? `${BASE_MSG}\n\n${c.esperado}` : BASE_MSG;
      if (texto !== esperadoTexto) falhas.push(`texto=${JSON.stringify(texto)} esperado=${JSON.stringify(esperadoTexto)}`);
      if (texto.includes(GCLID) || /ref: (?!\w{4}\))/.test(texto)) falhas.push('clique longo na mensagem');
      if (c.esperado && ultima !== c.esperado) falhas.push(`última linha=${ultima}`);
      // o link "não abriu?" leva a mesma marca (href trocado pelo efeito; o clique reconfere)
      const href = await page.$eval('a[href*="wa.me"]', (a) => a.href);
      const textoLink = new URL(href).searchParams.get('text');
      if (textoLink !== texto) falhas.push(`link "não abriu?" difere: ${JSON.stringify(textoLink)}`);
    }
    if (c.chamadas !== 'any' && chamadas !== c.chamadas) falhas.push(`chamadas à edge=${chamadas}, esperado ${c.chamadas}`);
    if (c.origem) {
      const corpo = corpos[0] || {};
      if (corpo.origem !== c.origem) falhas.push(`origem no corpo=${corpo.origem}, esperado ${c.origem}`);
      if (corpo.gclid) falhas.push('clique no corpo de origem não-Google');
      if (!corpo.toque) falhas.push('corpo sem toque');
      if (c.campanha && corpo.campanha !== c.campanha) falhas.push(`campanha=${corpo.campanha}`);
    }
    if (c.semGuardado) {
      const g = await page.evaluate(() => localStorage.getItem('ea_origem'));
      if (g) falhas.push('Recusar guardou atribuição');
    }
    console.log(`${falhas.length ? 'FALHA' : 'ok   '}  ${c.nome}${falhas.length ? '\n        ' + falhas.join('\n        ') : ''}`);
    if (!falhas.length) ok++;
    await ctx.close();
  }
  await browser.close();
  console.log(`\nA4: ${ok}/${casos.length} casos`);
  process.exit(ok === casos.length ? 0 : 1);
})();
