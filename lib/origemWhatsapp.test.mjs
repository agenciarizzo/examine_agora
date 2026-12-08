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

/* ==========================================================================
 * CONTRATO v2 — rizzo-os → docs/CODIGOS_SEMANA_CLIENTE_MAPA.md §5.b, critério A-b1
 * ========================================================================== */
import {
  corpoDoPedido,
  marcaFinal,
  mesmoToque,
  novoToque,
  origemDoToque,
  paginaDaChegada,
  resolverMarca,
  TOQUE_RE,
} from './origemWhatsapp.ts';

const CLIENTE = '00000000-0000-0000-0000-000000000000';
const TOQUE = 'TESTEtoque000000000001';
const GCLID = 'TESTEgclid0000000000000000001';
const NOVO = (toque = TOQUE, pagina = '/fiv/') => ({toque, pagina});

/** A edge simulada: guarda cada corpo e devolve o que mandarem (código, null = falha, ou lança = fora do ar). */
function edge(resposta = 'K7M4') {
  const corpos = [];
  const pedir = async (corpo) => {
    corpos.push(corpo);
    if (resposta instanceof Error) throw resposta;
    return resposta;
  };
  return {corpos, pedir};
}

/** As 5 chegadas da A5 do pai, uma por origem, já guardadas como o site guarda (com toque e página). */
const CHEGADAS = {
  google_ads: {gclid: GCLID},
  instagram: {utm_source: 'instagram', utm_medium: 'bio', fbclid: 'FB123'},
  meta_ads: {fbclid: 'FB123', utm_source: 'meta', utm_campaign: 'TESTE Natal'},
  google_maps: {utm_source: 'gmb', utm_medium: 'organic'},
  site: {},
};
const guardada = (params) => guardarAtribuicao(null, params, 1_800_000_000_000, NOVO());

test('v2 · com a edge ok, TODA origem sai (ref: XXXX) e o corpo leva a origem certa', async () => {
  for (const [origem, params] of Object.entries(CHEGADAS)) {
    const {corpos, pedir} = edge('K7M4');
    const {marca, codigo} = await resolverMarca(CLIENTE, guardada(params), pedir);
    assert.equal(marca, '(ref: K7M4)', origem);
    assert.equal(codigo, 'K7M4');
    assert.equal(corpos.length, 1, `${origem}: 1 chamada`);
    assert.equal(corpos[0].origem, origem);
    assert.equal(corpos[0].client, CLIENTE);
    assert.equal(corpos[0].pagina, '/fiv/');
  }
});

test('v2 · Google manda o clique e NÃO o toque; as outras mandam o toque e NUNCA um clique', async () => {
  for (const [origem, params] of Object.entries(CHEGADAS)) {
    const corpo = corpoDoPedido(CLIENTE, guardada(params));
    if (origem === 'google_ads') {
      assert.equal(corpo.gclid, GCLID);
      assert.equal(corpo.toque, undefined);
    } else {
      assert.equal(corpo.toque, TOQUE, origem);
      assert.equal(corpo.gclid, undefined, origem);
      assert.ok(!JSON.stringify(corpo).includes('FB123'), `${origem}: fbclid não viaja`);
    }
  }
  assert.equal(corpoDoPedido(CLIENTE, guardada(CHEGADAS.meta_ads)).campanha, 'TESTE Natal');
  assert.equal(corpoDoPedido(CLIENTE, guardada(CHEGADAS.site)).campanha, undefined);
});

test('v2 · edge fora, lenta, 4xx ou fora do alfabeto: Google SEM marca, as outras com a marca antiga (via …)', async () => {
  const antigas = {
    google_ads: '',
    instagram: MARCA_BIO,
    meta_ads: MARCA_ANUNCIO_META,
    google_maps: MARCA_MAPS,
    site: MARCA_SITE,
  };
  for (const falha of [null, 'K0M4', 'k7m4', 'K7M45', new Error('fora do ar')]) {
    for (const [origem, params] of Object.entries(CHEGADAS)) {
      const {corpos, pedir} = edge(falha);
      const {marca, codigo} = await resolverMarca(CLIENTE, guardada(params), pedir);
      assert.equal(marca, antigas[origem], `${origem} com ${falha}`);
      assert.equal(codigo, null);
      assert.equal(corpos.length, 1);
      // A mensagem nunca fica sem origem quando o banco falha, fora do Google (onde (via site) seria mentira).
      assert.equal(marca === '', origem === 'google_ads');
    }
  }
});

