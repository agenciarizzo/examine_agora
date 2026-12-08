/**
 * O código curto do CRM Plugado (rizzo-os → `docs/CRM_CODIGO_CURTO_MAPA.md` §2.3 e §5.8.2; molde: site da MG),
 * no CONTRATO v2 (`docs/CODIGOS_SEMANA_CLIENTE_MAPA.md` §5.b): o degrau `/whatsapp` pede ao RizzoOS um código de 4
 * letras e números pra TODA origem (o Google manda o clique, as outras o toque) e o põe no `(ref: …)`.
 * A clínica cola esses 4 em CRM · Pacientes. Núcleo puro: `corpoDoPedido` + `resolverMarca` em `origemWhatsapp.ts`.
 *
 * Borda impura (rede + storage); o núcleo puro é `origemWhatsapp.ts`. Nunca lança.
 */
import { leEscolha, leOrigem, salvaOrigemComCodigo } from './medicao';
import { CODIGO_RE, resolverMarca, type Atribuicao, type CorpoPedido } from './origemWhatsapp';

/** A Examine Agora no RizzoOS. Não é segredo: emitir código não revela nada (§2.3). */
export const CLIENTE_RIZZOOS = '7ed0ba2c-43f8-43a8-97bd-0676acb6da47';
export const URL_CODIGO_CURTO = 'https://dpxcrdzgouqusvyqjivl.supabase.co/functions/v1/crm-click-ref';
/** Passou disso, a mensagem sai sem `(ref: …)`: o código não pode atrasar a saída pro WhatsApp. */
export const TEMPO_MAXIMO_CODIGO_MS = 1500;

/**
 * Pede o código à edge com o corpo v2. Devolve o código, ou `null` em qualquer falha
 * (fora do ar, 4xx/5xx, resposta estranha, mais de 1,5 s) — nunca lança.
 * `text/plain` de propósito: pedido "simples" pro navegador, sem preflight de CORS.
 */
export async function pedirCodigo(
  corpo: CorpoPedido,
  opcoes: { fetch?: typeof fetch; tempoMaximoMs?: number } = {},
): Promise<string | null> {
  const buscar = opcoes.fetch ?? (typeof fetch === 'function' ? fetch : null);
  if (!buscar) return null;

  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), opcoes.tempoMaximoMs ?? TEMPO_MAXIMO_CODIGO_MS);
  try {
    const resposta = await buscar(URL_CODIGO_CURTO, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(corpo),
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
 * A atribuição que vale para esta mensagem e a marca dela: se o código já veio, não chama a edge; senão pede
 * (toda origem) e guarda AO LADO do clique/toque. Quem recusou a medição não tem atribuição nem chamada à
 * edge: devolve `atribuicao: null` e a marca fica por conta de quem chama (`(via site)`).
 */
export async function atribuicaoDaMensagem(
  pedir: typeof pedirCodigo = pedirCodigo,
): Promise<{ atribuicao: Atribuicao | null; marca: string | null }> {
  if (leEscolha() === 'recusado') return { atribuicao: null, marca: null };
  const entrada = leOrigem();
  const { marca, codigo } = await resolverMarca(CLIENTE_RIZZOOS, entrada, (corpo) => pedir(corpo));
  if (!entrada || !codigo || entrada.codigo === codigo) return { atribuicao: entrada, marca };
  const comCodigo: Atribuicao = { ...entrada, codigo };
  salvaOrigemComCodigo(comCodigo);
  return { atribuicao: comCodigo, marca };
}
