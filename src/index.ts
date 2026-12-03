import { Plugin, type WebSearch } from "@opencode/plugin"

import { isRecord, nonEmpty, resolveApiKey, type Options } from "./credential.js"

const DEFAULT_ENDPOINT = "https://api.synthetic.new/v2/search"
const DEFAULT_TIMEOUT_MS = 15_000
const PROVIDER_ID = "synthetic"
const PROVIDER_NAME = "Synthetic Web Search"
const MAX_QUERY_LENGTH = 400

interface SyntheticResult {
  readonly url?: unknown
  readonly title?: unknown
  readonly text?: unknown
  readonly published?: unknown
}

const toResult = (item: unknown): WebSearch.Result | undefined => {
  if (!isRecord(item)) return undefined
  const url = nonEmpty(item.url)
  if (url === undefined) return undefined

  const title = nonEmpty(item.title)
  const content = nonEmpty(item.text)

  let time: WebSearch.Result["time"] = {}
  if (typeof item.published === "string") {
    const published = Date.parse(item.published)
    if (Number.isFinite(published)) time = { published }
  }

  return {
    url,
    ...(title === undefined ? {} : { title }),
    ...(content === undefined ? {} : { content }),
    time,
  }
}

const search = async (
  options: Options,
  apiKey: string,
  query: string,
  signal: AbortSignal,
): Promise<readonly WebSearch.Result[]> => {
  const timeoutMs =
    typeof options.timeoutMs === "number" && options.timeoutMs >= 100
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS

  const response = await fetch(options.endpoint ?? DEFAULT_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  })

  if (!response.ok) {
    const body = await response.text().catch(() => "")
    const detail = body.slice(0, 200).replace(/\s+/g, " ").trim()
    const suffix = detail === "" ? "" : ` ${detail}`
    if (response.status === 401) {
      throw new Error(
        `Synthetic search authentication failed (HTTP 401). Reconnect the synthetic integration in OpenCode (/connect), set SYNTHETIC_API_KEY, or pass apiKey in the plugin options.${suffix}`,
      )
    }
    if (response.status === 429) {
      throw new Error(`Synthetic search rate limited (HTTP 429).${suffix}`)
    }
    throw new Error(`Synthetic search failed (HTTP ${response.status}).${suffix}`)
  }

  const payload: unknown = await response.json()
  const results = isRecord(payload) && Array.isArray(payload.results) ? payload.results : []
  return results
    .map(toResult)
    .filter((result): result is WebSearch.Result => result !== undefined)
}

const readOptions = (input: unknown): Options => {
  if (!isRecord(input)) return {}
  return {
    apiKey: nonEmpty(input.apiKey),
    endpoint: nonEmpty(input.endpoint),
    timeoutMs: typeof input.timeoutMs === "number" ? input.timeoutMs : undefined,
    integrationID: nonEmpty(input.integrationID),
    providerID: nonEmpty(input.providerID),
  }
}

export default Plugin.define({
  id: "opencode-synthetic-search",
  async setup(ctx) {
    const options = readOptions(ctx.options)

    await ctx.websearch.transform((draft) => {
      draft.add({
        id: PROVIDER_ID,
        name: PROVIDER_NAME,
        execute: async (input, context) => {
          const apiKey = await resolveApiKey(ctx, options)
          if (apiKey === undefined) {
            throw new Error(
              "No Synthetic API key found. Connect the synthetic integration in OpenCode (/connect), set SYNTHETIC_API_KEY, or pass apiKey in the plugin options.",
            )
          }
          const query = input.query.trim().slice(0, MAX_QUERY_LENGTH)
          return search(options, apiKey, query, context.signal)
        },
      })
    })
  },
})
