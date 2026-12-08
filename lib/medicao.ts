import { guardarAtribuicao, cliqueDoGoogle, estaFresca, mesmoToque, novoToque, type Atribuicao } from './origemWhatsapp';

/**
 * Medição de audiência e atribuição de clique pago.
 *
 * Duas coisas moram aqui: o carregamento do Google Analytics e a captura do
 * identificador de clique que o Google Ads (ou o Meta) põe na URL da landing.
 *
 * A origem viaja depois na mensagem do WhatsApp, numa marca na última linha
 * (`lib/origemWhatsapp.ts`): `(ref: K7M4)` com o código curto que o RizzoOS dá
 * ao clique do Google (`lib/codigoCurto.ts`) ou `(via …)` com a origem. O
 * clique longo nunca vai na mensagem.
 *
 * Modelo de escolha: a medição roda desde a primeira visita e o aviso informa,
 * em vez de barrar. Só o "recusar" desliga — e desliga tudo, medição e
 * atribuição. Ausência de escolha significa medindo, não parado.
 *
 * Este arquivo é puro de propósito: nada de DOM além de `localStorage`, para
 * que a regra de negócio fique testável e longe do componente.
 */

/** `aceito` aqui quer dizer "avisado e seguiu adiante". */
export type EscolhaDeMedicao = 'aceito' | 'recusado';

const CHAVE_ESCOLHA = 'ea_medicao';
const CHAVE_ORIGEM = 'ea_origem';

/**
 * Sinais de origem lidos da URL da landing (contrato rizzo-os →
 * `docs/CRM_CODIGO_CURTO_MAPA.md` §5.8.2): os ids de clique e os dois `utm`
 * que decidem a marca da mensagem, mais a `utm_campaign` (v2: a campanha do
 * anúncio vai pro banco; sozinha ela não é sinal de origem).
 */
const SINAIS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign'] as const;

/**
 * O valor entra numa mensagem que a paciente vê e envia, então é tratado como
 * entrada hostil: só o alfabeto que os identificadores de clique realmente
 * usam, e com teto de tamanho.
 */
const VALOR_VALIDO = /^[A-Za-z0-9._-]{1,200}$/;

/** A chegada desta visita: só os sinais válidos presentes na URL, ou `null` se não há nenhum. */
export function origemDaUrl(search: string): Record<string, string> | null {
  const q = new URLSearchParams(search);
  const chegada: Record<string, string> = {};
  for (const chave of SINAIS) {
    const valor = q.get(chave);
    if (valor && VALOR_VALIDO.test(valor)) chegada[chave] = valor;
  }
  return Object.keys(chegada).length ? chegada : null;
}

/** O rótulo do evento de analytics: o tipo do clique pago guardado, ou `organico`. */
export function tipoDaOrigem(a: Atribuicao | null): string {
  if (!a) return 'organico';
  if (cliqueDoGoogle(a.params)) return ['gclid', 'gbraid', 'wbraid'].find((k) => a.params[k]) ?? 'organico';
  return a.params.fbclid ? 'fbclid' : 'organico';
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    // Navegador com storage bloqueado: a medição desliga sozinha, sem quebrar.
    return null;
  }
}

export function leEscolha(): EscolhaDeMedicao | null {
  const v = storage()?.getItem(CHAVE_ESCOLHA);
  return v === 'aceito' || v === 'recusado' ? v : null;
}

export function salvaEscolha(v: EscolhaDeMedicao): void {
  try {
    storage()?.setItem(CHAVE_ESCOLHA, v);
  } catch {
    /* sem storage, a escolha vale só para esta visita */
  }
}

/** Apaga o que a medição guardou — usado quando o visitante recusa. */
export function limpaOrigem(): void {
  try {
    storage()?.removeItem(CHAVE_ORIGEM);
  } catch {
    /* nada a fazer */
  }
}

/**
 * A atribuição guardada (90 dias, ao lado do clique), ou `null`. Registro no
 * formato antigo (`{tipo, valor, ts}`) não casa com este e é ignorado.
 */
export function leOrigem(agora = Date.now()): Atribuicao | null {
  const cru = storage()?.getItem(CHAVE_ORIGEM);
  if (!cru) return null;

  try {
    const o = JSON.parse(cru) as Atribuicao;
    const valida =
      !!o &&
      typeof o.params === 'object' &&
      o.params !== null &&
      typeof o.capturedAt === 'number' &&
      Object.values(o.params).every((v) => typeof v === 'string' && VALOR_VALIDO.test(v)) &&
      estaFresca(o, agora);
    return valida ? o : null;
  } catch {
    return null;
  }
}

/**
 * Guarda a chegada pela regra do último toque com sinal: sinal novo substitui o
 * registro inteiro; chegada sem sinal não apaga o que já está guardado. Devolve
 * o que vale depois da regra.
 */
export function salvaOrigem(chegada: Record<string, string> | null, agora = Date.now()): Atribuicao | null {
  const anterior = leOrigem(agora);
  // A mesma chegada de novo (recarga, ou o degrau lendo a URL que o layout já leu) não troca o registro: o código
  // curto que já veio da edge fica ao lado do clique (registro sem toque, de antes do v2, passa pela guarda e ganha o toque).
  if (anterior?.toque && chegada && SINAIS.every((k) => (chegada[k] ?? '') === (anterior.params[k] ?? ''))) return anterior;
  // v2: todo registro nasce com toque e página (a edge dá código a toda origem).
  const atual = guardarAtribuicao(anterior, chegada, agora, { toque: novoToque(), pagina: window.location.pathname });
  if (atual && atual !== anterior) {
    try {
      storage()?.setItem(CHAVE_ORIGEM, JSON.stringify(atual));
    } catch {
      /* sem storage, a origem vale só para esta visita */
    }
  }
  return atual;
}

/** Guarda o código ao lado do clique/toque, só se o guardado ainda é o MESMO (outra aba pode ter trocado). */
export function salvaOrigemComCodigo(comCodigo: Atribuicao): void {
  try {
    if (mesmoToque(leOrigem(), comCodigo)) {
      storage()?.setItem(CHAVE_ORIGEM, JSON.stringify(comCodigo));
    }
  } catch {
    /* sem storage: o código vale só pra esta mensagem */
  }
}
