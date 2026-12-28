import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/content';

export default function robots(): MetadataRoute.Robots {
  return {
    /*
     * Sem `Disallow` do `/whatsapp`: ele fica fora do índice pelo `noindex` (no
     * <head> da página e no cabeçalho `X-Robots-Tag`, em `next.config.ts`). Com
     * o rastreio bloqueado, o Google não abre a página, não lê o `noindex` e
     * ainda pode listar o endereço sem descrição (skill `seo-manutencao` §A).
     */
    rules: { userAgent: '*', allow: '/' },
    sitemap: absolute('/sitemap.xml'),
  };
}
