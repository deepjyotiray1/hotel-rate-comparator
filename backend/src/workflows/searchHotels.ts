import {
  ApplicationFailure,
  CancellationScope,
  isCancellation,
  proxyActivities
} from "@temporalio/workflow";
import type { activities } from "../activities/suppliers";
import type { SearchInput, SearchResult } from "../types";
import { selectBest } from "./selectBest";

const { fetchSupplierA, fetchSupplierB } = proxyActivities<typeof activities>({
  scheduleToCloseTimeout: "5s",
  retry: {
    maximumAttempts: 3,
    initialInterval: "200ms",
    backoffCoefficient: 1
  }
});

export async function searchHotels(input: SearchInput): Promise<SearchResult> {
  const results = await CancellationScope.cancellable(async () => {
    const settledResults = await Promise.allSettled([
      fetchSupplierA(input),
      fetchSupplierB(input)
    ]);

    const cancellation = settledResults.find((result) => {
      if (result.status !== "rejected") {
        return false;
      }

      const err: unknown = result.reason;
      return isCancellation(err);
    });

    if (cancellation?.status === "rejected") {
      throw cancellation.reason;
    }

    return settledResults;
  });

  const [aResult, bResult] = results;

  if (aResult.status === "rejected" && bResult.status === "rejected") {
    throw ApplicationFailure.nonRetryable("Both suppliers failed");
  }

  const aHotels = aResult.status === "fulfilled" ? aResult.value : [];
  const bHotels = bResult.status === "fulfilled" ? bResult.value : [];
  const hotel = selectBest(aHotels, bHotels);

  return hotel === null ? { status: "no_hotels" } : { status: "ok", hotel };
}
