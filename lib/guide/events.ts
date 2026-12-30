export const OPEN_GUIDE_EVENT = 'kairos:open-guide'

/** Opens the welcome guide from anywhere in the app, such as Settings. */
export function openWelcomeGuide() {
  window.dispatchEvent(new Event(OPEN_GUIDE_EVENT))
}

export const OPEN_FEEDBACK_EVENT = 'kairos:open-feedback'
