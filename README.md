# opencode-synthetic-search

An [OpenCode](https://opencode.ai) v2 plugin that adds
[Synthetic](https://synthetic.new) (synthetic.new) as a provider for the
built-in `websearch` tool.

The key feature: it **reuses the API key you already connected for the
Synthetic LLM provider** via `/connect`. No separate key or environment
variable is needed.

## Install

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-synthetic-search"],
  "websearch": {
    "provider": "synthetic"
  }
}
```

Build once:

```sh
bun install
bun run build
```

OpenCode picks the plugin up on the next config reload (or
`opencode service restart`). The `synthetic` provider also joins the pool
when `websearch.provider` is `"random"`.

## API key resolution

Checked in order, on every search:

1. `apiKey` plugin option
2. The active OpenCode integration connection for `synthetic`
   (the `/connect` credential used for the LLM)
3. `SYNTHETIC_API_KEY` environment variable
4. `settings.apiKey` on the `synthetic` provider entry in opencode.json(c)

## Options

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-synthetic-search",
      "options": {
        "apiKey": "syn_...",
        "endpoint": "https://api.synthetic.new/v2/search",
        "timeoutMs": 15000,
        "integrationID": "synthetic",
        "providerID": "synthetic"
      }
    }
  ]
}
```

All options are optional. `endpoint` defaults to
`https://api.synthetic.new/v2/search` and `timeoutMs` to `15000`.

## How it works

The plugin registers a websearch provider (id `synthetic`) through
`ctx.websearch.transform`. Each search POSTs `{ "query": ... }` to
Synthetic's zero-data-retention `/v2/search` endpoint and maps the
response into OpenCode's `WebSearch.Result` shape (`url`, `title`,
`content`, `time.published`).

## License

MIT
