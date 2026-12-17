export const metrics = {
  binary: ['Yes or no', 1, 1],
  minutes: ['Minutes', 1440, 30],
  count: ['Count', 1000000, 1],
  rating: ['Rating · 1–5', 5, 4],
  mood: ['Mood · 1 low to 5 high', 5, 4],
  energy: ['Planner energy · 1–5', 5, 4],
} as const
export type Metric = keyof typeof metrics
export function measure(
  metric: string,
  threshold: number | null | undefined,
  value: number | null | undefined,
) {
  if (
    metric === 'binary' ||
    !Object.prototype.hasOwnProperty.call(metrics, metric) ||
    value == null ||
    threshold == null
  )
    return null
  const max = metrics[metric as Metric][1]
  if (
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > max ||
    !Number.isInteger(value) ||
    value < (max === 5 ? 1 : 0) ||
    value > max
  )
    return null
  return value >= threshold ? 'yes' : 'no'
}
