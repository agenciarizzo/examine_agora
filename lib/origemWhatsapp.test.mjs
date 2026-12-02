/**
 * A origem da mensagem do WhatsApp (rizzo-os → docs/CRM_CODIGO_CURTO_MAPA.md §5.8.2, critério A1).
 * Roda com `node --test` (Node 22+, strip-types), sem navegador.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  cliqueDoGoogle,
  comMarca,
  guardarAtribuicao,
  marcaDeOrigem,
  MARCA_ANUNCIO_META,
  MARCA_BIO,
  MARCA_MAPS,
  MARCA_SITE,
} from './origemWhatsapp.ts';

const CLIQUE = 'TESTEcodigo0000000000000001';
const DIA = 24 * 60 * 60 * 1000;
const A = (params, capturedAt = 1_800_000_000_000, extra = {}) => ({params, capturedAt, ...extra});

test('clique do Google + código → (ref: K7M4), e o clique longo ausente', () => {
  const marca = marcaDeOrigem(A({gclid: CLIQUE}), 'K7M4');
  assert.equal(marca, '(ref: K7M4)');
  assert.ok(!comMarca('Olá', marca).includes(CLIQUE));
  assert.equal(marcaDeOrigem(A({gbraid: CLIQUE}), 'K7M4'), '(ref: K7M4)');
  assert.equal(marcaDeOrigem(A({wbraid: CLIQUE}), 'K7M4'), '(ref: K7M4)');
});

test('clique do Google sem código válido (edge fora, lenta, 429, alfabeto errado) → SEM marca', () => {
  for (const c of [null, undefined, '', 'K0M4', 'KIM4', 'k7m4', 'K7M45', 'K7M']) {
    assert.equal(marcaDeOrigem(A({gclid: CLIQUE}), c), '', `código ${c}`);
  }
});

test('Google vence tudo: gclid junto de fbclid/utm de Meta/Maps ainda é ref', () => {
  assert.equal(marcaDeOrigem(A({gclid: CLIQUE, fbclid: 'x', utm_source: 'instagram', utm_medium: 'bio'}), 'K7M4'), '(ref: K7M4)');
});

test('fbclid → anúncio da Meta (travessão U+2013)', () => {
  assert.equal(marcaDeOrigem(A({fbclid: 'abc'}), 'K7M4'), '(via Instagram/Facebook – anúncio)');
  assert.ok(MARCA_ANUNCIO_META.includes('–'));
});

test('utm_source da Meta (qualquer caixa) → anúncio; com outro medium também', () => {
  for (const s of ['meta', 'Facebook', 'FB', 'instagram', 'ig', 'an', 'msg', 'threads']) {
    assert.equal(marcaDeOrigem(A({utm_source: s, utm_medium: 'cpc'})), MARCA_ANUNCIO_META, s);
  }
  assert.equal(marcaDeOrigem(A({utm_source: 'meta'})), MARCA_ANUNCIO_META);
});

test('instagram + bio, mesmo com fbclid junto → (via Instagram)', () => {
  assert.equal(marcaDeOrigem(A({utm_source: 'instagram', utm_medium: 'bio', fbclid: 'abc'})), MARCA_BIO);
  for (const m of ['bio', 'perfil', 'organic', 'social', 'BIO']) {
    assert.equal(marcaDeOrigem(A({utm_source: 'ig', utm_medium: m})), MARCA_BIO, m);
  }
});

test('ficha do Google → (via Google Maps)', () => {
  for (const s of ['gmb', 'gbp', 'google_business', 'googlemybusiness', 'google_maps', 'maps', 'GMB']) {
    assert.equal(marcaDeOrigem(A({utm_source: s})), MARCA_MAPS, s);
  }
  assert.equal(marcaDeOrigem(A({utm_medium: 'gmb'})), MARCA_MAPS);
  assert.equal(marcaDeOrigem(A({utm_source: 'gmb', utm_medium: 'organic', utm_campaign: 'ficha'})), MARCA_MAPS);
});

test('nada, outro utm, ou Recusar (atribuição nula) → (via site)', () => {
  assert.equal(marcaDeOrigem(null), MARCA_SITE);
  assert.equal(marcaDeOrigem(undefined, 'K7M4'), MARCA_SITE);
  assert.equal(marcaDeOrigem(A({})), MARCA_SITE);
  assert.equal(marcaDeOrigem(A({utm_source: 'newsletter', utm_medium: 'email'})), MARCA_SITE);
  assert.equal(marcaDeOrigem(A({utm_campaign: 'x'}), 'K7M4'), MARCA_SITE);
});

test('comMarca: última linha, depois de uma linha em branco; marca vazia não mexe', () => {
  assert.equal(comMarca('Olá!\nPágina: x.', '(via site)'), 'Olá!\nPágina: x.\n\n(via site)');
  assert.equal(comMarca('Olá!', ''), 'Olá!');
});

test('cliqueDoGoogle: gclid > gbraid > wbraid; fbclid não conta', () => {
  assert.equal(cliqueDoGoogle({wbraid: 'w', gbraid: 'g'}), 'g');
  assert.equal(cliqueDoGoogle({gclid: 'c', gbraid: 'g'}), 'c');
  assert.equal(cliqueDoGoogle({fbclid: 'f'}), null);
  assert.equal(cliqueDoGoogle(null), null);
});

test('guarda: chegada com sinal novo substitui o registro INTEIRO (clique e código antigos vão embora)', () => {
  const antes = A({gclid: CLIQUE}, 1000, {codigo: 'K7M4'});
  const depois = guardarAtribuicao(antes, {utm_source: 'instagram', utm_medium: 'bio'}, 2000);
  assert.deepEqual(depois, {params: {utm_source: 'instagram', utm_medium: 'bio'}, capturedAt: 2000});
  assert.equal(marcaDeOrigem(depois), MARCA_BIO);
  assert.equal(depois.codigo, undefined);
});

test('guarda: chegada sem sinal NÃO apaga o guardado (direta, utm_campaign sozinho)', () => {
  const antes = A({gclid: CLIQUE}, 1000, {codigo: 'K7M4'});
  assert.equal(guardarAtribuicao(antes, {}, 2000), antes);
  assert.equal(guardarAtribuicao(antes, {utm_campaign: 'x'}, 2000), antes);
  assert.equal(guardarAtribuicao(antes, null, 2000), antes);
});

test('guarda: vencido em 90 dias não volta; sem nada guardado e sem sinal → null', () => {
  const antes = A({gclid: CLIQUE}, 0);
  assert.equal(guardarAtribuicao(antes, {}, 90 * DIA), antes);
  assert.equal(guardarAtribuicao(antes, {}, 90 * DIA + 1), null);
  assert.equal(guardarAtribuicao(null, {}, 5), null);
  assert.deepEqual(guardarAtribuicao(null, {fbclid: 'f'}, 5), {params: {fbclid: 'f'}, capturedAt: 5});
});

test('o clique longo nunca aparece em nenhuma marca possível', () => {
  const todas = [
    A({gclid: CLIQUE}), A({fbclid: CLIQUE}), A({utm_source: 'gmb'}), A({utm_source: 'ig', utm_medium: 'bio'}), A({}), null,
  ].map((a) => marcaDeOrigem(a, 'K7M4'));
  for (const m of todas) assert.ok(!m.includes(CLIQUE));
});
