import { permanentRedirect, redirect } from 'next/navigation'
import { redirectPathAliases } from '@/lib/redirects'
import { getRedirects } from './payload-client'

/**
 * Call just before a route would 404. If an admin redirect exists for any of
 * the given paths (or their /blog ↔ /education-hub twin, since next.config
 * forwards /blog/* to /education-hub/*), send the visitor there (308 for
 * permanent, 307 for temporary); otherwise return so the caller can 404.
 */
export async function redirectIfConfigured(...paths: string[]): Promise<void> {
  const redirects = await getRedirects()
  if (!redirects.length) return

  const byPath = new Map(redirects.map((entry) => [entry.from, entry]))

  for (const path of paths) {
    for (const alias of redirectPathAliases(path)) {
      const match = byPath.get(alias)
      if (!match) continue
      if (match.kind === 'temporary') redirect(match.destination)
      permanentRedirect(match.destination)
    }
  }
}
