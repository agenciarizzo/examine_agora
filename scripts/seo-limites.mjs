#!/usr/bin/env node
/**
 * Portão de metadado da manutenção geral (skill `seo-manutencao` §M-2, itens
 * 1, 3 e 4), sobre o HTML que o build pré-renderiza (`.next/server/app`):
 *
 *   1. `<title>` ≤ 60 e `description` ≤ 155 caracteres, e description presente;
 *   2. zero travessão ou meia-risca (— –) em title, description, og:/twitter: e
 *      JSON-LD (Voz V1);
 *   3. zero `<title>` repetido entre rotas;
 *   4. zero frase que deixou de valer (nome errado da clínica, tempo de casa
 *      contado em anos, resultado pela internet) e zero promessa que já saiu;
 *   5. `BlogPosting` com imagem absoluta e data com o fuso de Brasília;
 *   6. fora do HTML: `robots.txt` sem `Disallow` do `/whatsapp`, ícone do site,
 *      imagem de `public/` até 500 KB e grade que cabe em 360 px.
 *
 * Roda no fim do `npm run build`: reprova o deploy na Vercel.
 * `--autoteste` prova o portão por mutação: cada violação plantada tem de
 * reprovar, e o caso limpo tem de passar.
 *
 * Uso: node scripts/seo-limites.mjs [pasta]   ·   node scripts/seo-limites.mjs --autoteste
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TETO_TITLE = 60;
const TETO_DESC = 155;
const TRACO = /[—–]/;
const TETO_IMAGEM_KB = 500;
/** 360 px menos o respiro de 24 px de cada lado: coluna mínima maior que isso rola de lado. */
const COLUNA_360 = 312;
const VENCIDO = [
  ['nome errado da clínica', /\bn?a Exame Agora\b/],
  ['tempo de casa que envelhece (use "desde 2012")', /Com (\d+ anos|uma década) de experiência, (a )?Examine/],
  ['resultado pela internet (serviço descontinuado)', /resultados?( do exame)? on-?line/i],
  ['promessa de amostra garantida', /garantindo material/i],
];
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
    if (/^Referência em/i.test(desc ?? '')) falhas.push(`${rota}: description com autopromoção («Referência em»)`);
    const visivel = dec(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ');
    for (const [nome, re] of VENCIDO) if (re.test(visivel)) falhas.push(`${rota}: ${nome} («${visivel.match(re)[0]}»)`);
    for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      const post = (JSON.parse(m[1])['@graph'] ?? []).find((n) => n['@type'] === 'BlogPosting');
      if (post && !/^https:\/\//.test(post.image ?? '')) falhas.push(`${rota}: BlogPosting sem imagem absoluta`);
      if (post && ![post.datePublished, post.dateModified].every((d) => /T.*-03:00$/.test(d ?? '')))
        falhas.push(`${rota}: BlogPosting com data sem fuso`);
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

/** O que não está no HTML. Recebe tudo pronto, pra o autoteste plantar a violação. */
export function confereFora({ robots, icone, imagens, fontes }) {
  const falhas = [];
  if (/Disallow:\s*\/whatsapp/.test(robots)) falhas.push('robots.txt: Disallow do /whatsapp impede o Google de ler o noindex');
  if (!icone) falhas.push('public/favicon.ico: ausente');
  for (const [f, kb] of Object.entries(imagens)) if (kb > TETO_IMAGEM_KB) falhas.push(`${f}: ${kb} KB (teto ${TETO_IMAGEM_KB})`);
  for (const [f, txt] of Object.entries(fontes))
    for (const m of txt.matchAll(/minmax\((\d+)px/g))
      if (Number(m[1]) > COLUNA_360) falhas.push(`${f}: coluna mínima de ${m[1]}px rola de lado em 360 px (use min(100%,${m[1]}px))`);
  return falhas;
}

function arquivos(dir, filtro, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) arquivos(p, filtro, acc);
    else if (filtro.test(f)) acc.push(p);
  }
  return acc;
}

function leFora(raiz) {
  const mapa = (lista, fn) => Object.fromEntries(lista.map((f) => [f, fn(f)]));
  return {
    robots: readFileSync(join(raiz, 'robots.txt.body'), 'utf8'),
    icone: existsSync('public/favicon.ico'),
    imagens: mapa(arquivos('public', /\.(jpe?g|png|webp|ico)$/), (f) => Math.round(statSync(f).size / 1024)),
    fontes: mapa([...arquivos('app', /\.tsx$/), ...arquivos('components', /\.tsx$/)], (f) => readFileSync(f, 'utf8')),
  };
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
    ['nome errado da clínica', { ...limpo, '/a': pag('Ok | EA', 'ok') + '<p>Faça na Exame Agora, no Recanto.</p>' }],
    ['tempo de casa em anos', { ...limpo, '/a': pag('Ok | EA', 'ok') + '<p>Com 8 anos de experiência, a <a href="/">Examine Agora</a></p>' }],
    ['resultado pela internet', { ...limpo, '/a': pag('Ok | EA', 'ok') + '<p>o resultado do exame on-line</p>' }],
    ['amostra garantida', { ...limpo, '/a': pag('Ok | EA', 'ok') + '<p>dentro do nódulo, garantindo material</p>' }],
    ['autopromoção na description', { ...limpo, '/a': pag('Ok | EA', 'Referência em biópsias') }],
    ['artigo sem imagem', { ...limpo, '/a': pag('Ok | EA', 'ok', '{"@graph":[{"@type":"BlogPosting","datePublished":"2026-01-01T12:00:00-03:00","dateModified":"2026-01-01T12:00:00-03:00"}]}') }],
    ['artigo com data sem fuso', { ...limpo, '/a': pag('Ok | EA', 'ok', '{"@graph":[{"@type":"BlogPosting","image":"https://x/y.jpg","datePublished":"2026-01-01","dateModified":"2026-01-01"}]}') }],
  ];
  const foraLimpo = { robots: 'User-Agent: *\nAllow: /', icone: true, imagens: { 'a.jpg': 90 }, fontes: { 'a.tsx': 'minmax(min(100%,320px),1fr) minmax(300px,1fr)' } };
  const casosFora = [
    ['Disallow do degrau', { ...foraLimpo, robots: 'Disallow: /whatsapp' }],
    ['favicon ausente', { ...foraLimpo, icone: false }],
    ['imagem acima de 500 KB', { ...foraLimpo, imagens: { 'a.jpg': 534 } }],
    ['coluna que rola em 360 px', { ...foraLimpo, fontes: { 'a.tsx': 'minmax(320px,1fr)' } }],
  ];
  let ok = confere(limpo).length === 0 && confereFora(foraLimpo).length === 0;
  console.log(`[seo-limites] autoteste · limpo passa: ${ok ? 'sim' : 'NÃO'}`);
  const provas = [...casos.map(([n, p]) => [n, confere(p)]), ...casosFora.map(([n, f]) => [n, confereFora(f)])];
  for (const [nome, achado] of provas) {
    const reprova = achado.length === 1;
    console.log(`[seo-limites] autoteste · ${nome}: ${reprova ? 'reprova' : 'PASSOU (defeito no portão)'}`);
    ok &&= reprova;
  }
  console.log(`[seo-limites] autoteste ${ok ? `ok (${provas.length + 1}/${provas.length + 1})` : 'FALHOU'}`);
  process.exit(ok ? 0 : 1);
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--autoteste')) autoteste();
  const raiz = resolve(process.argv[2] ?? '.next/server/app');
  const paginas = lePasta(raiz);
  const falhas = [...confere(paginas), ...confereFora(leFora(raiz))];
  const n = Object.keys(paginas).filter((r) => !FORA.has(r)).length;
  if (falhas.length) {
    console.error(`[seo-limites] ${falhas.length} falha(s) em ${n} páginas:`);
    for (const f of falhas) console.error('  ✗ ' + f);
    process.exit(1);
  }
  console.log(`[seo-limites] ${n} páginas: title ≤ ${TETO_TITLE}, description ≤ ${TETO_DESC}, zero travessão em metadado e JSON-LD, zero title repetido, zero frase vencida, imagens e grade no limite.`);
}
