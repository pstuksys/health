import { describe, expect, it } from 'vitest'
import {
  isProtocolRelative,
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
