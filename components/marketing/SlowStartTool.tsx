"use client";

import { track } from "@vercel/analytics";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import {
  MAX_AGE,
  MARS_COLORS,
  MIN_AGE,
  NOTE_MAX,
  SHARE_HEIGHT,
  SHARE_WIDTH,
  SUN_BASIS_NOTE,
  buildSlowStartCard,
  houseHeading,
  parseAge,
  slowStartCalendar,
  slowStartShareSvg,
  wheelSegment,
  yearWordLine,
  type SignBasis,
  type SlowStartCard,
  type YearWord,
} from "@/lib/marketing/slow-start";
import { ZODIAC_SIGNS, type ZodiacSign } from "@/types/blueprint";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-almanac-kairos-hi px-6 py-2.5 text-sm font-semibold text-almanac-midnight transition-opacity hover:opacity-90 disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-almanac-line-hi px-5 py-2.5 text-sm font-semibold text-almanac-ink transition-colors hover:border-almanac-copper disabled:opacity-60";
const field =
  "mt-2 block min-h-11 w-full rounded-xl border border-almanac-line-hi bg-almanac-bg px-4 py-2.5 text-base text-almanac-ink placeholder:text-[rgba(164,163,177,0.6)] focus:border-almanac-copper focus:outline-none focus:ring-2 focus:ring-[rgba(112,75,210,0.35)]";

function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

async function renderPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = SHARE_WIDTH;
    canvas.height = SHARE_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.drawImage(picture, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Wheel({ card }: { card: SlowStartCard }) {
  return (
    <svg viewBox="0 0 120 120" className="h-20 w-20 shrink-0 sm:h-28 sm:w-28" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => {
        const lit = card.stretches.findIndex((s) => s.house === i + 1);
        return (
          <path
            key={i}
            d={wheelSegment(i + 1, 60, 60, 58, 40)}
            fill={lit >= 0 ? MARS_COLORS[lit] : "#e3e2ed"}
            fillOpacity={lit >= 0 ? 1 : 0.14}
          />
        );
      })}
      <circle cx="60" cy="60" r="7" fill={MARS_COLORS[0]} />
    </svg>
  );
}

