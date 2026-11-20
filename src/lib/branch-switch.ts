import type { QueryClient } from "@tanstack/react-query";
import { sessionQuery } from "@/api/auth/auth.api";

/**
 * After the owner switches (or adds) a branch, drop cached desk data so the next
 * screen cannot flash the previous clinic's patients / queue / money.
 */
export async function refreshAfterBranchChange(queryClient: QueryClient) {
  await queryClient.cancelQueries();
  queryClient.removeQueries({
    predicate: (query) => {
      const key = query.queryKey[0];
      return key !== sessionQuery.queryKey[0] && key !== "org-branches";
    },
  });
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey }),
    queryClient.invalidateQueries({ queryKey: ["org-branches"] }),
  ]);
}
