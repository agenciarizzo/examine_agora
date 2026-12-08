#!/usr/bin/env node
/**
 * Portão de metadado da manutenção geral (skill `seo-manutencao` §M-2, itens
 * 1, 3 e 4), sobre o HTML que o build pré-renderiza (`.next/server/app`):
 *
 *   1. `<title>` ≤ 60 e `description` ≤ 155 caracteres, e description presente;
 *   2. zero travessão ou meia-risca (— –) em title, description, og:/twitter: e
 *      JSON-LD (Voz V1);
 *   3. zero `<title>` repetido entre rotas.
 *
 * Roda no fim do `npm run build`: reprova o deploy na Vercel.
 * `--autoteste` prova o portão por mutação: cada violação plantada tem de
 * reprovar, e o caso limpo tem de passar.
 *
 * Uso: node scripts/seo-limites.mjs [pasta]   ·   node scripts/seo-limites.mjs --autoteste
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TETO_TITLE = 60;
const TETO_DESC = 155;
const TRACO = /[—–]/;
/** Não são rota: a página de erro do Next. */
const FORA = new Set(['/_not-found', '/_global-error', '/500', '/404']);

const dec = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const meta = (html, attr, nome) => {
  const m = html.match(new RegExp(`<meta ${attr}="${nome}" content="([^"]*)"`));
  return m ? dec(m[1]) : null;
};

/** Confere um conjunto de páginas `{ rota: html }`. Devolve a lista de falhas. */
export function confere(paginas) {
  const falhas = [];
  const titulos = new Map();
  for (const [rota, html] of Object.entries(paginas)) {
    if (FORA.has(rota)) continue;
    const titulo = dec((html.match(/<title>([^<]*)<\/title>/) || [])[1] ?? '');
    const desc = meta(html, 'name', 'description');
    if (!titulo) falhas.push(`${rota}: sem <title>`);
    if ([...titulo].length > TETO_TITLE) falhas.push(`${rota}: title com ${[...titulo].length} (teto ${TETO_TITLE})`);
    if (desc == null || !desc.trim()) falhas.push(`${rota}: sem description`);
    else if ([...desc].length > TETO_DESC) falhas.push(`${rota}: description com ${[...desc].length} (teto ${TETO_DESC})`);
    const sinais = {
      title: titulo,
      description: desc ?? '',
      'og:title': meta(html, 'property', 'og:title') ?? '',
      'og:description': meta(html, 'property', 'og:description') ?? '',
      'og:image:alt': meta(html, 'property', 'og:image:alt') ?? '',
      'twitter:title': meta(html, 'name', 'twitter:title') ?? '',
      'twitter:description': meta(html, 'name', 'twitter:description') ?? '',
    };
    for (const [k, v] of Object.entries(sinais)) if (TRACO.test(v)) falhas.push(`${rota}: travessão em ${k}`);
    for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      if (TRACO.test(m[1])) {
        const i = m[1].search(TRACO);
        falhas.push(`${rota}: travessão no JSON-LD («${m[1].slice(Math.max(0, i - 30), i + 30)}»)`);
      }
    }
    if (titulo) titulos.set(titulo, [...(titulos.get(titulo) ?? []), rota]);
  }
  for (const [t, rotas] of titulos) if (rotas.length > 1) falhas.push(`title repetido «${t}» em ${rotas.join(', ')}`);
  return falhas;
}

function lePasta(raiz) {
  const paginas = {};
  const anda = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) anda(p);
      else if (f.endsWith('.html')) {
        const rota = p.slice(raiz.length).replace(/\.html$/, '').replace(/\\/g, '/');
        paginas[rota === '/index' ? '/' : rota] = readFileSync(p, 'utf8');
      }
    }
  };
  anda(raiz);
  return paginas;
}

function autoteste() {
  const pag = (t, d, ld = '{"name":"Clínica"}') =>
    `<title>${t}</title><meta name="description" content="${d}"/><script type="application/ld+json">${ld}</script>`;
  const limpo = { '/a': pag('Ultrassom no Recanto | EA', 'Descrição curta.'), '/b': pag('Doppler | EA', 'Outra.') };
  const casos = [
    ['title acima de 60', { ...limpo, '/a': pag('x'.repeat(61), 'ok') }],
    ['description acima de 155', { ...limpo, '/a': pag('Ok | EA', 'y'.repeat(156)) }],
    ['description ausente', { ...limpo, '/a': '<title>Só título | EA</title>' }],
    ['travessão no title', { ...limpo, '/a': pag('Ultrassom — EA', 'ok') }],
    ['meia-risca na description', { ...limpo, '/a': pag('Ok | EA', 'De 8h–18h') }],
    ['travessão no JSON-LD', { ...limpo, '/a': pag('Ok | EA', 'ok', '{"name":"Examine Agora — Imagem"}') }],
    ['title repetido', { ...limpo, '/b': pag('Ultrassom no Recanto | EA', 'Outra.') }],
  ];
  let ok = confere(limpo).length === 0;
  console.log(`[seo-limites] autoteste · limpo passa: ${ok ? 'sim' : 'NÃO'}`);
  for (const [nome, paginas] of casos) {
    const reprova = confere(paginas).length > 0;
    console.log(`[seo-limites] autoteste · ${nome}: ${reprova ? 'reprova' : 'PASSOU (defeito no portão)'}`);
    ok &&= reprova;
  }
  console.log(`[seo-limites] autoteste ${ok ? `ok (${casos.length + 1}/${casos.length + 1})` : 'FALHOU'}`);
  process.exit(ok ? 0 : 1);
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--autoteste')) autoteste();
  const raiz = resolve(process.argv[2] ?? '.next/server/app');
  const paginas = lePasta(raiz);
  const falhas = confere(paginas);
  const n = Object.keys(paginas).filter((r) => !FORA.has(r)).length;
  if (falhas.length) {
    console.error(`[seo-limites] ${falhas.length} falha(s) em ${n} páginas:`);
    for (const f of falhas) console.error('  ✗ ' + f);
    process.exit(1);
  }
  console.log(`[seo-limites] ${n} páginas: title ≤ ${TETO_TITLE}, description ≤ ${TETO_DESC}, zero travessão em metadado e JSON-LD, zero title repetido.`);
}
