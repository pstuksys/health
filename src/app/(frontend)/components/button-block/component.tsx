import React from 'react'
import { CMSLink, cmsLinkClassName } from '../ui/cms-link'
import { QuestionnaireButton } from '../questionnaire-block/component'
import type { Questionnaire } from '@/payload-types'
import { resolveLinkHref } from '@/lib/navigation'

const DOWNLOAD_LINKS = {
  'ipd-referral-form': '/api/downloads/ipd-referral-form',
} as const

type LinkType = 'internal' | 'external' | 'questionnaire' | keyof typeof DOWNLOAD_LINKS

type ButtonBlockProps = {
  label: string
  variant: 'primary' | 'secondary' | 'outline' | 'ghost' | 'default'
  size: 'sm' | 'md' | 'lg'
  linkType: LinkType
  internal?: {
    relationTo: 'pages' | 'blogs'
    value: string
  }
  external?: {
    href: string
  }
  questionnaire?: number | Questionnaire | null
}

export function ButtonBlock({
  label,
  variant,
  size,
  linkType,
  internal,
  external,
  questionnaire,
}: ButtonBlockProps) {
  if (linkType === 'questionnaire') {
    return (
      <div className="my-4">
        <QuestionnaireButton
          questionnaire={questionnaire}
          label={label}
          className={cmsLinkClassName({ variant, size })}
        />
      </div>
    )
  }

  const resolvedHref =
    linkType === 'ipd-referral-form'
      ? DOWNLOAD_LINKS[linkType]
      : resolveLinkHref({
          linkType,
          internal: internal
            ? {
                relation: {
                  relationTo: internal.relationTo,
                  value: { slug: internal.value },
                },
              }
            : undefined,
          external,
        })

  return (
    <div className="my-4">
      <CMSLink href={resolvedHref} variant={variant} size={size} external={linkType === 'external'}>
        {label}
      </CMSLink>
    </div>
  )
}
