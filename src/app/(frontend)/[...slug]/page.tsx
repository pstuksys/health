import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { HeroSection } from '@/app/(frontend)/components/hero-section/component'
import {
  RenderBlocks,
  hasHeroBlock,
  deriveGlobalHeroProps,
} from '@/app/(frontend)/components/RenderBlocks'
import { getPage, generateMetadataBySlug } from '@/lib/page-utils'
import { redirectIfConfigured } from '@/lib/cms/redirects'
import type { Page } from '@/payload-types'
import { cn } from '@/lib/utils'

/**
 * First blocks that are already built to sit under the header, like a hero:
 * occupationalHealth opens with a header-coloured gradient section, and the
 * questionnaire pads itself for the header.
 */
const BLOCKS_THAT_CLEAR_HEADER = new Set<string>(['occupationalHealth', 'questionnaireBlock'])

/**
 * Check if a slug should be handled by the dynamic page route
 * Returns true if it's a system/asset request that should be filtered out
 */
function isSystemRequest(slug: string): boolean {
  const systemPatterns = [
    // Browser/DevTools requests
    '.well-known',
    'devtools',
    'chrome-extension',

    // Next.js internal
    '_next/',

    // Static assets
    '.js.map',
    '.css.map',
    '.js',
    '.css',

    // Images
    '.ico',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.svg',

    // Fonts
    '.woff',
    '.woff2',
    '.ttf',
    '.eot',

    // Common files
    'favicon',
    'robots.txt',
    'sitemap.xml',
    'manifest.json',
  ]

  return systemPatterns.some((pattern) =>
    pattern.startsWith('.') && pattern.includes('/')
      ? slug.startsWith(pattern.slice(1)) // Remove dot for startsWith check
      : pattern.startsWith('.')
        ? slug.endsWith(pattern)
        : slug.includes(pattern),
  )
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string[] }>
}): Promise<Metadata> {
  const params = await props.params
  const slug = params?.slug?.join('/') ?? ''

  return generateMetadataBySlug(slug, {
    title: 'Page Not Found',
    description: 'The requested page could not be found.',
  })
}

export default async function DynamicPage(props: { params: Promise<{ slug: string[] }> }) {
  const page = await loadPage(props)
  const renderHeroFromBlocks = hasHeroBlock(page.blocks)
  const heroProps = deriveGlobalHeroProps(page)
  const showGlobalHero = Boolean(page.showHero)

  // The site header (64px, h-16) floats over the top of the page. Without a hero
  // underneath it, push the content down so it doesn't start behind the header.
  const firstBlockType = page.blocks?.[0]?.blockType
  const startsUnderHeader =
    !showGlobalHero &&
    !renderHeroFromBlocks &&
    !(firstBlockType && BLOCKS_THAT_CLEAR_HEADER.has(firstBlockType))

  return (
    <main className={cn('flex flex-col', startsUnderHeader && 'pt-16')}>
      {!renderHeroFromBlocks && showGlobalHero && <HeroSection {...heroProps} />}
      <RenderBlocks blocks={page.blocks ?? null} />
    </main>
  )
}

/**
 * Only a missing page is a 404 (after checking the admin Redirects). CMS/DB
 * errors propagate to error.tsx so a transient failure isn't cached as "not found".
 */
async function loadPage(props: { params: Promise<{ slug: string[] }> }): Promise<Page> {
  const params = await props.params
  const slug = params?.slug?.join('/') ?? ''

  // Filter out system requests that should not be handled by this route
  if (isSystemRequest(slug)) {
    // Old site files (e.g. a PDF) can still be redirected
    await redirectIfConfigured(`/${slug}`)
    notFound()
  }

  const page = await getPage(slug, 2) // depth = 2 for full page data

  if (!page) {
    // Only log warnings for actual page requests, not system files
    if (!slug.includes('.') && !slug.startsWith('_')) {
      console.warn(`Page not found for slug: ${slug}`)
    }
    await redirectIfConfigured(`/${slug}`)
    notFound()
  }

  return page
}
