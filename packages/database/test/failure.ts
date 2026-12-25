/** Drizzle wraps driver errors; the PostgreSQL message is on the cause. */
export async function failure(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return error instanceof Error ? String(error.cause ?? error) : String(error);
  }
  throw new Error('Expected the statement to be refused.');
}
