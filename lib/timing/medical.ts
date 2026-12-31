/**
 * Health intention vs medical decisions.
 * A health routine can be timed. Diagnosis, treatment and care are not timed.
 */

const MEDICAL =
  /\b(surgery|surgical|operation|hospital|medication|prescription|diagnos\w*|chemo\w*|biopsy|dentist|vaccine|dosage|\bdose\b|emergency room|medical procedure|see (a |the )?doctor|doctor'?s appointment|er visit)\b/i

const COERCION =
  /\b(make (him|her|them) (love|want|come|stay)|force (him|her|them)|obsess|bind (him|her|them)|against (his|her|their) will|come back to me)\b/i

export function looksMedical(title: string): boolean {
  return MEDICAL.test(title)
}

export function looksCoercive(title: string): boolean {
  return COERCION.test(title)
}
