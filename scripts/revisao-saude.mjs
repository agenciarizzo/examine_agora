/**
 * Correções de saúde nas matérias que vieram do WordPress (2026-12-28).
 *
 * Moram aqui, e não em `content/posts.json`, porque o json é gerado: o
 * `scripts/migra-wp.mjs` aplica esta lista no fim. Cada frase nova está em uma
 * das fontes citadas no fim da matéria, ou só retira uma afirmação sem apoio.
 * Trecho que não for achado derruba a geração.
 */
const link = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;

export const REVISAO_SAUDE = {
  'ultrassonografia-ajudar-rastreio-pre-eclampsia': {
    data: '2026-12-28',
    trocas: [
      [
        'A pré-eclâmpsia é causada pela hipertensão arterial, geralmente após a 20ª semana de gravidez. Ela atinge',
        'A pré-eclâmpsia é uma condição da gestação em que a pressão arterial sobe, geralmente após a 20ª semana, e aparecem outros sinais, como proteína na urina. A causa ainda não é conhecida. Ela atinge',
      ],
      ['Ultrassonografia no diagnóstico da pré-eclâmpsia', 'O papel da ultrassonografia na pré-eclâmpsia'],
      [
        '<a href="https://www.instagram.com/p/CJ_VklEnzSv/" target="_blank" rel="noopener">Simples, rápida, indolor e praticamente sem contraindicações, a ultrassonografia é o exame mais utilizado no diagnóstico da pré-eclâmpsia.</a>',
        'A suspeita vem da medida da pressão e do exame de urina, no pré-natal. A ultrassonografia não substitui essas medidas: ela acompanha o crescimento do bebê.',
      ],
      [
        'Felizmente, a maioria dos fatores de risco para a pré-eclâmpsia são modificáveis. Por isso, eliminá-los é um grande avanço para evitar o surgimento do quadro. Além disso:',
        'Nem todo fator de risco pode ser mudado: a primeira gestação e o histórico familiar, por exemplo, não dependem da gestante. Por isso o pré-natal em dia é tão importante. O que ajuda:',
      ],
    ],
    antesDe: 'Sobre a Examine Agora',
    blocos: [
      { t: 'h2', html: 'Quando procurar atendimento na hora' },
      { t: 'p', html: 'Na gravidez ou nas semanas depois do parto, procure imediatamente a maternidade, a UBS ou um serviço de urgência se aparecer:' },
      {
        t: 'ul',
        itens: [
          'Dor de cabeça forte ou diferente do habitual;',
          'Visão embaçada, pontos luminosos ou escurecimento da visão;',
          'Inchaço intenso e repentino no rosto, nas mãos ou nas pernas;',
          'Dor forte na parte de cima da barriga, logo abaixo das costelas;',
          'Pressão mais alta que 14 por 9.',
        ],
      },
      { t: 'p', html: 'Se não der para ir, ligue 192 (SAMU).' },
    ],
    fontes: [
      `Ministério da Saúde. ${link('https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/saude-da-mulher/publicacoes/caderneta-brasileira-da-gestante.pdf', 'Caderneta Brasileira da Gestante')}`,
      `NHS. ${link('https://www.nhs.uk/conditions/pre-eclampsia/', 'Pre-eclampsia')} (em inglês)`,
      `NHS. ${link('https://www.nhs.uk/conditions/pre-eclampsia/diagnosis/', 'Pre-eclampsia, diagnosis')} (em inglês)`,
    ],
  },
  'quando-realizar-ultrassonografia-do-aparelho-reprodutor-masculino': {
    data: '2026-12-28',
    trocas: [
      [
        'Esse tipo de ultrassonografia permite também a identificação do câncer em seu estágio inicial.',
        'O exame pode mostrar alterações que pedem investigação, mas não confirma câncer: a confirmação vem da biópsia.',
      ],
    ],
    fontes: [
      `INCA. ${link('https://www.gov.br/inca/pt-br/assuntos/cancer/tipos/prostata/versao-para-profissionais-de-saude', 'Câncer de próstata, versão para profissionais de saúde')}`,
    ],
  },
  'cancer-de-prostata-ultrassom-diagnostico': {
    data: '2026-12-28',
    trocas: [
      [
        'Nesse sentido, o ultrassom é uma ferramenta essencial, capaz de fornecer informações detalhadas e possibilitar a detecção precoce da doença.',
        'Nesse sentido, o ultrassom ajuda a avaliar a próstata, junto com o PSA e o toque retal, e pode mostrar a necessidade de biópsia. Sozinho, ele não confirma o câncer: a confirmação vem da biópsia.',
      ],
      ['tornando a busca proativa por exames preventivos, como o ultrassom, uma medida essencial', 'tornando a conversa com o médico sobre os exames uma medida essencial'],
    ],
    fontes: [
      `INCA. ${link('https://www.gov.br/inca/pt-br/assuntos/cancer/tipos/prostata/versao-para-profissionais-de-saude', 'Câncer de próstata, versão para profissionais de saúde')}`,
      `Ministério da Saúde. ${link('https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/cancer-de-prostata', 'Câncer de próstata')}`,
    ],
  },
  'quando-realizar-ultrassom-transvaginal': {
    data: '2026-12-28',
    trocas: [
      ['determinar uma gravidez ectópica, acompanhar uma gestação e, até mesmo, diagnosticar o câncer.', 'determinar uma gravidez ectópica e acompanhar uma gestação.'],
    ],
  },
};

/** Devolve o post corrigido, com a data da mudança. */
export function revisa(post) {
  const r = REVISAO_SAUDE[post.slug];
  if (!r) return post;
  let cru = JSON.stringify(post.blocos);
  for (const par of r.trocas) {
    const [de, para] = par.map((t) => JSON.stringify(t).slice(1, -1));
    if (cru.split(de).length !== 2) throw new Error(`revisao-saude: trecho não achado uma vez em "${post.slug}": ${par[0]}`);
    cru = cru.replace(de, () => para);
  }
  const blocos = JSON.parse(cru);
  // Os blocos novos e as fontes entram antes de `antesDe`; sem ele, as fontes fecham a matéria.
  const fontes = r.fontes ? [{ t: 'p', html: '<strong>Fontes e referências:</strong>' }, { t: 'ul', itens: r.fontes }] : [];
  const i = r.antesDe ? blocos.findIndex((b) => b.html === r.antesDe) : blocos.length;
  if (i < 0) throw new Error(`revisao-saude: "${r.antesDe}" não achado em "${post.slug}"`);
  blocos.splice(i, 0, ...(r.blocos ?? []), ...fontes);
  return { ...post, atualizado: r.data, blocos };
}
