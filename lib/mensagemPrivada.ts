/**
 * A mensagem com DADO PESSOAL (nome, convênio, pedido médico, observação livre) nunca viaja na URL.
 *
 * O endereço da página vai para o GA4 (`page_location`) — contra a política do Google e a LGPD. Quem monta a
 * mensagem (o modal de pré-agendamento) guarda o texto COMPLETO no storage e o link do degrau
 * (`/whatsapp?m=…`) leva só o texto padrão, sem dado pessoal. O degrau lê o storage primeiro e APAGA a chave na
 * 1ª leitura. Storage indisponível: o link cai no texto padrão, e a mensagem sai sem os dados (ausência honesta).
 *
 * ⚠️ `localStorage` com validade curta, e NÃO `sessionStorage` (medido na prova scripts/prova-pii-url.cjs): o
 * "Enviar no WhatsApp" abre o degrau em aba nova com `rel="noopener"`, e aba aberta com noopener nasce com o
 * `sessionStorage` VAZIO — a mensagem completa nunca chegaria. Tirar o `noopener` para copiar o storage
 * entregaria `window.opener` ao WhatsApp. Por isso o recibo carrega a hora e vale `VALIDADE_MS`.
 *
 * Contrato do rizzo-os: `docs/CRM_CODIGO_CURTO_MAPA.md` §5.8.6.
 */
export const CHAVE_MENSAGEM_PRIVADA = 'ea:mensagem-privada';

/** Quanto tempo o texto guardado vale: o tempo de abrir o degrau, não de ficar no navegador. */
export const VALIDADE_MS = 10 * 60 * 1000;

/** Guarda a mensagem completa para o degrau. Devolve `false` se o storage falhou (o link segue com o texto padrão). */
export function guardaMensagemPrivada(mensagem: string): boolean {
  try {
    localStorage.setItem(CHAVE_MENSAGEM_PRIVADA, JSON.stringify({ m: mensagem, t: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** Tira a mensagem guardada (modal fechado sem enviar: nada de dado pessoal esquecido no navegador). */
export function limpaMensagemPrivada(): void {
  try {
    localStorage.removeItem(CHAVE_MENSAGEM_PRIVADA);
  } catch {
    // sem storage, nada a limpar
  }
}

// O StrictMode (dev) roda o efeito do degrau duas vezes: a 2ª leitura acharia a chave já apagada. A 1ª leitura
// fica na memória da página — que morre quando o degrau troca pelo WhatsApp.
let lida: string | null | undefined;

/** Lê a mensagem guardada e APAGA a chave na 1ª leitura. `null` se não há (ou o storage falhou). */
export function leMensagemPrivada(): string | null {
  if (lida !== undefined) return lida;
  let valor: string | null = null;
  try {
    const bruto = localStorage.getItem(CHAVE_MENSAGEM_PRIVADA);
    localStorage.removeItem(CHAVE_MENSAGEM_PRIVADA);
    const r = bruto ? (JSON.parse(bruto) as { m?: unknown; t?: unknown }) : null;
    if (r && typeof r.m === 'string' && typeof r.t === 'number' && Date.now() - r.t < VALIDADE_MS) valor = r.m;
  } catch {
    valor = null;
  }
  lida = valor || null;
  return lida;
}
