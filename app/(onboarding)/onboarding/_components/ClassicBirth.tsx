"use client";

import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useState, useCallback, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BRAND } from "@/lib/brand";
import { FIELD_NOTES_ONBOARDING_OPT_IN } from "@/lib/marketing/field-notes-copy";
import { resumeInviteAction } from "@/app/(app)/year/shared/actions";
import { subscribeFieldNotesKit } from "@/lib/marketing/subscribe-field-notes-kit";
import { iaOnboarding5FlagEnabled } from "@/lib/onboarding/ia-onboarding-flag";
import {
  defaultOnboardingTraditionPayload,
  onboardingGeneratingHref,
  persistIa5OnboardingRoutingFromDestination,
} from "@/lib/onboarding/ia-onboarding-routes";
import {
  ONBOARDING_IA5_FOCUS_RING,
  ONBOARDING_IA5_PRIMARY_BUTTON,
  onboardingIa5FieldClass,
} from "@/lib/onboarding/ia5-ui";
import { SETTINGS_IA_BIRTH_TIME_UNKNOWN_PLACEHOLDER } from "@/lib/settings/ia-settings-routes";
import { OnboardingIa5StepKicker } from "@/components/onboarding/OnboardingIa5StepKicker";

const STORAGE_KEY = "kiaros_onboarding_step1";

const schema = z.object({
  display_name: z.string().min(1, "Name is required"),
  birth_date: z.string().min(1, "Date of birth is required"),
  birth_time: z.string().optional(),
  birth_time_unknown: z.boolean().default(false),
  birth_city: z.string().min(1, "Please select a birth city"),
  birth_state: z.string().optional(),
  birth_country: z.string().min(1, "Country is required"),
  birth_lat: z.number(),
  birth_lng: z.number(),
  birth_tz: z.string().optional(),
  marketing_consent: z.boolean().default(false),
  field_notes_subscribe: z.boolean().default(false),
});

type FormValues = z.infer<typeof schema>;

interface PlaceResult {
  id: number;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  /** The birthplace's own IANA timezone, from the place search. */
  timezone: string;
}

/**
 * Saved drafts from before birth_tz came from the birthplace hold the browser's
 * timezone. Only drafts carrying this marker have their place restored.
 */
const PLACE_TZ_MARKER = "birth_tz_from_place";

const BASE_INPUT_CLASS =
  "w-full rounded-xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone placeholder:text-bone-muted/45";

