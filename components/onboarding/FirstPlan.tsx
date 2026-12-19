"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, Check, Compass, Feather, Heart, MoonStar, Pencil,
  RefreshCw, Sparkles, Sprout,
} from "lucide-react";
import type { NatalChart } from "@/types/blueprint";
import {
  buildFirstPlan, firstThemes, focusLabel, type FirstFocus, type FirstPlanData,
} from "@/lib/onboarding/first-plan";
import { SkyArt } from "./FirstSky";
import styles from "./FirstPlan.module.css";

const icons = {
  create: Feather, rest: MoonStar, connect: Heart,
  change: Sprout, self: Sparkles, explore: Compass, custom: Pencil,
};

type Shared = { onBack: () => void; chart?: NatalChart; busy?: boolean };

function Panel({ chart, caption, children, compact, busy, onBack }: Shared & {
  caption: string;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={compact ? styles.compact : styles.shell} aria-busy={busy}>
      {!compact && <SkyArt chart={chart} caption={caption} />}
      <fieldset disabled={busy} className={styles.body}>
        {!compact && <button type="button" className={styles.back} onClick={onBack}><ArrowLeft size={15} /> Back</button>}
        {children}
      </fieldset>
    </div>
  );
}

export function FirstFocusPicker({ initial, onNext, ...props }: Shared & {
  initial?: FirstFocus;
  onNext: (focus: FirstFocus) => void;
}) {
  const [key, setKey] = useState(initial?.key);
  const [details, setDetails] = useState<Record<string, string>>(
    initial?.detail ? { [initial.key]: initial.detail } : {},
  );
  const detail = key && details[key];
  const theme = key && firstThemes[key];
  function setDetail(value: string) {
    if (key) setDetails({ ...details, [key]: value });
  }
  return (
    <Panel {...props} caption={theme ? theme.title + " · your focus" : "Your focus"}>
      <div className={styles.kicker}>Your focus</div>
      <h1>What would you like more room for?</h1>
      <p>Choose one for now. You can change it later.</p>
      <div className={styles.grid} role="group" aria-label="Your focus">
        {(Object.keys(icons) as FirstFocus["key"][]).map((id) => {
          const Icon = icons[id];
          return (
            <button type="button" key={id} aria-pressed={key === id}
              onClick={() => setKey(id)}>
              <Icon size={21} strokeWidth={1.5} aria-hidden />
              {firstThemes[id].label}
              {key === id && <Check size={15} aria-hidden />}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {theme && <div className={styles.question} key={key}>
          {key === "custom" ? (
            <label>{theme.question}
              <input value={detail || ""} maxLength={120} placeholder="I’d like to…"
                onChange={(event) => setDetail(event.target.value)} />
            </label>
          ) : (
            <div role="group" aria-label={theme.question}>
              {theme.question} <small>Optional</small>
              <div className={styles.tags}>
                {Object.keys(theme.ideas).map((choice) => (
                  <button key={choice} type="button" aria-pressed={detail === choice}
                    onClick={() => setDetail(detail === choice ? "" : choice)}>{choice}</button>
                ))}
              </div>
            </div>
          )}
        </div>}
      </div>
      <button className={styles.go} type="button" disabled={!key || (key === "custom" && !detail?.trim())}
        onClick={() => key && onNext({ key, detail: detail?.trim() || undefined })}>
        See my first week <ArrowRight size={18} />
      </button>
    </Panel>
  );
}

type PlanProps = Shared & {
  plan: FirstPlanData;
  onChange: (plan: FirstPlanData) => void;
  onOpen: () => void;
  onAdd: () => void;
  onSkip: () => void;
  insight?: string;
  completed?: boolean;
  added?: boolean;
  compact?: boolean;
  date?: string;
  year?: number;
};

function calendarLabels(date?: string, year?: number) {
  const day = date ? new Date(date + "T12:00:00Z") : undefined;
  if (!day || Number.isNaN(day.getTime())) return [year || "Your year", "This season", "This month", "This week", "Today"];
  const format = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const start = new Date(day);
  start.setUTCDate(start.getUTCDate() - (day.getUTCDay() + 6) % 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return [
    year || day.getUTCFullYear(), "This season", day.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }),
    format(start) + " – " + format(end), format(day),
  ];
}

export function FirstPlan({
  plan, onChange, onOpen, onAdd, onSkip, insight, completed, added, date, year, ...props
}: PlanProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [lens, setLens] = useState(0);
  const labels = calendarLabels(date, year);
  const headStart = !!date && !!year && Number(date.slice(0, 4)) < year;
  const { focus } = plan;
  const frozen = added || completed;
  const Heading = props.compact ? "h2" : "h1";
  return (
    <Panel {...props} caption={firstThemes[focus.key].title + " · your Blueprint"}>
      <div className={styles.kicker}>Starter Blueprint · {labels[0]}</div>
      <Heading>{plan.year}</Heading>
      {props.compact && <div className={styles.zoom}>
        <div role="group" aria-label="Explore your first week">
          {["Your chart", "Your focus", "Reflection"].map((name,index)=>
            <button key={name} type="button" aria-pressed={lens===index} onClick={()=>setLens(index)}>{name}</button>)}
        </div>
        <p aria-live="polite">{[
          insight ? "You connected with “" + insight + "”." : "You left the chart open for exploration. Your focus guides this week.",
          focusLabel(focus) + (focus.key!=="custom" && focus.detail ? " · "+focus.detail : ""),
          plan.prompt,
        ][lens]}</p>
      </div>}
      {!props.compact && <p>You chose “{focusLabel(focus)}”{focus.key !== "custom" && focus.detail && <> · {focus.detail}</>}</p>}
      {headStart && <p>This week gives you a head start on your {year} Blueprint.</p>}
      <ol className={styles.trail}>
        {[plan.season, plan.month, plan.week].map((text, i) => (
          <li key={i}><span>{labels[i + 1]}</span>{text}</li>
        ))}
        <li>
          <span>{props.compact ? "First step" : "Today"} · {labels[4]}{completed ? " · Completed ✓" : added ? " · In your plan" : ""}</span>
          {draft !== null ? (
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              if (draft.trim() !== plan.action) onChange({ ...plan, action: draft.trim() });
              setDraft(null);
            }}>
              <input autoFocus aria-label="Today's action" maxLength={160} value={draft}
                onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => {
                  if (e.key === "Escape") setDraft(null);
                }} />
              <div className={styles.controls}>
                <button disabled={!draft.trim()} type="submit">Save</button>
                <button type="button" onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </form>
          ) : (
            <>
              <strong aria-live="polite">{plan.action}</strong>
              {!frozen && !props.compact && <div className={styles.controls}>
                <button type="button" onClick={() => onChange(buildFirstPlan(focus, insight, plan.variant + 1))}>
                  <RefreshCw size={14} /> Try another suggestion
                </button>
                <button type="button" onClick={() => setDraft(plan.action)}><Pencil size={14} /> Edit</button>
              </div>}
            </>
          )}
        </li>
      </ol>
      <details>
        <summary aria-disabled={props.busy} onClick={(event) => { if (props.busy) event.preventDefault(); }}>Why this suggestion?</summary>
        <p>{plan.why}</p>
      </details>
      <button type="button" className={styles.go} disabled={draft !== null} onClick={frozen ? onSkip : onAdd}>
        {frozen ? "Return to Today" : "Add this to Today"} <ArrowRight size={18} />
      </button>
      <div className={styles.links}>
        {!props.compact && <button type="button" disabled={draft !== null} onClick={onOpen}>Explore my Blueprint</button>}
        {!frozen && <button type="button" disabled={draft !== null} onClick={onSkip}>Just look at Today</button>}
      </div>
    </Panel>
  );
}
