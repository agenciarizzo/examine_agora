// IndexNow: avisa que as URLs do site mudaram (Padrão Rizzo §I e §M-2.7, skill seo-manutencao; porte do
// scaffold/site-cliente/kit/scripts/indexnow.mjs do rizzo-os). Doc-mapa: rizzo-os → docs/EA_SEO_MANUTENCAO_MAPA.md §12.
//
// Um aviso chega ao Bing (que alimenta Copilot, DuckDuckGo, Yahoo e o ChatGPT Search), Yandex,
// Seznam e Naver. O Google não usa IndexNow: lá vale o sitemap no Search Console.
//
// A chave NÃO é credencial: o protocolo exige que ela fique pública na raiz do site
// (`public/<chave>.txt`), e é assim que o buscador confere que o aviso veio do dono do domínio.
// Trocar de chave = apagar o .txt antigo e criar outro.
//
// Uso, DEPOIS do deploy de produção (o squash na `main` publica sozinho na Vercel):
//   npm run indexnow -- /rota-a /rota-b  → avisa SÓ as rotas alteradas (o normal, §M-2.7)
//   npm run indexnow                     → avisa todas as URLs do sitemap de PRODUÇÃO
//   npm run indexnow -- --seco  → só mostra o que mandaria, sem avisar ninguém
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
// O host vem do mesmo lugar de todos os sinais de host do site: "site" em content/ea-landings.json.
const SITE = (process.env.SITE_URL || 'https://' + JSON.parse(readFileSync(join(RAIZ, 'content/ea-landings.json'), 'utf8')).clinica.site).replace(/\/$/, '');
const SECO = process.argv.includes('--seco');

const chaves = readdirSync(join(RAIZ, 'public')).filter((n) => /^[a-f0-9]{32}\.txt$/.test(n));
if (chaves.length !== 1) {
  console.error(`[indexnow] esperava 1 chave em public/<32 hex>.txt, achei ${chaves.length}.`);
  process.exit(1);
}
const chave = chaves[0].replace(/\.txt$/, '');
if (readFileSync(join(RAIZ, 'public', chaves[0]), 'utf8').trim() !== chave) {
  console.error('[indexnow] o conteúdo do .txt tem que ser a própria chave.');
  process.exit(1);
}
const keyLocation = `${SITE}/${chave}.txt`;

// 1. A chave tem que estar NO AR (senão o buscador recusa com 403).
// A Vercel devolve 429 a IP de nuvem com UA genérico (§M-1.2); com o UA de robô passa.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)' };
const k = await fetch(keyLocation, { redirect: 'manual', headers: UA });
const kTexto = k.status === 200 ? (await k.text()).trim() : '';
if (kTexto !== chave) {
  console.error(`[indexnow] ${keyLocation} respondeu ${k.status}${kTexto ? ' com outro conteúdo' : ''}. O deploy com a chave já subiu?`);
  process.exit(1);
}

// 2. URLs = as do sitemap de produção (a mesma lista que o Google lê).
const sm = await fetch(`${SITE}/sitemap.xml`, { headers: UA });
if (sm.status !== 200) {
  console.error(`[indexnow] ${SITE}/sitemap.xml respondeu ${sm.status}.`);
  process.exit(1);
}
const doSitemap = [...(await sm.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
// Rotas pedidas na linha de comando (ex.: /convenios): só elas, e cada uma tem de estar no sitemap.
const pedidas = process.argv.slice(2).filter((a) => a.startsWith('/'));
const caminho = (u) => new URL(u).pathname.replace(/\/$/, '') || '/';
const naoNoSitemap = pedidas.filter((p) => !doSitemap.some((u) => caminho(u) === (p.replace(/\/$/, '') || '/')));
if (naoNoSitemap.length) {
  console.error(`[indexnow] fora do sitemap (noindex, redirect ou erro de digitação): ${naoNoSitemap.join(', ')}`);
  process.exit(1);
}
const urlList = pedidas.length
  ? doSitemap.filter((u) => pedidas.some((p) => caminho(u) === (p.replace(/\/$/, '') || '/')))
  : doSitemap;
const host = new URL(SITE).host;
const fora = urlList.filter((u) => new URL(u).host !== host);
if (!urlList.length || fora.length) {
  console.error(`[indexnow] sitemap com ${urlList.length} URL(s)${fora.length ? `, ${fora.length} fora de ${host}: ${fora.join(', ')}` : ''}.`);
  process.exit(1);
}

console.log(`[indexnow] ${urlList.length} URL(s) de ${host}, chave em ${keyLocation}`);
urlList.forEach((u) => console.log(`  ${u}`));
if (SECO) {
  console.log('[indexnow] --seco: nada foi enviado.');
  process.exit(0);
}

// 3. O aviso. 200 = aceito; 202 = recebido, a chave ainda vai ser conferida (normal na 1ª vez).
const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key: chave, keyLocation, urlList }),
});
const corpo = (await r.text()).trim();
console.log(`[indexnow] api.indexnow.org respondeu ${r.status}${corpo ? `: ${corpo.slice(0, 200)}` : ''}`);
process.exit(r.status === 200 || r.status === 202 ? 0 : 1);
