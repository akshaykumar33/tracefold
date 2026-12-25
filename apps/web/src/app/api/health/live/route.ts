/** The process is up. Says nothing about its dependencies, on purpose. */
export const dynamic = 'force-dynamic';

export const GET = () => Response.json({ status: 'ok' });
