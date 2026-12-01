import { BOOKING_MODAL_HASH } from '@/lib/booking-modal'

// Starting wording for a new questionnaire (editors change it under Questionnaires), and the
// starting text of the Questionnaire block's pop-up button.
export const QUESTIONNAIRE_DEFAULTS = {
  title: 'Free sleep screener',
  description:
    'Answer a few quick questions to find out whether your symptoms may be linked to a sleep disorder. It takes less than a minute.',
  buttonLabel: 'Start the free screener',
  cta: {
    label: 'Book a call with our doctor',
    linkType: 'external' as const,
    external: { href: BOOKING_MODAL_HASH },
  },
  disclaimer:
    'This screener is not a diagnosis. Your answers stay in your browser and are not stored or sent anywhere.',
}
