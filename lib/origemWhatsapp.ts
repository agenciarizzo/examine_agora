/**
 * A origem da mensagem do WhatsApp — NÚCLEO PURO (rizzo-os → `docs/CRM_CODIGO_CURTO_MAPA.md` §5.8.2, a fonte do contrato).
 *
 * Toda mensagem que sai do site termina numa marca, na última linha, depois de uma linha em branco:
 *   (ref: K7M4)                          clique do Google + código que a edge devolveu (a clínica cola no app)
 *   (via Instagram)                      bio/perfil do Instagram (orgânico)
 *   (via Instagram/Facebook – anúncio)   anúncio da Meta (travessão – = U+2013)
 *   (via Google Maps)                    ficha do Google Meu Negócio
 *   (via site)                           o resto (direta, busca orgânica, outro utm, quem clicou em Recusar)
 * Só o 1º caso tem código; os outros são rótulos para a equipe ler. O clique longo NUNCA entra na mensagem (I5), e
 * clique do Google sem código (edge fora, 429, > 1,5 s, resposta fora do alfabeto) sai SEM marca: `(via site)` seria mentira.
 *
 * Sem DOM, sem storage e sem rede: quem lê `location`/`localStorage` e chama a edge é o site. Assim roda no
 * `node --test` (origemWhatsapp.test.mjs). CADA SITE PORTA este arquivo e o teste; mudou o contrato, muda o §5.8.2 e os dois.
 *
 * ⭐ CONTRATO v2 (rizzo-os → `docs/CODIGOS_SEMANA_CLIENTE_MAPA.md` §5.b, 07/12/2026): TODO contato ganha código, de
 * qualquer origem, e a origem fica gravada no banco junto dele. As funções do fim do arquivo (`origemDoToque`,
 * `novoToque`, `marcaFinal`, `corpoDoPedido`) são o v2; as de cima seguem exportadas e iguais. Com a edge ok, toda
 * mensagem sai `(ref: XXXX)`; com a edge fora, o Google sai SEM marca e as outras origens saem com a marca antiga
 * `(via …)` (a mensagem nunca fica sem origem quando o banco falha). Quem clicou em Recusar: zero chamada, `(via site)`.
 */

/** O alfabeto do código curto: dígitos 2–9 e letras sem I, L, O. Igual ao da edge `crm-click-ref` e do app. */
export const CODIGO_RE = /^[2-9A-HJKMNP-Z]{4}$/;

/** Janela da atribuição guardada, a mesma do clique (padrão da casa). */
export const ATRIBUICAO_TTL_DIAS = 90;

/** Os ids de clique do Google, na ordem em que o 1º vence. Só eles ganham código curto. */
export const CLIQUES_GOOGLE = ['gclid', 'gbraid', 'wbraid'] as const;

/** `utm_source` da Meta (sem diferenciar maiúscula): o `{{site_source_name}}` + o `utm_source=meta` do `url_tags` da casa. */
export const FONTES_META: readonly string[] = ['meta', 'facebook', 'fb', 'instagram', 'ig', 'an', 'msg', 'threads'];
/** `utm_medium` de quem veio da bio/perfil (orgânico), junto com uma fonte Meta. */
export const MEIOS_BIO: readonly string[] = ['bio', 'perfil', 'organic', 'social'];
/** `utm_source` da ficha do Google (`utm_medium=gmb` também vale). */
export const FONTES_MAPS: readonly string[] = ['gmb', 'gbp', 'google_business', 'googlemybusiness', 'google_maps', 'maps'];

export const MARCA_BIO = '(via Instagram)';
export const MARCA_ANUNCIO_META = '(via Instagram/Facebook – anúncio)';
export const MARCA_MAPS = '(via Google Maps)';
export const MARCA_SITE = '(via site)';

/** A atribuição guardada ao lado do clique: só os parâmetros que interessam + quando chegou (+ o código, se a edge já o deu). */
export interface Atribuicao {
  params: Record<string, string>;
  /** epoch ms da chegada: é o que a janela de 90 dias mede. */
  capturedAt: number;
  /** O código de 4 desta entrada (vale só pro clique, ou pro toque, dela). */
  codigo?: string;
  /** v2: o id aleatório desta chegada (`novoToque`); a edge devolve o mesmo código pro mesmo toque. */
  toque?: string;
  /** v2: o caminho da 1ª página desta chegada, sem query (`paginaDaChegada`). */
  pagina?: string;
}

