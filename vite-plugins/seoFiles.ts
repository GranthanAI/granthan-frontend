import type { Plugin } from 'vite'

/** The pages a search engine may list. Everything else needs an account or a private link. */
const PUBLIC_PATHS = ['/', '/pricing', '/terms', '/privacy', '/refund-policy', '/shipping-policy', '/contact', '/about']
const PRIVATE_PREFIXES = ['/c/', '/settings', '/admin', '/checkout', '/join/', '/s/', '/reset-password', '/verify-email']

export function sitemap(origin: string): string {
  const urls = PUBLIC_PATHS.map((p) => `  <url><loc>${origin}${p}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

export function robots(origin: string): string {
  const lines = ['User-agent: *', ...PRIVATE_PREFIXES.map((p) => `Disallow: ${p}`)]
  if (origin) lines.push(`Sitemap: ${origin}/sitemap.xml`)
  return lines.join('\n') + '\n'
}

/**
 * sitemap.xml and robots.txt at build time. A sitemap needs absolute addresses, so the site's own address comes from
 * VITE_SITE_URL; without it no sitemap is written (rather than one that is wrong).
 */
export function seoFiles(siteUrl: string | undefined): Plugin {
  const origin = (siteUrl ?? '').trim().replace(/\/+$/, '')
  return {
    name: 'granthan-seo-files',
    apply: 'build',
    transformIndexHtml: () => {
      if (!origin) return []
      const meta = (attrs: Record<string, string>) => ({ tag: 'meta', attrs, injectTo: 'head' as const })
      return [
        meta({ property: 'og:url', content: `${origin}/` }),
        meta({ property: 'og:image', content: `${origin}/og-image.png` }),
        meta({ property: 'og:image:width', content: '1200' }),
        meta({ property: 'og:image:height', content: '630' }),
        meta({ name: 'twitter:card', content: 'summary_large_image' }),
      ]
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(origin) })
      if (origin) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(origin) })
      else this.warn('VITE_SITE_URL is not set: sitemap.xml is not written. Set it to the public https address for a deployment.')
    },
  }
}
