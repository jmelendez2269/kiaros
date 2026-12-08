/**
 * Client-safe wording for the topics a saved Stelloquy thread was tagged
 * with (see lib/ai/capture-topic-extractor.ts, which writes them).
 */

export type CaptureTopicKind = 'theme' | 'natal_aspect' | 'transit_aspect' | 'hd_element' | 'mood'

/** A topic written for a capture: what the save confirmation shows. */
export type CaptureTopic = { kind: CaptureTopicKind; label: string }

const NAMED_TOPICS_IN_SUMMARY = 3

/** Themes and moods are stored as hyphenated slugs; show them as words. */
export function formatCaptureTopicLabel(topic: CaptureTopic): string {
  return topic.kind === 'theme' || topic.kind === 'mood' ? topic.label.replace(/-/g, ' ') : topic.label
}

/**
 * The line beside "Thread saved". Null topics means tagging had not finished
 * when the save returned; it still lands in the mind map shortly.
 */
export function summarizeCaptureTopics(topics: CaptureTopic[] | null): string {
  if (topics === null) return 'Picking up its topics now. They will show in your mind map shortly.'
  if (topics.length === 0) return 'No clear topics stood out in this one.'

  const named = topics.slice(0, NAMED_TOPICS_IN_SUMMARY).map(formatCaptureTopicLabel)
  const rest = topics.length - named.length
  const noun = topics.length === 1 ? 'topic' : 'topics'
  const list = rest > 0 ? `${named.join(', ')} and ${rest} more` : named.join(', ')
  return `Picked up ${topics.length} ${noun}: ${list}.`
}
