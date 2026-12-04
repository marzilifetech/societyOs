type ActorRow = { actorId?: string | null };

/** Just the lookup this needs, so it can be tested with a fake. */
type UserLookup = {
  user: {
    findMany(args: {
      where: { id: { in: string[] } };
      select: { id: true; name: true };
    }): Promise<Array<{ id: string; name: string | null }>>;
  };
};

/**
 * Each audit row with its actor's name. AuditLog keeps only `actorId` (no
 * relation), so the names are looked up once for the page's distinct actors —
 * ids taken from rows already scoped to the caller's society. A row with no
 * actor (a system job), or an actor who no longer exists, gets `null`.
 */
export async function withActorNames<T extends ActorRow>(
  prisma: UserLookup,
  rows: T[],
): Promise<Array<T & { actorName: string | null }>> {
  const ids = [...new Set(rows.map((r) => r.actorId).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return rows.map((r) => ({ ...r, actorName: null }));

  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const names = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({ ...r, actorName: (r.actorId && names.get(r.actorId)) || null }));
}
