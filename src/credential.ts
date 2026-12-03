import type { Plugin } from "@opencode/plugin"

export interface Options {
  /** Explicit API key. When set it takes priority over every other source. */
  readonly apiKey?: string
  /** Synthetic search endpoint. Defaults to `https://api.synthetic.new/v2/search`. */
  readonly endpoint?: string
  /** Request timeout in milliseconds. Defaults to 15000. */
  readonly timeoutMs?: number
  /** Integration ID whose connected credential provides the API key. Defaults to `synthetic`. */
  readonly integrationID?: string
  /** Provider ID whose configured `settings.apiKey` is used as a last resort. Defaults to `synthetic`. */
  readonly providerID?: string
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

export const nonEmpty = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined

const credentialKey = (credential: unknown): string | undefined => {
  if (!isRecord(credential)) return undefined
  if (credential.type === "key") return nonEmpty(credential.key)
  if (credential.type === "oauth") return nonEmpty(credential.access)
  return undefined
}

/**
 * Resolve the Synthetic API key.
 *
 * Priority:
 * 1. `apiKey` plugin option.
 * 2. The credential already connected in OpenCode for the `synthetic`
 *    integration — the same key used for the LLM via `/connect`.
 * 3. `SYNTHETIC_API_KEY` environment variable.
 * 4. `settings.apiKey` on the `synthetic` provider entry in opencode.json(c).
 */
export const resolveApiKey = async (
  ctx: Plugin.Context,
  options: Options,
): Promise<string | undefined> => {
  const explicit = nonEmpty(options.apiKey)
  if (explicit !== undefined) return explicit

  const integrationID = options.integrationID ?? "synthetic"

  try {
    const connection = await ctx.integration.connection.active(integrationID)
    if (connection) {
      const credential = await ctx.integration.connection.resolve(connection)
      const key = credential === undefined ? undefined : credentialKey(credential)
      if (key !== undefined) return key
    }
  } catch {
    // Integration credentials unavailable; try the next source.
  }

  const fromEnv = nonEmpty(process.env.SYNTHETIC_API_KEY)
  if (fromEnv !== undefined) return fromEnv

  try {
    const provider = await ctx.provider.get({
      providerID: options.providerID ?? "synthetic",
    })
    const settings = isRecord(provider?.data) ? provider.data.settings : undefined
    const key = isRecord(settings) ? nonEmpty(settings.apiKey) : undefined
    if (key !== undefined) return key
  } catch {
    // Provider not configured either.
  }

  return undefined
}
