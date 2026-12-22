import { describe, expect, it } from 'vitest'
import {
  canonicalRedirectPath,
  encodeRedirectDestination,
  isProtocolRelative,
  redirectPathAliases,
  siteHosts,
  toSitePath,
  normalizeRedirectPath,
  redirectKind,
  resolveRedirectDestination,
} from '@/lib/redirects'
import type { Blog, Page } from '@/payload-types'

describe('normalizeRedirectPath', () => {
  it.each([
    ['/old-page', '/old-page'],
    ['old-page', '/old-page'],
    ['/old-page/', '/old-page'],
    ['/Old-Page', '/old-page'],
    ['/old-page?utm_source=x#top', '/old-page'],
    ['https://www.ipdiagnostics.co.uk/services/Sleep/', '/services/sleep'],
    ['  /spaced  ', '/spaced'],
    ['//double//slash', '/double/slash'],
    ['/caf%C3%A9', '/café'],
    ['/bad%E0%A4%A', '/bad%e0%a4%a'],
    ['/', '/'],
    ['https://www.ipdiagnostics.co.uk', '/'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeRedirectPath(input)).toBe(expected)
  })
})

describe('resolveRedirectDestination', () => {
  const page = (slug: string) => ({ slug }) as unknown as Page
  const blog = (slug: string) => ({ slug }) as unknown as Blog

  it('sends a page reference to its address', () => {
    expect(
      resolveRedirectDestination({
        from: '/old',
        type: '301',
        to: { type: 'reference', reference: { relationTo: 'pages', value: page('sleep-assessment') } },
      }),
    ).toBe('/sleep-assessment')
  })

  it('sends the home page to /', () => {
    expect(
      resolveRedirectDestination({
        from: '/old',
        type: '301',
        to: { type: 'reference', reference: { relationTo: 'pages', value: page('') } },
      }),
    ).toBe('/')
  })

  it('sends an article reference to the Education Hub', () => {
    expect(
      resolveRedirectDestination({
        from: '/old',
        type: '301',
        to: { type: 'reference', reference: { relationTo: 'blogs', value: blog('what-is-osa') } },
      }),
    ).toBe('/education-hub/what-is-osa')
  })

  it('returns null when the referenced document is missing', () => {
    expect(
      resolveRedirectDestination({
        from: '/old',
        type: '301',
        to: { type: 'reference', reference: { relationTo: 'pages', value: 12 } },
      }),
    ).toBeNull()
    expect(
      resolveRedirectDestination({ from: '/old', type: '301', to: { type: 'reference', reference: null } }),
    ).toBeNull()
  })

  it('keeps custom paths and full links, adding a missing leading slash', () => {
    const custom = (url: string) =>
      resolveRedirectDestination({ from: '/old', type: '301', to: { type: 'custom', url } })
    expect(custom('/contact-us')).toBe('/contact-us')
    expect(custom('contact-us')).toBe('/contact-us')
    expect(custom('https://example.com/x')).toBe('https://example.com/x')
    expect(custom('  ')).toBeNull()
  })

  it('refuses protocol-relative links that would leave the site', () => {
    const custom = (url: string) =>
      resolveRedirectDestination({ from: '/old', type: '301', to: { type: 'custom', url } })
    expect(custom('//evil.com/x')).toBeNull()
    expect(custom('/\\evil.com')).toBeNull()
  })
})

describe('redirectKind', () => {
  it('treats 302 as temporary and anything else as permanent', () => {
    expect(redirectKind('302')).toBe('temporary')
    expect(redirectKind('301')).toBe('permanent')
    expect(redirectKind(undefined)).toBe('permanent')
  })
})

describe('isProtocolRelative', () => {
  it.each([
    ['//evil.com', true],
    ['/\\evil.com', true],
    [' //evil.com', true],
    ['/contact-us', false],
    ['https://example.com', false],
    ['contact-us', false],
  ])('%s -> %s', (url, expected) => {
    expect(isProtocolRelative(url)).toBe(expected)
  })
})

describe('toSitePath', () => {
  const hosts = siteHosts('http://localhost:3000')

  it.each([
    ['https://www.ipdiagnostics.co.uk/contact-us', '/contact-us'],
    ['https://ipdiagnostics.co.uk/contact-us?x=1#form', '/contact-us?x=1#form'],
    ['HTTPS://WWW.IPDIAGNOSTICS.CO.UK', '/'],
    ['http://localhost:3000/sleep', '/sleep'],
    ['https://example.com/x', 'https://example.com/x'],
    ['https://ipdiagnostics.co.uk.evil.com/x', 'https://ipdiagnostics.co.uk.evil.com/x'],
    ['  /contact-us ', '/contact-us'],
  ])('%s -> %s', (input, expected) => {
    expect(toSitePath(input, hosts)).toBe(expected)
  })
})

describe('/blog and /education-hub are one address', () => {
  it('canonicalises /blog to /education-hub', () => {
    expect(canonicalRedirectPath('/blog/Foo/')).toBe('/education-hub/foo')
    expect(canonicalRedirectPath('/blog')).toBe('/education-hub')
    expect(canonicalRedirectPath('/blogger')).toBe('/blogger')
    expect(canonicalRedirectPath('/education-hub/foo')).toBe('/education-hub/foo')
  })

  it('lists both spellings as aliases, including nested old addresses', () => {
    expect(redirectPathAliases('/education-hub/2019/05/post')).toEqual([
      '/education-hub/2019/05/post',
      '/blog/2019/05/post',
    ])
    expect(redirectPathAliases('/blog/foo')).toEqual(['/blog/foo', '/education-hub/foo'])
    expect(redirectPathAliases('/old-page')).toEqual(['/old-page'])
    expect(redirectPathAliases('/blogger')).toEqual(['/blogger'])
  })
})

describe('encodeRedirectDestination', () => {
  it.each([
    ['/café menu', '/caf%C3%A9%20menu'],
    ['/caf%C3%A9', '/caf%C3%A9'],
    ['/a?q=1 2#top', '/a?q=1%202#top'],
    ['https://example.com/ünï', 'https://example.com/%C3%BCn%C3%AF'],
    ['/中文', '/%E4%B8%AD%E6%96%87'],
  ])('%s -> %s', (input, expected) => {
    expect(encodeRedirectDestination(input)).toBe(expected)
  })

  it('turns a full link to this site into a path when resolving', () => {
    expect(
      resolveRedirectDestination({
        from: '/old',
        type: '301',
        to: { type: 'custom', url: 'https://www.ipdiagnostics.co.uk/Contact Us' },
      }),
    ).toBe('/Contact%20Us')
  })
})
