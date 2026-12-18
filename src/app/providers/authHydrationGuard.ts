/** Prevent older getSession/profile requests from overwriting a newer auth identity. */
export function createAuthHydrationGuard() {
  let revision = 0;
  return {
    begin: () => ++revision,
    current: (ticket: number) => ticket === revision,
  };
}