const norm = (v: string | undefined): string => (v ?? '').trim().toLowerCase();

/** O clique do Google guardado (`gclid` > `gbraid` > `wbraid`), ou `null`. */
export function cliqueDoGoogle(params: Record<string, string> | null | undefined): string | null {
  if (!params) return null;
  for (const chave of CLIQUES_GOOGLE) {
    const valor = params[chave];
    if (valor && valor.trim()) return valor;
  }
  return null;
}

/**
 * A marca da mensagem. `atribuicao` é o que está guardado (ou `null`: visita direta, ou quem clicou em Recusar);
 * `codigo` é o que a edge devolveu pro clique dela (ou `null`). Devolve a marca, ou `''` quando o clique do Google
 * ficou sem código (a mensagem sai sem marca nenhuma).
 */
export function marcaDeOrigem(
  atribuicao: {params: Record<string, string>} | null | undefined,
  codigo?: string | null,
): string {
  const p = atribuicao?.params ?? {};
  if (cliqueDoGoogle(p)) return codigo && CODIGO_RE.test(codigo) ? `(ref: ${codigo})` : '';
  const fonte = norm(p.utm_source);
  const meio = norm(p.utm_medium);
  const ehMeta = FONTES_META.includes(fonte);
  // 2 antes de 3 de propósito: o Instagram põe `fbclid` em todo link, até no da bio.
  if (ehMeta && MEIOS_BIO.includes(meio)) return MARCA_BIO;
  if (p.fbclid || ehMeta) return MARCA_ANUNCIO_META;
  if (FONTES_MAPS.includes(fonte) || meio === 'gmb') return MARCA_MAPS;
  return MARCA_SITE;
}

/** Põe a marca na última linha, depois de uma linha em branco. Marca vazia → o texto como está. */
export function comMarca(texto: string, marca: string): string {
  return marca ? `${texto}\n\n${marca}` : texto;
}

/** Esta chegada traz sinal de origem? (id de clique, `utm_source` ou `utm_medium`; `utm_campaign` sozinho não.) */
export function temSinal(chegada: Record<string, string> | null | undefined): boolean {
  if (!chegada) return false;
  return ['gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium'].some((k) => !!chegada[k]);
}

/** O que está guardado ainda vale (janela de 90 dias)? */
export function estaFresca(a: Atribuicao, agora: number, ttlDias: number = ATRIBUICAO_TTL_DIAS): boolean {
  return agora - a.capturedAt <= ttlDias * 24 * 60 * 60 * 1000;
}

/**
 * Regra de guarda: vale o ÚLTIMO TOQUE COM SINAL. Chegada com sinal substitui o registro INTEIRO (o clique antigo do
 * Google não fica colado numa visita nova que veio da bio, e o código dele vai embora junto). Chegada sem sinal NÃO
 * apaga o que está guardado. Quem clicou em Recusar nem chama isto: não captura nada.
 */
export function guardarAtribuicao(
  anterior: Atribuicao | null | undefined,
  chegada: Record<string, string> | null | undefined,
  agora: number,
  novo?: NovoToque,
): Atribuicao | null {
  if (novo) return guardarToque(anterior, chegada, agora, novo);
  if (temSinal(chegada)) return {params: {...chegada}, capturedAt: agora};
  if (anterior && estaFresca(anterior, agora)) return anterior;
  return null;
}

/* ==========================================================================
 * CONTRATO v2 — todo contato pede código (rizzo-os → docs/CODIGOS_SEMANA_CLIENTE_MAPA.md §5.b)
 * ========================================================================== */

/** As origens que a edge `crm-click-ref` grava (`crm_click_refs.origem`). */
export type Origem = 'google_ads' | 'instagram' | 'meta_ads' | 'google_maps' | 'site';