test('v2 · Recusar (atribuição nula) → (via site) e ZERO chamada', async () => {
  const {corpos, pedir} = edge('K7M4');
  assert.deepEqual(await resolverMarca(CLIENTE, null, pedir), {marca: MARCA_SITE, codigo: null});
  assert.deepEqual(await resolverMarca(CLIENTE, undefined, pedir), {marca: MARCA_SITE, codigo: null});
  assert.equal(corpos.length, 0);
  assert.equal(corpoDoPedido(CLIENTE, null), null);
});

test('v2 · código já guardado → zero chamada; sem toque (registro de antes do v2) → zero chamada e marca antiga', async () => {
  const {corpos, pedir} = edge('ZZZZ');
  const comCodigo = {...guardada(CHEGADAS.instagram), codigo: 'K7M4'};
  assert.deepEqual(await resolverMarca(CLIENTE, comCodigo, pedir), {marca: '(ref: K7M4)', codigo: 'K7M4'});
  const semToque = {params: {utm_source: 'gmb'}, capturedAt: 1};
  assert.deepEqual(await resolverMarca(CLIENTE, semToque, pedir), {marca: MARCA_MAPS, codigo: null});
  const cliqueCurto = guardada({gclid: 'curto'});
  assert.deepEqual(await resolverMarca(CLIENTE, cliqueCurto, pedir), {marca: '', codigo: null});
  assert.equal(corpos.length, 0);
});

test('v2 · a página vai SEM query nem âncora; fora do formato do banco, não vai', () => {
  assert.equal(paginaDaChegada('/fiv/?gclid=x&utm_source=y'), '/fiv/');
  assert.equal(paginaDaChegada('/whatsapp/#topo'), '/whatsapp/');
  assert.equal(paginaDaChegada('/'), '/');
  assert.equal(paginaDaChegada('/endometriose/sinais%20de/'), '/endometriose/sinais%20de/');
  for (const ruim of ['', null, undefined, 'fiv/', '/a b/', '/ação/', `/${'x'.repeat(200)}`]) {
    assert.equal(paginaDaChegada(ruim), undefined, String(ruim));
  }
  const a = guardarAtribuicao(null, {gclid: GCLID}, 5, NOVO(TOQUE, '/fiv/?gclid=x'));
  assert.equal(a.pagina, '/fiv/');
  assert.equal(corpoDoPedido(CLIENTE, a).pagina, '/fiv/');
});

test('v2 · o toque sobrevive a recarregar (mesma chegada, mesma URL) e é trocado quando chega sinal NOVO', () => {
  const primeira = {...guardarAtribuicao(null, {gclid: GCLID}, 1000, NOVO('TESTEtoqueAAAAAAAAAAAA')), codigo: 'K7M4'};
  // recarregar a mesma URL do anúncio: mesmo toque, mesmo código (cura o [CC-01] da ME)
  assert.equal(guardarAtribuicao(primeira, {gclid: GCLID}, 2000, NOVO('TESTEtoqueBBBBBBBBBBBB')), primeira);
  // navegar pelo site sem sinal: mesmo toque
  assert.equal(guardarAtribuicao(primeira, {}, 3000, NOVO('TESTEtoqueCCCCCCCCCCCC', '/sobre/')), primeira);
  assert.equal(guardarAtribuicao(primeira, {utm_campaign: 'x'}, 3000, NOVO('TESTEtoqueCCCCCCCCCCCC')), primeira);
  // sinal novo: registro novo, toque novo, página nova, código antigo vai embora
  const bio = guardarAtribuicao(primeira, CHEGADAS.instagram, 4000, NOVO('TESTEtoqueDDDDDDDDDDDD', '/sobre/'));
  assert.deepEqual(bio, {params: CHEGADAS.instagram, capturedAt: 4000, toque: 'TESTEtoqueDDDDDDDDDDDD', pagina: '/sobre/'});
  assert.equal(origemDoToque(bio).origem, 'instagram');
});

