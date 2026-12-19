/** A quick, editable first week. These are suggestions, never generated forecasts. */
export type FirstFocus = {
  key: "create" | "rest" | "connect" | "change" | "self" | "explore" | "custom";
  detail?: string;
};

export type FirstPlanData = {
  focus: FirstFocus;
  year: string;
  season: string;
  month: string;
  week: string;
  action: string;
  why: string;
  prompt: string;
  variant: number;
};

type Theme = {
  label: string;
  title: string;
  question: string;
  year: string;
  season: string;
  month: string;
  week: string;
  prompt: string;
  ideas: Record<string, [string, string]>;
};

export const firstThemes: Record<FirstFocus["key"], Theme> = {
  create: {
    label: "I want to make things again.", title: "Creativity",
    question: "What would you like to make?",
    year: "Make room for the work you love", season: "Find your creative voice",
    month: "Build a rhythm you can return to.", week: "Keep one small creative appointment.",
    prompt: "What made it easier to begin?",
    ideas: {
      Writing: ["Write freely for ten minutes.", "Write the first sentence of a story."],
      Art: ["Spend 15 minutes on a rough sketch.", "Draw one object without lifting your pen."],
      Building: ["Make a rough model with what you have.", "Draw the simplest version of your idea."],
      Ideas: ["Collect three ideas, however unlikely.", "Record a voice note about one idea."],
    },
  },
  rest: {
    label: "I need more room to rest.", title: "Rest",
    question: "When could you use a pause?",
    year: "Leave space in the schedule", season: "Protect moments of quiet",
    month: "Make a pause part of your routine.", week: "Try one gentler routine twice.",
    prompt: "What did you notice in the quiet?",
    ideas: {
      Morning: ["Have your first drink of the day in silence.", "Take a minute by a window before checking messages."],
      Midday: ["Step away from your screen for five minutes at lunch.", "Leave five minutes free after lunch."],
      Evening: ["Put your phone away for ten minutes after dinner.", "Set aside one evening chore for tomorrow."],
    },
  },
  connect: {
    label: "I want to feel closer to someone.", title: "Connection",
    question: "Who comes to mind?",
    year: "Make time for each other", season: "Reach out with intention",
    month: "Find an easy way to keep in touch.", week: "Reach out without waiting for an occasion.",
    prompt: "How did it feel to reach out?",
    ideas: {
      "A friend": ["Send a friend a memory that makes you smile.", "Invite a friend on a short walk."],
      Family: ["Ask a relative about a family tradition.", "Share an old photo with someone in your family."],
      "My partner": ["Tell your partner one thing you appreciated today.", "Invite your partner to a phone-free meal."],
    },
  },
  change: {
    label: "I’m ready for a change.", title: "Change",
    question: "Where would you like to start?",
    year: "Open a new chapter", season: "Experiment with small changes",
    month: "Choose one thing to do differently.", week: "Try a change you can easily undo.",
    prompt: "What would you keep from this experiment?",
    ideas: {
      Work: ["Try a different task first.", "Ask a colleague how they start a project."],
      Home: ["Rearrange one corner of a room.", "Clear a small space for something you love."],
      Routine: ["Try a different route on a familiar trip.", "Swap the order of two daily tasks."],
    },
  },
  self: {
    label: "I want to understand myself.", title: "Self-discovery",
    question: "What would you like to notice?",
    year: "Get to know your own patterns", season: "Pay attention to small signals",
    month: "Keep a few moments to look back on.", week: "Notice what happens before a shift.",
    prompt: "What surprised you about yourself?",
    ideas: {
      Energy: ["Note when you felt most awake today.", "Name one task that gave you energy."],
      Feelings: ["Name a feeling and what came just before it.", "Describe your mood as a kind of weather."],
      Habits: ["Write down what prompted a familiar habit.", "Notice one thing you did on autopilot."],
    },
  },
  explore: {
    label: "I’m still figuring it out.", title: "Exploration",
    question: "What sounds inviting?",
    year: "Follow your curiosity", season: "Try things without a deadline",
    month: "Stay with one interesting question.", week: "Save a moment you want to remember.",
    prompt: "What would you like to explore next?",
    ideas: {
      Outdoors: ["Notice one detail on a familiar street.", "Take a picture of the sky."],
      Learning: ["Write down a question you keep returning to.", "Read one page about something new."],
      Play: ["Doodle for two minutes.", "Revisit a favorite childhood pastime."],
    },
  },
  custom: {
    label: "In my own words", title: "Your focus", question: "What matters to you right now?",
    year: "Make space for what matters", season: "Define what progress looks like",
    month: "Choose a small step you can repeat.", week: "Set aside time for a first attempt.",
    prompt: "What would you like to try next?",
    ideas: {},
  },
};

export function focusLabel(focus: FirstFocus): string {
  return (focus.key === "custom" && focus.detail?.trim()) || firstThemes[focus.key].label;
}

// Only an explicitly endorsed reading can influence the plan.
const approaches: Record<string, string> = {
  Aries: "Start with just two minutes.",
  Taurus: "Pick a regular time.",
  Gemini: "Talk through your idea first.",
  Cancer: "Find a comfortable spot.",
  Leo: "Think of someone you could share this with.",
  Virgo: "Choose one detail to notice.",
  Libra: "Decide when to stop.",
  Scorpio: "Ask yourself why this matters.",
  Sagittarius: "Follow a question that interests you.",
  Capricorn: "Break it into two steps.",
  Aquarius: "Try an unfamiliar approach.",
  Pisces: "Picture how it might feel.",
};

export function buildFirstPlan(focus: FirstFocus, insight?: string, variant = 0): FirstPlanData {
  const { year, season, month, week, prompt, ideas, title } = firstThemes[focus.key];
  const detail = focus.detail?.trim();
  const custom = focus.key === "custom";
  const specific = detail && Object.prototype.hasOwnProperty.call(ideas, detail) ? ideas[detail] : undefined;
  const choices = specific || Object.values(ideas).map(([idea]) => idea);
  const actions = custom
    ? ["Write down the smallest step you could take.", "Reserve ten minutes for your first step.", "Name one thing that could make starting easier."]
    : [...choices, ...(specific ? ["Set aside five minutes to prepare for this."] : [])];
  const index = Number.isFinite(variant) ? Math.abs(Math.trunc(variant)) % actions.length : 0;
  const sign = insight?.split(" ")[0];
  const approach = sign && Object.prototype.hasOwnProperty.call(approaches, sign) ? approaches[sign] : undefined;
  const why = [
    insight && approach ? `You connected with “${insight}”.` : "",
    custom ? "Your own words set the direction." : `You chose ${title.toLowerCase()}${specific ? ` · ${detail}` : ""}.`,
    "This is one way to try it. Change anything that doesn’t fit.",
  ].filter(Boolean).join(" ");
  return {
    focus, year, season, month, prompt, why, variant: index,
    week: approach ? `${week} ${approach}` : week,
    action: actions[index],
  };
}