/** O `toque` que a edge aceita (o mesmo check do banco). */
export const TOQUE_RE = /^[A-Za-z0-9_-]{16,64}$/;
/** O clique do Google que a edge aceita: fora disso ela devolveria 400, então nem se pede. */
export const CLIQUE_ACEITO_RE = /^[A-Za-z0-9_-]{20,512}$/;
/** A página que o banco aceita: só o caminho, sem query nem âncora (o mesmo check de `crm_click_refs.pagina`). */
export const PAGINA_RE = /^\/[A-Za-z0-9/._~%-]{0,199}$/;
/** A edge corta a campanha em 120; o site corta antes, pra não mandar o que vai fora. */
export const CAMPANHA_MAX = 120;

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Um toque novo: 22 caracteres base64url (132 bits) do `crypto.getRandomValues`. `aleatorio` só existe pro teste;
 * o site chama `novoToque()`. Sem `crypto` (navegador muito antigo) devolve `null`: sem toque, sem pedido, e a
 * mensagem sai com a marca antiga.
 */
export function novoToque(aleatorio?: (bytes: Uint8Array<ArrayBuffer>) => unknown): string | null {
  const bytes = new Uint8Array(22);
  if (aleatorio) aleatorio(bytes);
  else if (typeof globalThis.crypto?.getRandomValues === 'function') globalThis.crypto.getRandomValues(bytes);
  else return null;
  let toque = '';
  for (let i = 0; i < 22; i++) toque += BASE64URL[bytes[i] & 63];
  return toque;
}

