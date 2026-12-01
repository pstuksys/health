'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ArrowLeft, ArrowRight, ChevronRight, RotateCcw, X } from 'lucide-react'
import type { Page, Questionnaire } from '@/payload-types'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/app/(frontend)/components/ui/dialog'
import { iconMap } from '@/lib/icons/icon-map'
import { cn } from '@/lib/utils'
import { resolveLinkHref } from '@/lib/navigation'
import { findResult, maxScore, scoreAnswers } from '@/lib/questionnaires/scoring'
import { isLexicalEditorState, RichText } from '@/app/(frontend)/components/ui/rich-text'
import { QUESTIONNAIRE_DEFAULTS } from './defaults'

type QuestionnaireBlockProps = Extract<
  NonNullable<Page['blocks']>[number],
  { blockType: 'questionnaireBlock' }
>
type Section = Questionnaire['sections'][number]
type Level = Section['results'][number]['level']

// The wording around the questions: heading, intro, result button and small print
type ScreenerContent = Pick<Questionnaire, 'title' | 'description' | 'cta' | 'disclaimer'>

const levelOrder: Level[] = ['low', 'medium', 'high']

// Same icon circle as the booking pop-up
const iconCircle =
  'flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-ds-pastille-green/10 sm:h-20 sm:w-20'

const levelStyles: Record<Level, { segment: string; badge: string }> = {
  low: { segment: 'bg-ds-pastille-green', badge: 'bg-ds-pastille-green/10 text-ds-pastille-green' },
  medium: { segment: 'bg-ds-accent-yellow', badge: 'bg-ds-accent-yellow/15 text-[#b8700f]' },
  high: { segment: 'bg-ds-dark-blue', badge: 'bg-red-600/10 text-red-700' },
}

const HeaderIcon = iconMap.ClipboardList
const FooterIcon = iconMap.ShieldCheck

type QuestionnaireRef = number | Questionnaire | null | undefined

// Sections with at least one question; empty when the questionnaire isn't populated
function usableSections(questionnaire: QuestionnaireRef): Section[] {
  if (!questionnaire || typeof questionnaire !== 'object') return []
  return (questionnaire.sections ?? []).filter((s) => s.questions?.length)
}

function contentOf(questionnaire: QuestionnaireRef): ScreenerContent {
  if (!questionnaire || typeof questionnaire !== 'object') return {}
  const { title, description, cta, disclaimer } = questionnaire
  return { title, description, cta, disclaimer }
}

function useScreener(sections: Section[]) {
  const [answers, setAnswers] = useState<number[]>([])
  const [step, setStep] = useState(0)
  const total = sections.reduce((n, s) => n + s.questions.length, 0)

  return {
    answers,
    step,
    status: step >= total ? 'done' : step > 0 ? 'inProgress' : 'new',
    onAnswer: (answerIndex: number) => {
      setAnswers((prev) => {
        const next = prev.slice(0, step)
        next[step] = answerIndex
        return next
      })
      setStep((s) => s + 1)
    },
    onBack: () => setStep((s) => Math.max(0, s - 1)),
    onRestart: () => {
      setAnswers([])
      setStep(0)
    },
  } as const
}

type ScreenerStatus = ReturnType<typeof useScreener>['status']

