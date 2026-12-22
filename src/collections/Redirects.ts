import type { Field, FieldHook, TextFieldSingleValidation } from 'payload'
import type { RedirectsPluginConfig } from '@payloadcms/plugin-redirects/types'
import { cacheTags, revalidateCacheTags } from '@/lib/cache-tags'
import {
  canonicalRedirectPath,
  encodeRedirectDestination,
  isAbsoluteUrl,
  isProtocolRelative,
  normalizeRedirectPath,
  redirectPathAliases,
  toSitePath,
} from '@/lib/redirects'

const isEditor = (role?: string) => role === 'editor' || role === 'admin'
const roleOf = (user: unknown) => (user as { role?: string } | null | undefined)?.role

const RESERVED_PREFIXES = ['/admin', '/api', '/_next']

const normalizeFrom: FieldHook = ({ value }) =>
  typeof value === 'string' && value.trim() ? normalizeRedirectPath(value) : value

const validateFrom: TextFieldSingleValidation = async (value, { id, req }) => {
  if (!value || !value.trim()) return 'Enter the old address.'
  const path = normalizeRedirectPath(value)
  if (path === '/') return 'The home page cannot be redirected.'
  if (RESERVED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return 'This address is used by the site itself and cannot be redirected.'
  }

  // /blog itself is sent to the Education Hub by the site, so a redirect would never run
  if (path === '/blog') return '/blog already goes to the Education Hub and cannot be redirected.'

  if (req?.payload) {
    const notThis = id ? [{ id: { not_equals: id } }] : []

    // /blog/x and /education-hub/x are the same address on this site
    const twins = redirectPathAliases(path).filter((alias) => alias !== path)
    if (twins.length) {
      const { docs: twinDocs } = await req.payload.find({
        collection: 'redirects',
        where: { and: [{ from: { in: twins } }, ...notThis] },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      if (twinDocs.length) {
        return `There is already a redirect for this address (${twinDocs[0].from}): old /blog/ addresses open the Education Hub.`
      }
    }

    // If another redirect already sends visitors here, this one would chain onto it.
    // Older saved addresses may be full links, so compare them here (the list is small).
    const { docs } = await req.payload.find({
      collection: 'redirects',
      where: { and: [{ 'to.type': { equals: 'custom' } }, ...notThis] },
      limit: 0,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const target = canonicalRedirectPath(path)
    const pointingHere = docs.find((doc) => {
      const url = doc.to?.url ? toSitePath(doc.to.url) : ''
      return (
        url.startsWith('/') && !isProtocolRelative(url) && canonicalRedirectPath(url) === target
      )
    })
    if (pointingHere) {
      return `${path} is where another redirect (${pointingHere.from}) sends visitors. Change that redirect instead.`
    }
  }

  return true
}

// Full links to this site are saved as paths, so the loop checks below see them
const sameSiteUrlToPath: FieldHook = ({ value }) =>
  typeof value === 'string' && value.trim() ? toSitePath(value) : value

const validateUrl: TextFieldSingleValidation = async (value, { siblingData, data, id, req }) => {
  if ((siblingData as { type?: string } | undefined)?.type !== 'custom') return true
  const url = value ? toSitePath(value) : ''
  if (!url) return 'Enter the new address.'
  // "//site.com" and "/\site.com" are treated by browsers as links to another website
  if (isProtocolRelative(url)) {
    return 'Use a single "/" for a page on this site, or "https://" for another website.'
  }
  if (!url.startsWith('/') && !isAbsoluteUrl(url)) {
    return 'Start with "/" for a page on this site (e.g. /sleep-assessment) or "https://" for another website.'
  }
  if (!encodeRedirectDestination(url)) return 'This address is not a valid link.'
  // Links to other websites can't loop back into our redirects
  if (!url.startsWith('/')) return true

  const target = canonicalRedirectPath(url)
  const from = (data as { from?: string } | undefined)?.from
  if (from && target === canonicalRedirectPath(from)) {
    return 'The new address is the same as the old one, which would loop forever.'
  }

  // Pointing at another redirect's old address would chain (A→B→C) or loop (A→B→A)
  if (req?.payload) {
    const { docs } = await req.payload.find({
      collection: 'redirects',
      where: {
        and: [
          { from: { in: redirectPathAliases(target) } },
          ...(id ? [{ id: { not_equals: id } }] : []),
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (docs.length) {
      return `${docs[0].from} already redirects somewhere else. Point this redirect straight to the final page instead.`
    }
  }

  return true
}

const revalidateRedirects = async () => {
  await revalidateCacheTags(cacheTags.redirects)
}

function customizeToField(field: Field): Field {
  if (field.type !== 'group' || !('name' in field) || field.name !== 'to') return field

  return {
    ...field,
    fields: field.fields.map((subField): Field => {
      if (!('name' in subField)) return subField

      if (subField.name === 'type' && subField.type === 'radio') {
        return {
          ...subField,
          label: 'Send visitors to',
          options: [
            { label: 'A page or article on this site', value: 'reference' },
            { label: 'A web address', value: 'custom' },
          ],
        }
      }

      if (subField.name === 'reference' && subField.type === 'relationship') {
        return {
          ...subField,
          label: 'Page or article',
          admin: {
            ...subField.admin,
            description:
              'Pick the page or Education Hub article that replaces the old address. If its address changes later, the redirect follows it.',
          },
        } as Field
      }

      if (subField.name === 'url' && subField.type === 'text') {
        return {
          ...subField,
          label: 'New address',
          validate: validateUrl,
          hooks: { ...subField.hooks, beforeValidate: [sameSiteUrlToPath] },
          admin: {
            ...subField.admin,
            description:
              'Either a path on this site starting with "/" (e.g. /sleep-assessment) or a full link starting with "https://". Full links to this website are saved as paths. Capital letters matter (/Feedback is not /feedback), so for a page or article on this site it is safer to choose "A page or article on this site" above.',
          },
        } as Field
      }

      return subField
    }),
  }
}

export const redirectsPluginConfig: RedirectsPluginConfig = {
  collections: ['pages', 'blogs'],
  redirectTypes: ['301', '302'],
  redirectTypeFieldOverride: {
    label: 'How long is this move?',
    defaultValue: '301',
    options: [
      { label: 'Permanent – the old address is gone for good (recommended)', value: '301' },
      { label: 'Temporary – the old address will come back', value: '302' },
    ],
    admin: {
      description:
        'Choose Permanent for old or removed pages, so search engines move their ranking to the new address.',
    },
  },
  overrides: {
    labels: { singular: 'Redirect', plural: 'Redirects' },
    admin: {
      useAsTitle: 'from',
      defaultColumns: ['from', 'to.type', 'type', 'updatedAt'],
      description:
        'Send visitors and search engines from an old or broken address to a new one. A redirect is only used when no published page exists at the old address.',
    },
    access: {
      read: ({ req }) => Boolean(req.user),
      create: ({ req }) => isEditor(roleOf(req.user)),
      update: ({ req }) => isEditor(roleOf(req.user)),
      delete: ({ req }) => isEditor(roleOf(req.user)),
    },
    hooks: {
      afterChange: [revalidateRedirects],
      afterDelete: [revalidateRedirects],
    },
    fields: ({ defaultFields }) =>
      defaultFields.map((field): Field => {
        if ('name' in field && field.name === 'from' && field.type === 'text') {
          return {
            ...field,
            label: 'Old address',
            validate: validateFrom,
            hooks: { ...field.hooks, beforeValidate: [normalizeFrom] },
            admin: {
              ...field.admin,
              description:
                'The address that no longer works, e.g. /old-page. You can paste the full link; it is saved without the website name, ?query or trailing slash, in lower case.',
            },
          } as Field
        }
        return customizeToField(field)
      }),
  },
}
