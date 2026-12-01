import type { Field } from 'payload'
import { QUESTIONNAIRE_DEFAULTS } from './defaults'

// For buttons whose link type can be "questionnaire": the questionnaire the button opens in a
// pop-up (hero buttons, the Button block)
export const questionnaireLinkField: Field = {
  name: 'questionnaire',
  type: 'relationship',
  relationTo: 'questionnaires',
  label: 'Questionnaire',
  admin: {
    description:
      'The questionnaire the button opens. Its heading, intro, result button and small print are edited on the questionnaire itself, under Questionnaires.',
    condition: (_, siblingData) => siblingData?.linkType === 'questionnaire',
  },
}

export const questionnaireBlockFields: Field[] = [
  {
    name: 'questionnaire',
    type: 'relationship',
    relationTo: 'questionnaires',
    required: true,
    admin: {
      description:
        'The questionnaire to show. Its heading, intro, result button and small print are edited on the questionnaire itself, under Questionnaires.',
    },
  },
  {
    name: 'display',
    label: 'How to show it',
    type: 'radio',
    defaultValue: 'inline',
    options: [
      { label: 'On the page', value: 'inline' },
      { label: 'As a pop-up (visitors click a button to open it)', value: 'modal' },
    ],
    admin: {
      description:
        'On the page: the questions sit right in the page. As a pop-up: the page shows a short box with a button, and the questions open in a window on top, like the booking pop-up.',
    },
  },
  {
    name: 'buttonLabel',
    label: 'Pop-up button text',
    type: 'text',
    defaultValue: QUESTIONNAIRE_DEFAULTS.buttonLabel,
    admin: {
      condition: (_, siblingData) => siblingData?.display === 'modal',
      description: 'Text on the button that opens the pop-up.',
    },
  },
]
