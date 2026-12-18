import { getSessionUser } from "@/lib/auth";
import { QueryBuilder } from "@/lib/queryBuilder";
import { executeDbQuery } from "@/lib/queryExec";
import { executeRpc } from "@/lib/rpc";

export async function createClient() {
  const user = await getSessionUser();

  return {
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
    },
    from(table: string) {
      return new QueryBuilder(table, (payload) => executeDbQuery(payload, user));
    },
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      return executeRpc(fn, args, user);
    },
  };
}
