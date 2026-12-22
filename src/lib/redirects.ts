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

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * "//site.com" and "/\site.com" look like paths but browsers open them as
 * another website, so they are never accepted as a page on this site.
 */
export function isProtocolRelative(url: string): boolean {
  return /^\/[/\\]/.test(url.trim())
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

/**
 * Where a redirect sends visitors, or null if its target is missing
 * (e.g. the page it pointed to was deleted).
 */
export function resolveRedirectDestination(doc: RedirectDoc): string | null {
  const to = doc.to
  if (!to) return null

  if (to.type === 'custom') {
    const url = to.url?.trim()
    if (!url || isProtocolRelative(url)) return null
    if (ABSOLUTE_URL.test(url) || url.startsWith('/')) return url
    return `/${url}`
  }

  const reference = to.reference
  if (!reference || typeof reference.value !== 'object') return null
  const slug = reference.value.slug?.trim() ?? ''

  if (reference.relationTo === 'blogs') {
    return slug ? `/education-hub/${slug}` : null
  }

  return slug ? `/${slug}` : '/'
}

export function redirectKind(type?: string | null): RedirectKind {
  return type === '302' ? 'temporary' : 'permanent'
}
