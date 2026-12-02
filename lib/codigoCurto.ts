/**
 * O código curto do CRM Plugado (rizzo-os → `docs/CRM_CODIGO_CURTO_MAPA.md` §2.3 e §5.8.2; molde: site da MG).
 * O degrau `/whatsapp` pede ao RizzoOS um código de 4 letras e números pro clique do Google guardado e o põe
 * no `(ref: …)`, no lugar do clique longo. A clínica cola esses 4 em CRM · Pacientes.
 *
 * Borda impura (rede + storage); o núcleo puro é `origemWhatsapp.ts`. Nunca lança.
 */
import { leEscolha, leOrigem, salvaOrigemComCodigo } from './medicao';
import { CODIGO_RE, cliqueDoGoogle, type Atribuicao } from './origemWhatsapp';

/** A Examine Agora no RizzoOS. Não é segredo: emitir código não revela nada (§2.3). */
export const CLIENTE_RIZZOOS = '7ed0ba2c-43f8-43a8-97bd-0676acb6da47';
export const URL_CODIGO_CURTO = 'https://dpxcrdzgouqusvyqjivl.supabase.co/functions/v1/crm-click-ref';
/** Passou disso, a mensagem sai sem `(ref: …)`: o código não pode atrasar a saída pro WhatsApp. */
export const TEMPO_MAXIMO_CODIGO_MS = 1500;

/** O formato que a edge aceita: clique fora disso nem é pedido (ela devolveria 400). */
const CLIQUE_ACEITO_RE = /^[A-Za-z0-9_-]{20,512}$/;

/**
 * Pede o código do clique à edge. Devolve o código, ou `null` em qualquer falha
 * (fora do ar, 4xx/5xx, resposta estranha, mais de 1,5 s) — nunca lança.
 * `text/plain` de propósito: pedido "simples" pro navegador, sem preflight de CORS.
 */
export async function pedirCodigo(
  clique: string,
  clickedAt: number,
  opcoes: { fetch?: typeof fetch; tempoMaximoMs?: number } = {},
): Promise<string | null> {
  if (!CLIQUE_ACEITO_RE.test(clique)) return null;
  const buscar = opcoes.fetch ?? (typeof fetch === 'function' ? fetch : null);
  if (!buscar) return null;

  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), opcoes.tempoMaximoMs ?? TEMPO_MAXIMO_CODIGO_MS);
  try {
    const resposta = await buscar(URL_CODIGO_CURTO, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ client: CLIENTE_RIZZOOS, gclid: clique, clicked_at: clickedAt }),
      signal: controle.signal,
    });
    if (!resposta.ok) return null;
    const { code } = await resposta.json();
    return typeof code === 'string' && CODIGO_RE.test(code) ? code : null;
  } catch {
    return null;
  } finally {
    clearTimeout(prazo);
  }
}

/**
 * A atribuição que vale para esta mensagem, com o código do clique do Google
 * (se já veio, não chama a edge; senão pede e guarda AO LADO do clique). Sem
 * clique do Google não chama nada. Quem recusou a medição não tem atribuição
 * nem chamada à edge: devolve `null`.
 */
export async function atribuicaoDaMensagem(pedir: typeof pedirCodigo = pedirCodigo): Promise<Atribuicao | null> {
  if (leEscolha() === 'recusado') return null;
  const entrada = leOrigem();
  const clique = cliqueDoGoogle(entrada?.params);
  if (!entrada || !clique || entrada.codigo) return entrada;
  const codigo = await pedir(clique, entrada.capturedAt);
  if (!codigo) return entrada;
  const comCodigo: Atribuicao = { ...entrada, codigo };
  salvaOrigemComCodigo(comCodigo, clique);
  return comCodigo;
}
