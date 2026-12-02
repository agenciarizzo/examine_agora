'use client';

import { useEffect, useRef } from 'react';
import { atribuicaoDaMensagem } from '@/lib/codigoCurto';
import { leEscolha, origemDaUrl, salvaOrigem } from '@/lib/medicao';
import { leMensagemPrivada } from '@/lib/mensagemPrivada';
import { comMarca, MARCA_SITE, marcaDeOrigem } from '@/lib/origemWhatsapp';
import { numeroWhatsApp } from '@/lib/whatsapp';

/**
 * O link do WhatsApp, já com a mensagem — a ÚNICA montagem do site.
 *
 * Mora aqui, e não em `lib/whatsapp.ts`, de propósito: aquele módulo é
 * importado pelo layout (pela constante da rota), e com a montagem lá dentro a
 * string `wa.me` acabava no pacote que as 32 páginas baixam. Aqui ela fica no
 * pedaço de JavaScript do degrau, que é onde ela pode estar.
 */
function linkWhatsApp(mensagem: string): string {
  return `https://wa.me/${numeroWhatsApp()}?text=${encodeURIComponent(mensagem)}`;
}

/**
 * O destino, lido na hora: a mensagem vem da URL do degrau e termina numa marca
 * de origem na última linha (`lib/origemWhatsapp.ts`, contrato do rizzo-os em
 * `docs/CRM_CODIGO_CURTO_MAPA.md` §5.8.2). Quem recusou a medição não é medido
 * nem atribuído — nem aqui: zero captura, zero chamada, e sai `(via site)`. O
 * código curto do clique do Google vem da edge (até 1,5 s); sem ele, sem marca.
 */
async function destino(padrao: string): Promise<string> {
  // 1º o storage (mensagem com dado pessoal, que nunca vai na URL), depois o `?m=`, depois a padrão.
  const mensagem =
    leMensagemPrivada()?.slice(0, 600) ||
    new URLSearchParams(window.location.search).get('m')?.slice(0, 600) ||
    padrao;
  if (leEscolha() === 'recusado') return linkWhatsApp(comMarca(mensagem, MARCA_SITE));
  // Chegada direta no degrau (link com gclid colado, por exemplo): o efeito do layout (`Medicao`) pode rodar
  // depois deste, então o degrau guarda a chegada da própria URL antes de ler (idempotente).
  salvaOrigem(origemDaUrl(window.location.search));
  const atribuicao = await atribuicaoDaMensagem();
  return linkWhatsApp(comMarca(mensagem, marcaDeOrigem(atribuicao, atribuicao?.codigo)));
}

/**
 * O degrau: monta o link do WhatsApp e abre a conversa sozinho. NÃO conta nada.
 *
 * O lead (`generate_lead`) conta no CLIQUE do botão de WhatsApp do site, que é
 * quem traz a pessoa até aqui (`components/Medicao.tsx` → `lib/lead.ts`).
 * Chegar ao degrau sem clicar (aba restaurada, pré-carregamento, link colado,
 * robô que roda JavaScript) não vira lead. Histórico da régua e porquê: o
 * cabeçalho de `lib/lead.ts`; rizzo-os → `docs/ADS_CONVERSAO_HONESTA_MAPA.md` §3.
 *
 * É o ÚNICO lugar do site onde `wa.me` existe — todo CTA aponta para a rota
 * `/whatsapp`, e o link de verdade nasce aqui, no navegador, a partir das
 * partes de `lib/whatsapp.ts`. O HTML servido sai sem `href`: quem não roda
 * JavaScript não chega ao WhatsApp, e o render do servidor é o mesmo do
 * navegador.
 */
export function DegrauWhatsApp({ padrao }: { padrao: string }) {
  const botao = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    let vivo = true;
    destino(padrao).then((url) => {
      if (!vivo) return;
      // O botão fica como reserva, se o navegador não abrir sozinho.
      botao.current?.setAttribute('href', url);
      // `replace` tira o degrau do histórico: quem voltar do WhatsApp cai no
      // site, e não neste degrau de novo — que reabriria o WhatsApp num
      // pingue-pongue.
      window.location.replace(url);
    });
    return () => {
      vivo = false;
    };
  }, [padrao]);

  return (
    <a
      ref={botao}
      rel="noopener"
      style={{
        display: 'inline-block',
        marginTop: 26,
        padding: '15px 30px',
        borderRadius: 999,
        background: '#A9D6F5',
        color: '#0A2A52',
        fontWeight: 700,
        fontSize: 15,
        textDecoration: 'none',
        cursor: 'pointer',
      }}
    >
      Abrir o WhatsApp agora
    </a>
  );
}
