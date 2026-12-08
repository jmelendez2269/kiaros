import { isOpenAiConfigured, openAiModelId } from '@/lib/ai/models'
import { ModelTrialView } from '@/components/admin/ModelTrialView'

/**
 * Model trial: Claude and OpenAI side by side on the admin's own chart,
 * Blueprint and journal. The admin layout already restricts this to admins.
 */
export default function ModelTrialPage() {
  const now = new Date()
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif text-2xl">Model trial</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The same prompt, the same data, two models. Everything here reads your own account only.
          Month briefs written here are not saved. Each Stelloquy message counts twice against your
          monthly limit, once per model.
        </p>
      </header>
      {isOpenAiConfigured() ? (
        <ModelTrialView
          openAiModel={openAiModelId()}
          defaultYear={now.getFullYear()}
          defaultMonth={now.getMonth() + 1}
        />
      ) : (
        <div className="rounded-lg border border-border bg-card/80 p-5 text-sm text-muted-foreground">
          Add <code className="text-foreground">OPENAI_API_KEY</code> to the environment to run the trial.
          Optionally set <code className="text-foreground">KIAROS_OPENAI_MODEL</code> (default gpt-5.5).
        </div>
      )}
    </div>
  )
}
