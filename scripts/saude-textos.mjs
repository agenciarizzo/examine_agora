#!/usr/bin/env node
/**
 * Portão do texto de saúde, sobre o HTML que o build pré-renderiza:
 *
 *   1. toda página de procedimento com agulha diz quando ir ao pronto-socorro;
 *   2. zero promessa de segurança absoluta e zero frase de saúde já corrigida;
 *   3. toda fonte declarada está na tela, em https e no documento, não na home.
 *
 * Roda no fim do `npm run build`. `--autoteste` planta cada violação e exige
 * que ela reprove.
 *
 * Uso: node scripts/saude-textos.mjs [pasta]   ·   node scripts/saude-textos.mjs --autoteste
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const VEDADO = [
  /\bsem riscos?\b/i,
  /(totalmente|100%|completamente) segur[oa]/i,
  /garante o trajeto/i,
  /não afeta músculos nem nervos/i,
  /causada pela hipertensão/i,
  /mais utilizado no diagnóstico da pré-eclâmpsia/i,
  /maioria dos fatores de risco para a pré-eclâmpsia são modificáveis/i,
  /identificação do câncer em seu estágio inicial/i,
  /diagnosticar o câncer/i,
];

/** `paginas`: { rota: { html, proc, fontes } }. Devolve a lista de falhas. */
function confere(paginas) {
  const falhas = [];
  for (const [rota, { html, proc, fontes = [] }] of Object.entries(paginas)) {
    const visivel = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
    if (proc && !/pronto-socorro/i.test(visivel)) falhas.push(`${rota}: procedimento sem dizer quando ir ao pronto-socorro`);
    for (const re of VEDADO) if (re.test(visivel)) falhas.push(`${rota}: «${visivel.match(re)[0]}»`);
    for (const f of fontes) {
      const u = new URL(f.href);
      if (u.protocol !== 'https:' || u.pathname.length < 2) falhas.push(`${rota}: fonte sem o link do documento (${f.href})`);
      if (!html.includes(`href="${f.href}"`)) falhas.push(`${rota}: fonte fora da tela (${f.href})`);
    }
  }
  return falhas;
}

if (process.argv.includes('--autoteste')) {
  const f = { href: 'https://medlineplus.gov/ency/article/007665.htm' };
  const boa = { html: `<p>vá ao pronto-socorro</p><a href="${f.href}">x</a>`, proc: true, fontes: [f] };
  const casos = [
    ['procedimento sem sinal de alerta', { ...boa, html: `<a href="${f.href}">x</a>` }],
    ['promessa absoluta', { ...boa, html: boa.html + '<p>exame totalmente <b>seguro</b></p>' }],
    ['frase corrigida que volta', { ...boa, html: boa.html + '<p>é causada pela hipertensão arterial</p>' }],
    ['fonte na home da entidade', { ...boa, html: boa.html + '<a href="https://medlineplus.gov/">', fontes: [{ href: 'https://medlineplus.gov/' }] }],
    ['fonte fora da tela', { ...boa, html: '<p>vá ao pronto-socorro</p>' }],
  ];
  let ok = confere({ '/a': boa }).length === 0;
  for (const [nome, p] of casos) {
    const reprova = confere({ '/a': p }).length === 1;
    console.log(`[saude-textos] autoteste · ${nome}: ${reprova ? 'reprova' : 'PASSOU (defeito no portão)'}`);
    ok &&= reprova;
  }
  console.log(`[saude-textos] autoteste ${ok ? `ok (${casos.length + 1}/${casos.length + 1})` : 'FALHOU'}`);
  process.exit(ok ? 0 : 1);
}

const raiz = process.argv[2] ?? '.next/server/app';
const le = (f) => JSON.parse(readFileSync(new URL(`../content/${f}`, import.meta.url), 'utf8'));
const html = (rota) => readFileSync(join(raiz, `${rota.slice(1)}.html`), 'utf8');
const paginas = {};
for (const p of le('ea-landings.json').pages.filter((x) => x.tipo === 'landing'))
  paginas[p.path] = { html: html(p.path), proc: p.grupo === 'proc', fontes: p.fontes };
for (const p of le('posts.json').posts) paginas[`/${p.slug}`] = { html: html(`/${p.slug}`) };

const falhas = confere(paginas);
if (falhas.length) {
  console.error(`[saude-textos] ${falhas.length} falha(s):`);
  for (const f of falhas) console.error('  ✗ ' + f);
  process.exit(1);
}
console.log(`[saude-textos] ${Object.keys(paginas).length} páginas: sinal de alerta nos procedimentos, zero promessa absoluta, fontes na tela.`);
