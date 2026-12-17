import { cor } from '@/lib/theme';

/**
 * Faixa do recesso de fim de ano 2026 (temporária, `lib/recesso-2026.ts`).
 * Escondida por padrão; o script do `<head>` liga `html[data-rec26]` até 05/01/2027.
 * Texto: só o que a clínica disse (as datas), sem telefone, plantão nem promessa.
 * Tamanho: o Dr. Flávio achou a 1ª versão (1 linha de 15 px) pequena (17/12, WhatsApp) — título e
 * datas em 2 linhas grandes; cada linha é um bloco inteiro (`nowrap`), sem palavra órfã.
 */
export function AvisoRecesso() {
  return (
    <div id="rec26" className="ea-rec26" role="region" aria-label="Recesso de fim de ano">
      <style>{`.ea-rec26{display:none}html[data-rec26] .ea-rec26{display:block}
.ea-rec26 .t{font-size:26px;font-weight:700;letter-spacing:.01em}
.ea-rec26 .d{font-size:21px;margin-top:2px}
@media (max-width:560px){.ea-rec26 .t{font-size:21px}.ea-rec26 .d{font-size:17px}}`}</style>
      <div
        style={{
          padding: '16px 20px',
          background: cor.eco,
          color: cor.branco,
          textAlign: 'center',
          lineHeight: 1.3,
        }}
      >
        <p className="t" style={{ margin: 0, whiteSpace: 'nowrap' }}>Recesso de fim de ano</p>
        <p className="d" style={{ margin: 0, whiteSpace: 'nowrap' }}>De 21 de dezembro a 4 de janeiro</p>
      </div>
    </div>
  );
}
