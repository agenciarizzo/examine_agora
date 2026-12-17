import { cor } from '@/lib/theme';

/**
 * Faixa do recesso de fim de ano 2026 (temporária, `lib/recesso-2026.ts`).
 * Escondida por padrão; o script do `<head>` liga `html[data-rec26]` até 05/01/2027.
 * Texto: só o que a clínica disse (as datas), sem telefone, plantão nem promessa.
 */
export function AvisoRecesso() {
  return (
    <div id="rec26" className="ea-rec26" role="region" aria-label="Recesso de fim de ano">
      <style>{`.ea-rec26{display:none}html[data-rec26] .ea-rec26{display:block}`}</style>
      <p
        style={{
          margin: 0,
          padding: '9px 20px',
          background: cor.eco,
          color: cor.branco,
          textAlign: 'center',
          fontSize: 15,
          lineHeight: 1.4,
        }}
      >
        <strong style={{ whiteSpace: 'nowrap' }}>Recesso de fim de ano:</strong>{' '}
        <span style={{ whiteSpace: 'nowrap' }}>de 21 de dezembro a 4 de janeiro.</span>
      </p>
    </div>
  );
}