/** O caminho da página, sem query nem âncora; `undefined` se não cabe no que o banco aceita. */
export function paginaDaChegada(caminho: string | null | undefined): string | undefined {
  const limpo = (caminho ?? '').split(/[?#]/)[0];
  return PAGINA_RE.test(limpo) ? limpo : undefined;
}

/** O que a chegada precisa pra nascer um registro v2: o toque sorteado e a página em que a pessoa está. */
export interface NovoToque {
  toque: string | null;
  pagina?: string | null;
}

const mesmosParams = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * A guarda v2 (é o que `guardarAtribuicao` faz quando recebe `novo`). Vale o último toque com sinal, como no v1, e:
 *   · chegada com sinal NOVO (params diferentes do guardado) → registro novo, toque novo, página desta chegada;
 *   · a MESMA chegada de novo (recarregar, voltar pelo mesmo link de anúncio) → o guardado segue, com toque e código:
 *     o toque sobrevive a recarregar, e não nasce um 2º código pra mesma pessoa (cura o [CC-01] da ME);
 *   · chegada sem sinal → o guardado segue (fresco); sem nada guardado, nasce um registro `site` (params vazios),
 *     que é o que dá código à visita direta;
 *   · guardado de antes do v2 (sem toque) ganha o toque, sem perder o clique nem o código.
 */
function guardarToque(
  anterior: Atribuicao | null | undefined,
  chegada: Record<string, string> | null | undefined,
  agora: number,
  novo: NovoToque,
): Atribuicao | null {
  const fresca = anterior && estaFresca(anterior, agora) ? anterior : null;
  const pagina = paginaDaChegada(novo.pagina);
  const nascer = (params: Record<string, string>): Atribuicao => {
    const a: Atribuicao = {params, capturedAt: agora};
    if (novo.toque && TOQUE_RE.test(novo.toque)) a.toque = novo.toque;
    if (pagina) a.pagina = pagina;
    return a;
  };
  if (temSinal(chegada) && !(fresca && mesmosParams(fresca.params, chegada!))) return nascer({...chegada!});
  if (!fresca) return nascer({});
  if (!fresca.toque && novo.toque && TOQUE_RE.test(novo.toque)) return {...fresca, toque: novo.toque};
  return fresca;
}

/**
 * A origem que vai pro banco e a campanha (`utm_campaign`, em toda origem, E12), na MESMA ordem do `marcaDeOrigem`.
 * Sem atribuição (direta sem storage, ou Recusar) → `site`, e quem decide não chamar a edge é o site.
 */
export function origemDoToque(atribuicao: {params: Record<string, string>} | null | undefined): {
  origem: Origem;
  campanha: string | null;
} {
  const p = atribuicao?.params ?? {};
  const campanha = (p.utm_campaign ?? '').trim().slice(0, CAMPANHA_MAX) || null;
  if (cliqueDoGoogle(p)) return {origem: 'google_ads', campanha};
  const fonte = norm(p.utm_source);
  const meio = norm(p.utm_medium);
  const ehMeta = FONTES_META.includes(fonte);
  if (ehMeta && MEIOS_BIO.includes(meio)) return {origem: 'instagram', campanha};
  if (p.fbclid || ehMeta) return {origem: 'meta_ads', campanha};
  if (FONTES_MAPS.includes(fonte) || meio === 'gmb') return {origem: 'google_maps', campanha};
  return {origem: 'site', campanha};
}

/** A marca antiga de cada origem: o que sai quando a edge falha. O Google sai sem marca (como no v1). */
const MARCA_SEM_CODIGO: Record<Origem, string> = {
  google_ads: '',
  instagram: MARCA_BIO,
  meta_ads: MARCA_ANUNCIO_META,
  google_maps: MARCA_MAPS,
  site: MARCA_SITE,
};

/** A marca da mensagem no v2: código válido → `(ref: XXXX)` em qualquer origem; sem código → a marca antiga. */
export function marcaFinal(origem: Origem, codigo?: string | null): string {
  if (codigo && CODIGO_RE.test(codigo)) return `(ref: ${codigo})`;
  return MARCA_SEM_CODIGO[origem] ?? MARCA_SITE;
}

/** O corpo v2 que vai pra edge `crm-click-ref` (POST `text/plain`). */
export interface CorpoPedido {
  client: string;
  origem: Origem;
  gclid?: string;
  toque?: string;
  campanha?: string;
  pagina?: string;
  clicked_at: number;
}

/**
 * Monta o corpo v2, ou `null` quando não há o que pedir (sem atribuição = Recusar ou sem storage; Google com clique
 * fora do formato; outra origem sem toque válido). `null` = zero chamada, e a mensagem sai com `marcaFinal(origem)`.
 * O Google manda o clique e NÃO manda o toque (a edge o ignoraria); as outras mandam o toque e NUNCA um clique.
 */
export function corpoDoPedido(cliente: string, atribuicao: Atribuicao | null | undefined): CorpoPedido | null {
  if (!atribuicao) return null;
  const {origem, campanha} = origemDoToque(atribuicao);
  const corpo: CorpoPedido = {client: cliente, origem, clicked_at: atribuicao.capturedAt};
  if (origem === 'google_ads') {
    const clique = cliqueDoGoogle(atribuicao.params);
    if (!clique || !CLIQUE_ACEITO_RE.test(clique)) return null;
    corpo.gclid = clique;
  } else {
    if (!atribuicao.toque || !TOQUE_RE.test(atribuicao.toque)) return null;
    corpo.toque = atribuicao.toque;
  }
  if (campanha) corpo.campanha = campanha;
  const pagina = paginaDaChegada(atribuicao.pagina);
  if (pagina) corpo.pagina = pagina;
  return corpo;
}

/** O guardado ainda é o mesmo toque (pra gravar o código ao lado dele, e não no de outra aba)? */
export function mesmoToque(a: Atribuicao | null | undefined, b: Atribuicao | null | undefined): boolean {
  if (!a || !b) return false;
  const ga = cliqueDoGoogle(a.params);
  if (ga) return ga === cliqueDoGoogle(b.params);
  return !!a.toque && a.toque === b.toque;
}

/**
 * O caminho inteiro da marca, com a rede injetada (`pedir` é o `fetch` do site, que devolve o código ou `null` em
 * qualquer falha: fora do ar, 4xx/5xx, > 1,5 s, resposta fora do alfabeto). Sem corpo → ZERO chamada. Código já
 * guardado e válido → zero chamada (a edge devolveria o mesmo). Devolve a marca e o código novo pra guardar.
 */
export async function resolverMarca(
  cliente: string,
  atribuicao: Atribuicao | null | undefined,
  pedir: (corpo: CorpoPedido) => Promise<string | null>,
): Promise<{marca: string; codigo: string | null}> {
  const {origem} = origemDoToque(atribuicao);
  const guardado = atribuicao?.codigo && CODIGO_RE.test(atribuicao.codigo) ? atribuicao.codigo : null;
  if (guardado) return {marca: marcaFinal(origem, guardado), codigo: guardado};
  const corpo = corpoDoPedido(cliente, atribuicao);
  if (!corpo) return {marca: marcaFinal(origem, null), codigo: null};
  let codigo: string | null = null;
  try {
    const resposta = await pedir(corpo);
    codigo = resposta && CODIGO_RE.test(resposta) ? resposta : null;
  } catch {
    codigo = null;
  }
  return {marca: marcaFinal(origem, codigo), codigo};
}
