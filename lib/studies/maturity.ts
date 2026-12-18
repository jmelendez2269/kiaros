import { label, summarize, type Observation, type Study } from './model'

const verbs = new Map(
  Object.entries({
    spend: 'spent',
    eat: 'ate',
    turn: 'turned',
    make: 'made',
    write: 'wrote',
    take: 'took',
    need: 'needed',
    choose: 'chose',
    feel: 'felt',
    sleep: 'slept',
    walk: 'walked',
    rest: 'rested',
    draw: 'drew',
    exercise: 'exercised',
    work: 'worked',
    meditate: 'meditated',
    go: 'went',
  }),
)

// Preserve arbitrary user wording by falling back to the response rather than guessing a paraphrase.
function subject(study: Study) {
  if (study.metric && study.metric !== 'binary') return 'You reached your threshold'
  const parts = /^Did I (\w+)([^?!.]*)\??$/i.exec(study.title.trim())
  const past = parts && verbs.get(parts[1].toLowerCase())
  if (!parts || !past || /\b(i|mine|ours|we|us|our)\b/i.test(parts[2])) return 'You answered “yes”'
  const phrase = parts[2]
    .replace(/\s+today$/i, '')
    .replace(/\bmy\b/gi, 'your')
    .replace(/\bme\b/gi, 'you')
    .replace(/\bmyself\b/gi, 'yourself')
  return 'You ' + past + phrase
}

export function finding(study: Study, observations: Observation[], today: string, dates: string[]) {
  const stats = summarize(study, observations, today, dates)
  const { inside, outside, windows, delta, missing, days } = stats
  const periods = windows.length
  const sparse = days - inside.known - outside.known > days / 3
  const coverage = sparse
    ? ` ${missing} of ${days} days are blank and ${inside.unsure + outside.unsure} unsure. Gaps can change this picture.`
    : ''
  if (delta === null || stats.direction === 'Keep observing') {
    return {
      stage: study.finished ? 'Too few answers' : 'Getting started',
      headline: study.finished
        ? 'There weren’t enough answers to compare.'
        : 'A few more check-ins will help.',
      explanation:
        `Aim for three definite answers in each group, across at least two separate periods of ${label(study)}.` +
        coverage,
    }
  }

  // A five-point band is a display aid only. No claim of statistical significance.
  const similar = Math.abs(delta) < 0.05 - Number.EPSILON
  const unexpected =
    !similar && (study.direction === 'more' ? delta < 0 : study.direction === 'less' && delta > 0)
  const matches = observations.filter((o) => o.matched && o.outcome !== 'unsure')
  const aligned = windows.filter(([a, b]) => {
    const local = matches.filter((o) => a <= o.day && o.day <= b)
    const rate = local.filter((o) => o.outcome === 'yes').length / local.length
    return (rate - outside.rate!) * Math.sign(delta) > 0
  }).length
  const repeated =
    !sparse && periods >= 3 && aligned >= periods * 0.75 && Math.min(inside.known, outside.known) >= 6
  const stage = similar
    ? 'No clear difference'
    : sparse
      ? 'Limited coverage'
      : unexpected
        ? 'Unexpected result'
        : repeated
          ? 'Repeated observation'
          : 'Early observation'
  const when =
    study.condition_type === 'lunar_sign'
      ? 'when the Moon was in ' + study.condition_key
      : study.condition_type === 'lunar_phase'
        ? 'during the ' + label(study)
        : study.condition_type === 'aspect'
          ? 'during this transit'
          : 'during ' + label(study)
  const headline = similar
    ? 'Your recorded rates were close.'
    : subject(study) + (delta > 0 ? ' more often ' : ' less often ') + when + '.'
  const explanation =
    (similar
      ? 'The two rates were less than five percentage points apart.'
      : (unexpected ? 'This went against your expectation. ' : '') +
        (repeated
          ? `The difference went the same way in ${aligned} of ${periods} periods compared with all other days.`
          : `That’s based on ${inside.known} definite answers across ${periods} periods. The difference could be temporary.`)) +
    coverage
  return { stage, headline, explanation }
}
