// Recesso de fim de ano 2026: aviso temporário pedido pela clínica no chat do RizzoOS (16/12/2026, 17h43):
// "Iremos entrar de recesso do dia 21/12 a 4/01. Gostaria que fosse colocado no site o aviso."
// Doc: rizzo-os docs/EA_SEO_MANUTENCAO_MAPA.md (§ Recesso 2026).
//
// Mesma estratégia segura de Next.js do Novembro Azul (rizzo-os docs/NOVEMBRO_AZUL_2026_MAPA.md §4): a marcação
// fica na árvore do React (components/AvisoRecesso.tsx), escondida por CSS; este script inline no <head> liga
// html[data-rec26] antes do primeiro paint enquanto a janela está aberta. Sem divergência de hidratação e sem CLS.
// A faixa some sozinha em 05/01/2027 às 00h (Brasília), sem deploy no dia. Prévia: ?recesso=1 (força) e ?recesso=0 (esconde).
// Depois de 05/01, apagar este arquivo, components/AvisoRecesso.tsx e as 3 linhas do layout raiz.
export const REC26_FIM_UTC = Date.UTC(2027, 0, 5, 3); // 05/01/2027 00h em Brasília (UTC-3)

export const REC26_HEAD = `(function(){try{var q=location.search;var on=/[?&]recesso=1(&|$)/.test(q)||(!/[?&]recesso=0(&|$)/.test(q)&&Date.now()<${REC26_FIM_UTC});if(on)document.documentElement.setAttribute('data-rec26','')}catch(e){}})();`;
