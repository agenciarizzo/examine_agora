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
  /** O código de 4 do clique desta entrada (vale só pro clique dela). */
  codigo?: string;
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
): Atribuicao | null {
  if (temSinal(chegada)) return {params: {...chegada}, capturedAt: agora};
  if (anterior && estaFresca(anterior, agora)) return anterior;
  return null;
}
