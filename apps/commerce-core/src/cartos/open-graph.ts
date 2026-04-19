import { publicStoreUrl } from './env'
import type { MarketingContent } from './marketing-types'

export type OpenGraphBundle = {
  'og:title': string
  'og:description': string
  'og:type': string
  'og:url': string
  'og:image'?: string
}

export function buildOpenGraphBundle(params: {
  marketing: MarketingContent
  productId?: string
  imageUrl?: string
}): OpenGraphBundle {
  const base = publicStoreUrl()
  const slug = params.productId ?? 'latest'
  const url = `${base}/products/${encodeURIComponent(slug)}`
  const bundle: OpenGraphBundle = {
    'og:title': params.marketing.headline.slice(0, 90),
    'og:description': params.marketing.body.slice(0, 400),
    'og:type': 'website',
    'og:url': url,
  }
  if (params.imageUrl) bundle['og:image'] = params.imageUrl
  return bundle
}