test('v2 · visita direta ganha registro site com toque; vencido em 90 dias nasce de novo', () => {
  const direta = guardarAtribuicao(null, {}, 5, NOVO());
  assert.deepEqual(direta, {params: {}, capturedAt: 5, toque: TOQUE, pagina: '/fiv/'});
  assert.equal(origemDoToque(direta).origem, 'site');
  assert.equal(guardarAtribuicao(direta, null, 90 * DIA + 5, NOVO('TESTEtoqueEEEEEEEEEEEE')), direta);
  const nova = guardarAtribuicao(direta, null, 90 * DIA + 6, NOVO('TESTEtoqueEEEEEEEEEEEE', '/'));
  assert.equal(nova.toque, 'TESTEtoqueEEEEEEEEEEEE');
  // a mesma URL de anúncio depois de vencida também é chegada nova
  const velha = guardarAtribuicao(null, {gclid: GCLID}, 0, NOVO());
  assert.notEqual(guardarAtribuicao(velha, {gclid: GCLID}, 90 * DIA + 1, NOVO('TESTEtoqueFFFFFFFFFFFF')), velha);
});

test('v2 · registro de antes do v2 (sem toque) ganha o toque sem perder clique nem código', () => {
  const v1 = {params: {gclid: GCLID}, capturedAt: 1000, codigo: 'K7M4'};
  assert.deepEqual(guardarAtribuicao(v1, {}, 2000, NOVO()), {...v1, toque: TOQUE});
  // toque inválido não entra
  assert.equal(guardarAtribuicao(v1, {}, 2000, NOVO('curto')), v1);
  assert.equal(guardarAtribuicao(null, {}, 2000, {toque: null}).toque, undefined);
});

test('v2 · sem `novo`, guardarAtribuicao é a do v1 (os sites que ainda não portaram não mudam)', () => {
  assert.equal(guardarAtribuicao(null, {}, 5), null);
  const antes = A({gclid: CLIQUE}, 1000, {codigo: 'K7M4'});
  assert.deepEqual(guardarAtribuicao(antes, {gclid: CLIQUE}, 2000), {params: {gclid: CLIQUE}, capturedAt: 2000});
});

test('v2 · origemDoToque segue a MESMA ordem do marcaDeOrigem (paridade nas marcas sem código)', () => {
  const casos = [
    ...Object.values(CHEGADAS),
    {gclid: CLIQUE, fbclid: 'x', utm_source: 'instagram', utm_medium: 'bio'},
    {gbraid: CLIQUE},
    {wbraid: CLIQUE},
    {utm_source: 'FB', utm_medium: 'cpc'},
    {utm_source: 'ig', utm_medium: 'PERFIL'},
    {utm_medium: 'gmb'},
    {utm_source: 'newsletter', utm_medium: 'email'},
    {utm_campaign: 'x'},
  ];
  for (const params of casos) {
    const a = A(params);
    assert.equal(marcaFinal(origemDoToque(a).origem, null), marcaDeOrigem(a, null), JSON.stringify(params));
    assert.equal(marcaFinal(origemDoToque(a).origem, 'K7M4'), '(ref: K7M4)');
  }
  assert.equal(origemDoToque(null).origem, 'site');
  assert.equal(origemDoToque(A({utm_campaign: ` ${'c'.repeat(130)} `})).campanha.length, 120);
  assert.equal(origemDoToque(A({utm_campaign: '   '})).campanha, null);
});

test('v2 · novoToque: 22 base64url, aceito pela edge, e sem crypto → null', () => {
  const t = novoToque();
  assert.match(t, /^[A-Za-z0-9_-]{22}$/);
  assert.ok(TOQUE_RE.test(t));
  assert.notEqual(novoToque(), t);
  assert.equal(novoToque((b) => b.fill(0)), 'A'.repeat(22));
  assert.equal(novoToque((b) => b.fill(255)), '_'.repeat(22));
});

test('v2 · mesmoToque: Google compara o clique; as outras, o toque', () => {
  const g = guardada(CHEGADAS.google_ads);
  assert.ok(mesmoToque(g, {...g, toque: 'outro0000000000000000'}));
  const s = guardada(CHEGADAS.site);
  assert.ok(mesmoToque(s, {...s}));
  assert.ok(!mesmoToque(s, {...s, toque: 'outro0000000000000000'}));
  assert.ok(!mesmoToque(null, s));
});

test('v2 · o clique longo nunca aparece em nenhuma marca, com ou sem edge', async () => {
  for (const resposta of ['K7M4', null]) {
    for (const params of Object.values(CHEGADAS)) {
      const {marca} = await resolverMarca(CLIENTE, guardada(params), edge(resposta).pedir);
      assert.ok(!marca.includes(GCLID) && !marca.includes('FB123'));
    }
  }
});