export default function OnboardingBirthPage() {
  const { user } = useUser();
  const router = useRouter();
  const ia5 = iaOnboarding5FlagEnabled(process.env.NEXT_PUBLIC_IA_ONBOARDING5);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [selected, setSelected] = useState<PlaceResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      birth_time_unknown: false,
      marketing_consent: false,
      field_notes_subscribe: false,
    },
  });

  const birthTimeUnknown = watch("birth_time_unknown");
  const birthCity = watch("birth_city");
  const displayName = watch("display_name");
  const birthDate = watch("birth_date");
  const continueDisabled =
    isSubmitting ||
    !displayName?.trim() ||
    !birthDate ||
    !birthCity;
  const fieldClass = () =>
    ia5
      ? onboardingIa5FieldClass(true, BASE_INPUT_CLASS)
      : `${BASE_INPUT_CLASS} focus:outline-none focus:ring-2 focus:ring-leather-400`;

  const continueHint =
    ia5 && continueDisabled && !isSubmitting
      ? !displayName?.trim()
        ? "Add your name to continue"
        : !birthDate
          ? "Add your date of birth to continue"
          : !birthCity
            ? "Add your birth city to continue"
            : null
      : null;

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    try {
      const data = JSON.parse(saved) as Partial<FormValues> & { [PLACE_TZ_MARKER]?: boolean };
      const placeFields: Array<keyof FormValues> = [
        "birth_city",
        "birth_state",
        "birth_country",
        "birth_lat",
        "birth_lng",
        "birth_tz",
      ];
      const placeTrusted = data[PLACE_TZ_MARKER] === true && Boolean(data.birth_tz);
      (Object.keys(data) as Array<keyof FormValues>).forEach((k) => {
        if (!placeTrusted && placeFields.includes(k)) return;
        if (k in schema.shape && data[k] !== undefined) setValue(k, data[k] as never);
      });
      if (placeTrusted && data.birth_city) {
        setQuery(
          `${data.birth_city}${data.birth_state ? `, ${data.birth_state}` : ""}, ${data.birth_country ?? ""}`
        );
        setSelected({} as PlaceResult);
      }
    } catch {}
  }, [setValue]);

  const searchCities = useCallback((value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value || value.length < 2) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        setSearchError(false);
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(value)}`);
        if (!res.ok) throw new Error("Search failed");
        const data = (await res.json()) as
          | { success: true; places: PlaceResult[] }
          | { success: false; error: string };
        if (!data.success) throw new Error(data.error);
        setResults(data.places);
      } catch {
        setResults([]);
        setSearchError(true);
      } finally {
        setIsSearching(false);
      }
    }, 350);
  }, []);

  const handleSelect = (result: PlaceResult) => {
    const { city, state, country } = result;
    setValue("birth_city", city, { shouldValidate: true });
    setValue("birth_state", state);
    setValue("birth_country", country, { shouldValidate: true });
    setValue("birth_lat", result.latitude, { shouldValidate: true });
    setValue("birth_lng", result.longitude, { shouldValidate: true });
    // The birthplace's timezone, never the browser's: someone born in Lagos
    // who now lives in London needs Africa/Lagos for their houses and angles.
    setValue("birth_tz", result.timezone);
    setSelected(result);
    setQuery(`${city}${state ? `, ${state}` : ""}, ${country}`);
    setResults([]);
  };

  const handleClearCity = () => {
    setSelected(null);
    setQuery("");
    setResults([]);
    setValue("birth_city", "");
    setValue("birth_state", "");
    setValue("birth_country", "");
    setValue("birth_lat", undefined as unknown as number);
    setValue("birth_lng", undefined as unknown as number);
    setValue("birth_tz", undefined);
  };

  const onSubmit = async (values: FormValues) => {
    if (values.birth_time_unknown) values.birth_time = undefined;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...values, [PLACE_TZ_MARKER]: true }));

    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: values.display_name,
        birth_date: values.birth_date,
        birth_time: values.birth_time || null,
        birth_time_unknown: values.birth_time_unknown,
        birth_city: values.birth_city,
        birth_lat: values.birth_lat,
        birth_lng: values.birth_lng,
        birth_tz: values.birth_tz || null,
        marketing_consent: values.marketing_consent,
        marketing_consent_at: values.marketing_consent ? new Date().toISOString() : null,
      }),
    });

    if (!res.ok) {
      setSaveError("Something went wrong saving your details. Please try again.");
      return;
    }

    if (values.field_notes_subscribe) {
      const email = user?.primaryEmailAddress?.emailAddress;
      if (email) {
        await subscribeFieldNotesKit({ email, source: "onboarding" });
      }
    }

    const nextRes = await fetch("/api/onboarding/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "chart_foundation" }),
    });

    if (!nextRes.ok) {
      setSaveError("Your chart was saved, but we couldn't open the next step. Please try again.");
      return;
    }

    const { destination } = (await nextRes.json()) as { destination: string };
    const back = await resumeInviteAction().catch(() => ({} as { next?: string }));
    if (back.next) {
      router.push(back.next);
      return;
    }
    const ia5 = iaOnboarding5FlagEnabled(process.env.NEXT_PUBLIC_IA_ONBOARDING5);

    if (ia5) {
      persistIa5OnboardingRoutingFromDestination(destination);
    }

    if (ia5 && destination === "/onboarding/tradition") {
      try {
        const traditionRes = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(defaultOnboardingTraditionPayload()),
        });
        if (!traditionRes.ok) {
          console.warn(
            "[onboarding] Tradition default PATCH failed; EnsureTraditionDefault on goals will retry:",
            traditionRes.status,
          );
        }
      } catch (err) {
        console.warn(
          "[onboarding] Tradition default PATCH failed; EnsureTraditionDefault on goals will retry:",
          err,
        );
      }
      router.push("/onboarding/goals");
      return;
    }

    if (ia5) {
      router.push(onboardingGeneratingHref(true, destination));
      return;
    }

    router.push(destination);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <OnboardingIa5StepKicker legacyKicker="Step 1" />
        <h2 className="font-serif text-3xl text-bone">Set the timing foundation</h2>
        <p className="leading-relaxed text-bone-muted">
          Let&apos;s start with your timing foundation. This planner is built around your birth
          chart, which is why {BRAND.product} begins with the date, time, and place you were born. This is
          what allows it to create something more personal than a generic planner or astrology app.
        </p>
        <p className="text-sm italic text-bone-muted/80">
          Your birth details calculate your chart and personal preview. If you upgrade, that same
          foundation carries into your Blueprint and Planner.
        </p>
        <div className="flex w-fit items-center gap-2 rounded-full border border-leather-500/25 bg-leather-500/8 px-3 py-1.5 text-xs text-leather-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-leather-300/70" />
          Builds your permanent chart foundation
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="space-y-2">
          <label className="block text-sm font-medium text-bone">What would you like to be called?</label>
          <input
            type="text"
            placeholder="Your name"
            {...register("display_name")}
            disabled={isSubmitting}
            className={fieldClass()}
          />
          {errors.display_name && <p className="text-xs text-destructive">{errors.display_name.message}</p>}
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-bone">Date of birth</label>
          <input
            type="date"
            {...register("birth_date")}
            disabled={isSubmitting}
            className={fieldClass()}
          />
          {errors.birth_date && <p className="text-xs text-destructive">{errors.birth_date.message}</p>}
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-bone">
            Time of birth <span className="font-normal text-bone-muted">(optional)</span>
          </label>
          {ia5 && birthTimeUnknown ? (
            <input
              type="text"
              readOnly
              value={SETTINGS_IA_BIRTH_TIME_UNKNOWN_PLACEHOLDER}
              disabled
              aria-disabled
              className={`${fieldClass()} cursor-default text-bone-muted/45 disabled:cursor-default disabled:opacity-100`}
            />
          ) : (
            <input
              type="time"
              {...register("birth_time")}
              disabled={isSubmitting || birthTimeUnknown}
              className={`${fieldClass()} ${!ia5 ? "disabled:opacity-40" : ""}`}
            />
          )}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-bone-muted">
            <input
              type="checkbox"
              {...register("birth_time_unknown")}
              className={`rounded ${ia5 ? ONBOARDING_IA5_FOCUS_RING : ""}`}
            />
            I don&apos;t know my birth time
          </label>
          <p className="text-xs text-bone-muted">
            If known, this unlocks a more precise shell by adding your rising sign and house placements.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-bone">Birth city</label>
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selected) handleClearCity();
                searchCities(e.target.value);
              }}
              placeholder="Search for a city..."
              disabled={isSubmitting}
              className={fieldClass()}
            />
            {selected && (
              <button
                type="button"
                onClick={handleClearCity}
                aria-label="Clear selected city"
                className={`absolute right-3 top-1/2 -translate-y-1/2 text-lg leading-none text-bone-muted hover:text-bone ${ia5 ? ONBOARDING_IA5_FOCUS_RING : ""}`}
              >
                x
              </button>
            )}
            {isSearching && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-bone-muted">
                Searching...
              </div>
            )}
            {searchError && !isSearching && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-destructive">
                Search unavailable
              </div>
            )}
            {results.length > 0 && (
              <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-border/80 bg-stone-900 shadow-panel">
                {results.map((result) => {
                  const { city, state, country } = result;
                  return (
                    <li key={result.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(result)}
                        className={`w-full px-4 py-3 text-left text-sm text-bone hover:bg-stone-800 ${ia5 ? ONBOARDING_IA5_FOCUS_RING : ""}`}
                      >
                        <span className="font-medium">{city}</span>
                        {state && <span className="text-bone-muted">, {state}</span>}
                        <span className="text-bone-muted">, {country}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {selected && birthCity && (
            <div className="flex items-center gap-2 rounded-xl border border-leather-400/30 bg-leather-500/10 px-3 py-3 text-sm text-bone">
              <span className="text-leather-300">Selected</span>
              <span>
                {watch("birth_city")}
                {watch("birth_state") ? `, ${watch("birth_state")}` : ""}, {watch("birth_country")}
              </span>
              <span className="ml-auto text-xs text-bone-muted">
                {(watch("birth_lat") ?? 0).toFixed(4)}, {(watch("birth_lng") ?? 0).toFixed(4)}
              </span>
            </div>
          )}
          {errors.birth_city && <p className="text-xs text-destructive">{errors.birth_city.message}</p>}
        </div>

        <label className="flex cursor-pointer items-start gap-2 text-sm text-bone-muted">
          <input
            type="checkbox"
            {...register("marketing_consent")}
            className={`mt-0.5 rounded ${ia5 ? ONBOARDING_IA5_FOCUS_RING : ""}`}
          />
          <span>
            Send me marketing emails and product updates from Project Parallax, {BRAND.product}&apos;s
            studio.
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2 text-sm text-bone-muted">
          <input
            type="checkbox"
            {...register("field_notes_subscribe")}
            className={`mt-0.5 rounded ${ia5 ? ONBOARDING_IA5_FOCUS_RING : ""}`}
          />
          <span>{FIELD_NOTES_ONBOARDING_OPT_IN}</span>
        </label>

        {saveError && <p className="text-sm text-destructive">{saveError}</p>}
        <button
          type="submit"
          disabled={continueDisabled}
          className={
            ia5
              ? `${ONBOARDING_IA5_PRIMARY_BUTTON} ${ONBOARDING_IA5_FOCUS_RING}`
              : "w-full rounded-2xl border border-leather-400/50 bg-leather-500/35 px-4 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45 disabled:opacity-50"
          }
        >
          {isSubmitting ? "Saving..." : "Continue"}
        </button>
        {continueHint ? (
          <p className="text-center text-xs text-bone-muted/80">{continueHint}</p>
        ) : null}
      </form>
    </div>
  );
}
