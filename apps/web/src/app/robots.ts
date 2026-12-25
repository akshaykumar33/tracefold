import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/analyses', '/api/', '/account', '/workspace', '/invitation', '/reset-password'],
    },
    sitemap: new URL('/sitemap.xml', siteUrl()).href,
  };
}