export function QuestionnaireBlock({
  questionnaire,
  display,
  buttonLabel,
}: QuestionnaireBlockProps) {
  if (display === 'modal') {
    const content = contentOf(questionnaire)
    return (
      <QuestionnairePopup
        questionnaire={questionnaire}
        renderTrigger={({ open, status }) => (
          <section className="w-full px-4 py-12 sm:py-16">
            <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-6 rounded-2xl border border-ds-light-neutral bg-white p-6 shadow-md sm:flex-row sm:items-center sm:p-8">
              <div className={iconCircle}>
                <HeaderIcon className="h-7 w-7 text-ds-pastille-green sm:h-9 sm:w-9" aria-hidden />
              </div>
              <div className="flex-1">
                {content.title && (
                  <h2 className="text-2xl font-light text-ds-dark-blue sm:text-3xl">
                    {content.title}
                  </h2>
                )}
                {content.description && (
                  <p className="mt-1 font-light text-ds-pastille-green">{content.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={open}
                className="inline-flex flex-shrink-0 items-center gap-2 rounded-[14px] bg-ds-accent-yellow px-6 py-3 text-white transition-all duration-200 hover:scale-[1.03] hover:brightness-110 active:brightness-95"
              >
                {status === 'done'
                  ? 'See your result'
                  : status === 'inProgress'
                    ? 'Continue the screener'
                    : buttonLabel || QUESTIONNAIRE_DEFAULTS.buttonLabel}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </section>
        )}
      />
    )
  }

  return <InlineScreener questionnaire={questionnaire} />
}

function InlineScreener({ questionnaire }: { questionnaire: QuestionnaireRef }) {
  const sections = usableSections(questionnaire)
  const screener = useScreener(sections)
  if (!sections.length) return null

  return (
    // Styled like the booking pop-up: one centred card on a soft backdrop. As the only
    // block on the page it fills the screen below the header instead of leaving white
    // space above the footer.
    <section className="w-full bg-ds-light-neutral px-4 py-12 sm:py-20 first:last:flex first:last:min-h-[calc(100vh-4rem)] first:last:items-center">
      <div className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-lg sm:p-10">
        <ScreenerCard
          sections={sections}
          {...screener}
          {...contentOf(questionnaire)}
          inDialog={false}
        />
      </div>
    </section>
  )
}

/**
 * A questionnaire in a pop-up window styled like the booking pop-up. `renderTrigger` draws
 * whatever opens it (the block's box, the hero button, ...). Answers are kept when the
 * window is closed, so reopening continues where the visitor left off.
 */
export function QuestionnairePopup({
  questionnaire,
  renderTrigger,
}: {
  questionnaire: QuestionnaireRef
  renderTrigger: (props: { open: () => void; status: ScreenerStatus }) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const sections = usableSections(questionnaire)
  const screener = useScreener(sections)
  if (!sections.length) return null

  return (
    <>
      {renderTrigger({ open: () => setOpen(true), status: screener.status })}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPortal>
          <DialogOverlay className="bg-ds-dark-blue/60 backdrop-blur-sm" />
          <DialogPrimitive.Content
            // A stray click outside shouldn't close a half-answered screener
            onPointerDownOutside={(event) =>
              screener.status === 'inProgress' && event.preventDefault()
            }
            className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:p-10"
          >
            <DialogClose className="absolute right-4 top-4 rounded-full p-2 text-ds-dark-blue transition-colors hover:bg-ds-light-neutral focus:outline-none focus-visible:ring-2 focus-visible:ring-ds-dark-blue sm:right-6 sm:top-6">
              <X className="h-6 w-6" aria-hidden />
              <span className="sr-only">Close</span>
            </DialogClose>
            <ScreenerCard
              sections={sections}
              {...screener}
              {...contentOf(questionnaire)}
              inDialog
            />
          </DialogPrimitive.Content>
        </DialogPortal>
      </Dialog>
    </>
  )
}

function ScreenerCard({
  sections,
  answers,
  step,
  onAnswer,
  onBack,
  onRestart,
  title,
  description,
  cta,
  disclaimer,
  inDialog,
}: {
  sections: Section[]
  answers: number[]
  step: number
  onAnswer: (answerIndex: number) => void
  onBack: () => void
  onRestart: () => void
  inDialog: boolean
} & ScreenerContent) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasInteracted = useRef(false)

  // Move focus to the new question/result for keyboard and screen-reader
  // users, but not on first render (that would scroll the page to the block).
  useEffect(() => {
    if (hasInteracted.current) headingRef.current?.focus()
  }, [step])

  // All sections' questions in one flow
  const steps = sections.flatMap((section) =>
    section.questions.map((question) => ({ section, question })),
  )
  const total = steps.length
  const isComplete = step >= total
  const current = steps[step]

  // In the pop-up the heading doubles as the dialog's accessible name
  const Title = inDialog ? DialogTitle : 'h2'
  const Description = inDialog ? DialogDescription : 'p'

  function interacted<T extends unknown[]>(fn: (...args: T) => void) {
    return (...args: T) => {
      hasInteracted.current = true
      fn(...args)
    }
  }

  return (
    <>
      <div className={cn('flex items-center gap-4 sm:gap-6', inDialog && 'pr-10')}>
        <div className={iconCircle}>
          <HeaderIcon className="h-7 w-7 text-ds-pastille-green sm:h-9 sm:w-9" aria-hidden />
        </div>
        <div>
          {title && (
            <Title className="text-2xl font-light text-ds-dark-blue sm:text-3xl">{title}</Title>
          )}
          {description && (
            <Description className="mt-1 font-light text-ds-pastille-green">
              {description}
            </Description>
          )}
        </div>
      </div>

      <div className="mt-8">
        {isComplete ? (
          <Results
            sections={sections}
            answers={answers}
            headingRef={headingRef}
            cta={cta}
            onRestart={interacted(onRestart)}
          />
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between gap-4 text-sm text-ds-pastille-green">
              <span>
                {sections.length > 1 && (
                  <span className="font-medium text-ds-dark-blue">{current.section.title} · </span>
                )}
                Question {step + 1} of {total}
              </span>
              {step > 0 && (
                <button
                  type="button"
                  onClick={interacted(onBack)}
                  className="inline-flex items-center gap-1 rounded px-1 font-light hover:text-ds-dark-blue"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  Back
                </button>
              )}
            </div>

            <div
              className="mb-8 h-1.5 w-full overflow-hidden rounded-full bg-ds-light-neutral"
              role="progressbar"
              aria-label="Questionnaire progress"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={step}
            >
              <div
                className="h-full rounded-full bg-ds-accent-yellow transition-[width] duration-300"
                style={{ width: `${(step / total) * 100}%` }}
              />
            </div>

            <h3
              ref={headingRef}
              tabIndex={-1}
              className="mb-8 text-xl font-light leading-snug text-ds-dark-blue outline-none sm:text-2xl"
            >
              {current.question.text}
            </h3>

            <div className="grid gap-3">
              {(current.question.answers ?? []).map((option, index) => {
                const selected = answers[step] === index
                return (
                  <button
                    key={option.id ?? index}
                    type="button"
                    onClick={interacted(() => onAnswer(index))}
                    aria-pressed={selected}
                    className={cn(
                      'group flex w-full items-center gap-4 rounded-xl border bg-white px-5 py-4 text-left text-lg text-ds-dark-blue shadow-md transition-shadow hover:shadow-lg sm:px-6 sm:py-5',
                      selected
                        ? 'border-ds-pastille-green bg-ds-pastille-green/10'
                        : 'border-ds-light-neutral',
                    )}
                  >
                    <span className="flex-1">{option.label}</span>
                    <ChevronRight
                      className="h-6 w-6 flex-shrink-0 text-ds-dark-blue transition-transform group-hover:translate-x-1"
                      aria-hidden
                    />
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {disclaimer && (
        <div className="mt-8 flex items-center justify-center gap-3 border-t border-ds-light-neutral pt-6">
          <FooterIcon className="h-7 w-7 flex-shrink-0 text-ds-pastille-green" aria-hidden />
          <p className="text-sm font-light leading-relaxed text-ds-pastille-green">{disclaimer}</p>
        </div>
      )}
    </>
  )
}

function Results({
  sections,
  answers,
  headingRef,
  cta,
  onRestart,
}: {
  sections: Section[]
  answers: number[]
  headingRef: React.RefObject<HTMLHeadingElement | null>
  cta: ScreenerContent['cta']
  onRestart: () => void
}) {
  const ctaHref = cta ? resolveLinkHref(cta) : '#'

  // Answers are in flow order; give each section its own slice
  const sectionAnswers = sections.map((section, index) => {
    const start = sections.slice(0, index).reduce((n, s) => n + s.questions.length, 0)
    return answers.slice(start, start + section.questions.length)
  })

  return (
    <div>
      <h3
        ref={headingRef}
        tabIndex={-1}
        className="mb-2 text-sm uppercase tracking-wide text-ds-pastille-green outline-none"
      >
        {sections.length > 1 ? 'Your results' : 'Your result'}
      </h3>

      <div className="divide-y divide-ds-light-neutral">
        {sections.map((section, index) => (
          <SectionResult
            key={section.id ?? index}
            section={section}
            answers={sectionAnswers[index]}
            showTitle={sections.length > 1}
          />
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4">
        {cta?.label && ctaHref !== '#' && (
          <a
            href={ctaHref}
            className="inline-flex items-center gap-2 rounded-[14px] bg-ds-accent-yellow px-6 py-3 text-white transition-all duration-200 hover:scale-[1.03] hover:brightness-110 active:brightness-95"
          >
            {cta.label}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        )}
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 rounded px-2 py-3 text-ds-pastille-green hover:text-ds-dark-blue"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          Start again
        </button>
      </div>
    </div>
  )
}

function SectionResult({
  section,
  answers,
  showTitle,
}: {
  section: Section
  answers: number[]
  showTitle: boolean
}) {
  const score = scoreAnswers(section.questions, answers)
  const result = findResult(section.results ?? [], score)
  const styles = result ? levelStyles[result.level] : null
  const activeIndex = result ? levelOrder.indexOf(result.level) : -1

  return (
    <div className="py-8 first:pt-4 last:pb-0">
      {showTitle && <h4 className="mb-3 text-lg font-normal text-ds-dark-blue">{section.title}</h4>}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {result && styles && (
          <span className={cn('rounded-full px-3 py-1 text-sm font-medium', styles.badge)}>
            {result.label}
          </span>
        )}
        <span className="text-sm text-ds-dark-blue/70">
          Score {score} of {maxScore(section.questions)}
        </span>
      </div>

      {styles && (
        <div className="mb-6 grid grid-cols-3 gap-1.5" aria-hidden>
          {levelOrder.map((level, index) => (
            <div
              key={level}
              className={cn(
                'h-2 rounded-full',
                index <= activeIndex ? styles.segment : 'bg-ds-light-neutral',
              )}
            />
          ))}
        </div>
      )}

      {result && (
        <p className="mb-4 text-xl font-light leading-snug text-ds-dark-blue">{result.headline}</p>
      )}

      {result?.content && isLexicalEditorState(result.content) && (
        <RichText
          data={result.content}
          className="rich-text-headings-blue font-light text-ds-dark-blue/80 [&_h6]:mb-3 [&_h6]:mt-6 [&_h6]:text-base [&_h6]:font-normal sm:[&_h6]:text-lg"
        />
      )}
    </div>
  )
}

/**
 * A plain button that opens a questionnaire pop-up, for places that only need a styled button
 * (hero buttons, the Button block). Server components can render it, unlike QuestionnairePopup.
 */
export function QuestionnaireButton({
  questionnaire,
  label,
  className,
}: {
  questionnaire: QuestionnaireRef
  label: string
  className?: string
}) {
  return (
    <QuestionnairePopup
      questionnaire={questionnaire}
      renderTrigger={({ open }) => (
        <button type="button" onClick={open} className={className}>
          {label}
        </button>
      )}
    />
  )
}
