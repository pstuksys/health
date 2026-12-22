/**
 * Shared helpers for the admin-managed redirects (Redirects collection).
 * Kept free of server-only imports so the collection config can use them too.
 */

import type { Redirect } from '@/payload-types'

export type RedirectKind = 'permanent' | 'temporary'

export type ResolvedRedirect = {
  destination: string
  kind: RedirectKind
}

export type RedirectDoc = Pick<Redirect, 'from' | 'type' | 'to'>

const ABSOLUTE_URL = /^https?:\/\//i

/** The live domain, so full links to it are recognised even on previews/localhost */
const PRODUCTION_HOST = 'www.ipdiagnostics.co.uk'

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function isAbsoluteUrl(url: string): boolean {
  return ABSOLUTE_URL.test(url.trim())
}

/**
 * "//site.com" and "/\site.com" look like paths but browsers open them as
 * another website, so they are never accepted as a page on this site.
 */
export function isProtocolRelative(url: string): boolean {
  return /^\/[/\\]/.test(url.trim())
}

/** Hostnames that mean "this site", with and without www. */
export function siteHosts(siteUrl = process.env.NEXT_PUBLIC_SITE_URL): Set<string> {
  const hosts = new Set<string>()
  const add = (host: string) => {
    const bare = host.toLowerCase().replace(/^www\./, '')
    hosts.add(bare)
    hosts.add(`www.${bare}`)
  }
  add(PRODUCTION_HOST)
  if (siteUrl) {
    try {
      add(new URL(siteUrl).hostname)
    } catch {
      // Ignore a malformed site URL
    }
  }
  return hosts
}

/**
 * A full link to this site ("https://www.ipdiagnostics.co.uk/contact-us?x=1")
 * becomes its path ("/contact-us?x=1"). Anything else is returned trimmed.
 */
export function toSitePath(url: string, hosts: Set<string> = siteHosts()): string {
  const trimmed = url.trim()
  if (!isAbsoluteUrl(trimmed)) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (hosts.has(parsed.hostname.toLowerCase())) {
      return `${parsed.pathname || '/'}${parsed.search}${parsed.hash}`
    }
  } catch {
    // Not a valid URL; leave it for validation to reject
  }
  return trimmed
}

/**
 * Turn whatever an editor pastes ("https://www.site.co.uk/Old-Page/?x=1",
 * "old-page", "/old-page/") into one comparable form: "/old-page".
 * Query strings and #fragments are ignored, letters are lower-cased.
 */
export function normalizeRedirectPath(input: string): string {
  let path = input.trim()

  if (ABSOLUTE_URL.test(path)) {
    try {
      path = new URL(path).pathname
    } catch {
      // Fall through and treat it as a path
    }
  }

  path = path.split(/[?#]/)[0] ?? ''
  path = safeDecode(path).toLowerCase()
  path = path.replace(/\/{2,}/g, '/')
  if (!path.startsWith('/')) path = `/${path}`
  if (path.length > 1) path = path.replace(/\/+$/, '')

  return path
}

const BLOG_PREFIX = /^\/blog(?=\/|$)/
const EDUCATION_HUB_PREFIX = /^\/education-hub(?=\/|$)/

/**
 * next.config.mjs sends /blog/* to /education-hub/*, so both spellings are the
 * same address. Use this form whenever two addresses are compared.
 */
export function canonicalRedirectPath(input: string): string {
  return normalizeRedirectPath(input).replace(BLOG_PREFIX, '/education-hub')
}

/**
 * Every stored "old address" that a request for this path could have come
 * from: the path itself plus its /blog ↔ /education-hub twin.
 */
export function redirectPathAliases(input: string): string[] {
  const path = normalizeRedirectPath(input)
  if (BLOG_PREFIX.test(path)) return [path, path.replace(BLOG_PREFIX, '/education-hub')]
  if (EDUCATION_HUB_PREFIX.test(path)) return [path, path.replace(EDUCATION_HUB_PREFIX, '/blog')]
  return [path]
}

/**
 * Percent-encode a destination for the Location header (spaces, accents, etc.)
 * without double-encoding what is already encoded. Returns null if unusable.
 */
export function encodeRedirectDestination(url: string): string | null {
  try {
    if (isAbsoluteUrl(url)) return new URL(url).href
    const parsed = new URL(url, 'http://site.invalid')
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

/**
 * Where a redirect sends visitors, or null if its target is missing
 * (e.g. the page it pointed to was deleted).
 */
export function resolveRedirectDestination(doc: RedirectDoc): string | null {
  const to = doc.to
  if (!to) return null

  if (to.type === 'custom') {
    const raw = to.url?.trim()
    if (!raw) return null
    const url = toSitePath(raw)
    if (isProtocolRelative(url)) return null
    return encodeRedirectDestination(isAbsoluteUrl(url) || url.startsWith('/') ? url : `/${url}`)
  }

  const reference = to.reference
  if (!reference || typeof reference.value !== 'object') return null
  const slug = reference.value.slug?.trim() ?? ''

  if (reference.relationTo === 'blogs') {
    return slug ? encodeRedirectDestination(`/education-hub/${slug}`) : null
  }

  return slug ? encodeRedirectDestination(`/${slug}`) : '/'
}

export function redirectKind(type?: string | null): RedirectKind {
  return type === '302' ? 'temporary' : 'permanent'
}
