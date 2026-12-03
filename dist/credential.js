export const isRecord = (value) => typeof value === "object" && value !== null;
export const nonEmpty = (value) => typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
const credentialKey = (credential) => {
    if (!isRecord(credential))
        return undefined;
    if (credential.type === "key")
        return nonEmpty(credential.key);
    if (credential.type === "oauth")
        return nonEmpty(credential.access);
    return undefined;
};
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
export const resolveApiKey = async (ctx, options) => {
    const explicit = nonEmpty(options.apiKey);
    if (explicit !== undefined)
        return explicit;
    const integrationID = options.integrationID ?? "synthetic";
    try {
        const connection = await ctx.integration.connection.active(integrationID);
        if (connection) {
            const credential = await ctx.integration.connection.resolve(connection);
            const key = credential === undefined ? undefined : credentialKey(credential);
            if (key !== undefined)
                return key;
        }
    }
    catch {
        // Integration credentials unavailable; try the next source.
    }
    const fromEnv = nonEmpty(process.env.SYNTHETIC_API_KEY);
    if (fromEnv !== undefined)
        return fromEnv;
    try {
        const provider = await ctx.provider.get({
            providerID: options.providerID ?? "synthetic",
        });
        const settings = isRecord(provider?.data) ? provider.data.settings : undefined;
        const key = isRecord(settings) ? nonEmpty(settings.apiKey) : undefined;
        if (key !== undefined)
            return key;
    }
    catch {
        // Provider not configured either.
    }
    return undefined;
};