export function SlowStartTool({ yearWords, children }: { yearWords: YearWord[]; children: ReactNode }) {
  const [basis, setBasis] = useState<SignBasis>("rising");
  const [sign, setSign] = useState<ZodiacSign | null>(null);
  const [age, setAge] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [card, setCard] = useState<SlowStartCard | null>(null);
  const [shareNote, setShareNote] = useState(false);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState("");
  const [canShare, setCanShare] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const trimmedNote = note.trim();
  const sharedNote = shareNote ? trimmedNote : "";

  // The image is prepared ahead of the tap, because phones only open the share sheet straight from one.
  useEffect(() => {
    if (!card) return;
    let cancelled = false;
    let url = "";
    setImage(null);
    setImageError("");
    renderPng(slowStartShareSvg(card, sharedNote))
      .then((blob) => {
        if (cancelled) return;
        const file = new File([blob], "kairos-slow-start-2027.png", { type: "image/png" });
        url = URL.createObjectURL(blob);
        setImage({ file, url });
        setCanShare(window.matchMedia("(pointer: coarse)").matches && Boolean(navigator.canShare?.({ files: [file] })));
      })
      .catch(() => {
        if (!cancelled) setImageError("Your browser couldn't prepare the image. The calendar file still works.");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [card, sharedNote]);

  useEffect(() => {
    if (!card) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [card]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const years = parseAge(age);
    if (!sign) return setError(`Choose your ${basis === "rising" ? "rising" : "Sun"} sign to continue.`);
    if (years === null) return setError(`Enter your age as a whole number from ${MIN_AGE} to ${MAX_AGE}.`);
    setError("");
    setShareNote(false);
    setCard(buildSlowStartCard({ sign, basis, age: years }, yearWords));
    track("Slow Start card made");
  }

  function edit() {
    setCard(null);
    setImage(null);
    window.scrollTo({ top: 0 });
  }

  async function saveImage() {
    if (!image) return;
    setImageError("");
    if (canShare) {
      try {
        await navigator.share({ files: [image.file] });
        track("Slow Start card shared", { method: "share" });
        return;
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
      }
    }
    download(image.file, image.file.name);
    track("Slow Start card shared", { method: "download" });
  }

  if (card) {
    return (
      <>
        <section aria-labelledby="slow-start-card" className="grid scroll-mt-24 gap-8 md:grid-cols-[1.25fr_0.75fr] md:items-start">
          <article className="rounded-3xl border border-almanac-line-hi bg-[radial-gradient(ellipse_at_top_right,#3a2233,#14121f_55%,#0d0f19)] p-6 sm:p-9">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold" style={{ color: MARS_COLORS[1] }}>
                  {card.signLabel} · Mars retrograde
                </p>
                <h2 id="slow-start-card" ref={heading} tabIndex={-1} className="mt-2 font-almanac-serif text-3xl leading-tight outline-none sm:text-4xl">
                  Where this season falls for you
                </h2>
              </div>
              <Wheel card={card} />
            </div>
            {card.basis === "sun" ? <p className="mt-4 text-sm leading-6 text-almanac-ink-dim">{SUN_BASIS_NOTE}</p> : null}

            <ol className="mt-7 space-y-7">
              {card.stretches.map((s, i) => (
                <li key={s.sign} className="border-l-2 pl-5" style={{ borderColor: MARS_COLORS[i] }}>
                  <p className="text-sm font-semibold" style={{ color: MARS_COLORS[i] }}>
                    {houseHeading(s)}
                    <span className="block font-normal text-almanac-ink-dim sm:inline">
                      <span className="hidden sm:inline"> · </span>
                      {s.dates}
                    </span>
                  </p>
                  <h3 className="mt-1 font-almanac-serif text-2xl">{s.area}</h3>
                  <p className="mt-1 font-almanac-serif text-lg italic leading-7 text-almanac-starlight">{s.prompt}</p>
                </li>
              ))}
            </ol>

            <div className="mt-8 border-t border-almanac-line-hi pt-6">
              <p className="text-sm font-semibold text-almanac-copper-hi">Your word until your next birthday</p>
              <p className="mt-1 font-almanac-serif text-4xl">{card.year.word}</p>
              <p className="mt-2 text-[0.95rem] leading-6 text-almanac-ink-dim">
                {yearWordLine(card)} It is traditionally a time for {card.year.theme}.
                {card.basis === "sun" ? " The house comes from your age alone, and the technique is usually read with a rising sign." : ""}
              </p>
            </div>

            {trimmedNote ? (
              <div className="mt-6">
                <p className="text-sm font-semibold text-almanac-copper-hi">What you are returning to</p>
                <p className="mt-1 break-words font-almanac-serif text-xl leading-8">{trimmedNote}</p>
              </div>
            ) : null}

            <div className="mt-6 rounded-2xl bg-white/5 p-5">
              <p className="text-sm font-semibold text-almanac-copper-hi">Last time</p>
              <p className="mt-1 text-[0.95rem] leading-6">{card.lastTime}</p>
            </div>
          </article>

          <div>
            <h3 className="font-almanac-serif text-2xl">Keep this season close</h3>
            {trimmedNote ? (
              <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={shareNote}
                  onChange={(e) => setShareNote(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[#a98aef]"
                />
                Show what I am returning to on the image
              </label>
            ) : null}
            <div className="mt-4 flex flex-col gap-3">
              <button type="button" className={primaryButton} disabled={!image} onClick={saveImage}>
                {canShare ? "Share my card" : "Download my card"}
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  download(new Blob([slowStartCalendar(card, new Date())], { type: "text/calendar;charset=utf-8" }), "kairos-slow-start-2027.ics");
                  track("Slow Start calendar saved");
                }}
              >
                Add January 10 and April 1 to my calendar
              </button>
            </div>
            {imageError ? <p role="alert" className="mt-3 text-sm text-[#f0b37e]">{imageError}</p> : null}
            <p className="mt-3 text-sm leading-6 text-almanac-ink-dim">Your age is left off the image.</p>
            <button type="button" onClick={edit} className="min-h-11 text-sm text-almanac-copper-hi underline underline-offset-4">
              Change my answers
            </button>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image.url}
                alt="Preview of the image you can share"
                width={SHARE_WIDTH}
                height={SHARE_HEIGHT}
                className="mx-auto mt-3 h-auto w-full max-w-[280px] rounded-xl border border-almanac-line-hi"
              />
            ) : null}
          </div>
        </section>
        {children}
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" className="max-w-3xl rounded-3xl border border-almanac-line-hi bg-[rgba(17,19,30,0.85)] p-6 sm:p-9">
      <fieldset>
        <legend className="font-almanac-serif text-2xl">
          {basis === "rising" ? "Your rising sign" : "Your Sun sign"}
        </legend>
        <button
          type="button"
          className="min-h-11 text-left text-sm text-almanac-copper-hi underline underline-offset-4"
          onClick={() => {
            setBasis(basis === "rising" ? "sun" : "rising");
            setSign(null);
            setError("");
          }}
        >
          {basis === "rising" ? "I don't know it. Use my Sun sign." : "Use my rising sign"}
        </button>
        <div className="mt-2 grid grid-cols-2 gap-2 min-[420px]:grid-cols-3 sm:grid-cols-4">
          {ZODIAC_SIGNS.map((option) => (
            <label key={option} className="cursor-pointer">
              <input
                type="radio"
                name="sign"
                value={option}
                checked={sign === option}
                onChange={() => {
                  setSign(option);
                  setError("");
                }}
                className="peer sr-only"
              />
              <span className="flex min-h-11 items-center justify-center rounded-xl border border-almanac-line-hi px-2 text-[0.95rem] transition-colors hover:border-almanac-copper peer-checked:border-almanac-kairos-hi peer-checked:bg-almanac-kairos-hi peer-checked:font-semibold peer-checked:text-almanac-midnight peer-focus-visible:ring-2 peer-focus-visible:ring-white">
                {option}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-7 block">
        <span className="font-almanac-serif text-xl">Your age today</span>
        <span className="mt-1 block text-sm leading-6 text-almanac-ink-dim">
          Annual profections give each year of life its own house and theme.
        </span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={3}
          value={age}
          onChange={(e) => {
            setAge(e.target.value);
            setError("");
          }}
          className={`${field} max-w-[8rem]`}
        />
      </label>

      <label className="mt-7 block">
        <span className="font-almanac-serif text-xl">What is one thing you would like to return to before April?</span>
        <span className="mt-1 block text-sm leading-6 text-almanac-ink-dim">Optional</span>
        <input
          type="text"
          maxLength={NOTE_MAX}
          value={note}
          placeholder="For example, the half-finished quilt"
          onChange={(e) => setNote(e.target.value)}
          className={field}
        />
      </label>

      {error ? <p role="alert" className="mt-5 text-sm text-[#f0b37e]">{error}</p> : null}
      <button type="submit" className={`${primaryButton} mt-7 w-full sm:w-auto`}>
        Make my card
      </button>
      <p className="mt-4 text-sm leading-6 text-almanac-ink-dim">
        Free, with no account. Your answers stay in your browser and are cleared when you leave.
      </p>
    </form>
  );
}
