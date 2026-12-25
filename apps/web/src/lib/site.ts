/** The public address, for metadata. The build does not need it to be set. */
export const siteUrl = (): URL => new URL(process.env.APP_URL ?? 'http://localhost:3100');
