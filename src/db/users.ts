import { count, eq } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import { users } from './schema.ts';

const INITIAL_ADMIN_EMAIL = 'nandika2304@gmail.com';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    return await withDbRetry(async () => {
      const normalizedEmail = email.trim().toLowerCase();
      const isInitialAdmin = normalizedEmail === INITIAL_ADMIN_EMAIL;

      const existing = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      if (existing.length > 0) {
        const current = existing[0];
        const nextRole =
          isInitialAdmin && current.role !== 'admin' ? 'admin' : current.role;

        if (
          current.email !== normalizedEmail ||
          current.displayName !== (displayName ?? current.displayName) ||
          current.role !== nextRole
        ) {
          const updated = await db
            .update(users)
            .set({
              email: normalizedEmail,
              displayName: displayName ?? current.displayName,
              role: nextRole,
            })
            .where(eq(users.uid, uid))
            .returning();
          return updated[0];
        }
        return current;
      }

      const result = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          displayName: displayName ?? null,
          role: isInitialAdmin ? 'admin' : 'user',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            displayName: displayName ?? null,
          },
        })
        .returning();

      return result[0];
    });
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getUsersCount(): Promise<number> {
  try {
    return await withDbRetry(async () => {
      const res = await db.select({ value: count() }).from(users);
      return Number(res[0]?.value ?? 0);
    });
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}
