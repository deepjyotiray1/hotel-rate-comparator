import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { TestWorkflowEnvironment } from "@temporalio/testing";
import { Worker } from "@temporalio/worker";
import type { SearchInput, SearchResult, SupplierHotel } from "../src/types";
import { searchHotels } from "../src/workflows/searchHotels";

interface SupplierActivities {
  fetchSupplierA(input: SearchInput): Promise<SupplierHotel[]>;
  fetchSupplierB(input: SearchInput): Promise<SupplierHotel[]>;
}

const taskQueue = "hotel-search-workflow-tests";
const searchInput: SearchInput = {
  city: "Boston",
  checkIn: "2026-12-10",
  checkOut: "2026-12-12"
};
const hotelA: SupplierHotel = {
  hotelId: "a1",
  name: "Boston Plaza Hotel",
  price: 90
};
const hotelB: SupplierHotel = {
  hotelId: "b1",
  name: "Boston Garden Inn",
  price: 110
};

let testEnv: TestWorkflowEnvironment;

const runSearch = async (activities: SupplierActivities): Promise<SearchResult> => {
  const worker = await Worker.create({
    connection: testEnv.nativeConnection,
    taskQueue,
    workflowsPath: require.resolve("../src/workflows"),
    activities
  });

  return worker.runUntil(() =>
    testEnv.client.workflow.execute(searchHotels, {
      args: [searchInput],
      taskQueue,
      workflowId: `search-hotels-test-${randomUUID()}`
    })
  );
};

const createDeferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolvePromise: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });

  return {
    promise,
    resolve: () => resolvePromise?.()
  };
};

describe("searchHotels workflow", () => {
  jest.setTimeout(120_000);

  beforeAll(async () => {
    testEnv = await TestWorkflowEnvironment.createTimeSkipping();
  }, 120_000);

  afterAll(async () => {
    await testEnv?.teardown();
  }, 30_000);

  // Scenario: A cheaper.
  it("selects Supplier A when its hotel is cheaper", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => [hotelA],
      fetchSupplierB: async () => [hotelB]
    });

    expect(result).toEqual({ status: "ok", hotel: { ...hotelA, supplier: "A" } });
  });

  // Scenario: B cheaper.
  it("selects Supplier B when its hotel is cheaper", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => [hotelA],
      fetchSupplierB: async () => [{ ...hotelB, price: 70 }]
    });

    expect(result).toEqual({
      status: "ok",
      hotel: { ...hotelB, price: 70, supplier: "B" }
    });
  });

  // Scenario: same price -> A.
  it("selects Supplier A when prices are the same", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => [hotelA],
      fetchSupplierB: async () => [{ ...hotelB, price: hotelA.price }]
    });

    expect(result).toEqual({ status: "ok", hotel: { ...hotelA, supplier: "A" } });
  });

  // Scenario: A fails and B succeeds.
  it("uses Supplier B when Supplier A fails", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => {
        throw new Error("Supplier A unavailable");
      },
      fetchSupplierB: async () => [hotelB]
    });

    expect(result).toEqual({ status: "ok", hotel: { ...hotelB, supplier: "B" } });
  });

  // Scenario: both fail -> error.
  it("fails when both suppliers fail", async () => {
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowsPath: require.resolve("../src/workflows"),
      activities: {
        fetchSupplierA: async () => {
          throw new Error("Supplier A unavailable");
        },
        fetchSupplierB: async () => {
          throw new Error("Supplier B unavailable");
        }
      } satisfies SupplierActivities
    });

    await expect(
      worker.runUntil(() =>
        testEnv.client.workflow.execute(searchHotels, {
          args: [searchInput],
          taskQueue,
          workflowId: `search-hotels-test-${randomUUID()}`
        })
      )
    ).rejects.toMatchObject({
      cause: { message: "Both suppliers failed" }
    });
  });

  // Scenario: one empty.
  it("uses Supplier B when Supplier A returns no hotels", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => [],
      fetchSupplierB: async () => [hotelB]
    });

    expect(result).toEqual({ status: "ok", hotel: { ...hotelB, supplier: "B" } });
  });

  // Scenario: both empty -> no_hotels.
  it("returns no_hotels when both suppliers return no hotels", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => [],
      fetchSupplierB: async () => []
    });

    expect(result).toEqual({ status: "no_hotels" });
  });

  // Scenario: one supplier slower than 5s -> timeout and use the other result.
  it("uses the other supplier when one activity exceeds five seconds", async () => {
    const result = await runSearch({
      fetchSupplierA: async () => {
        await testEnv.sleep("6s");
        return [{ ...hotelA, price: 50 }];
      },
      fetchSupplierB: async () => [hotelB]
    });

    expect(result).toEqual({ status: "ok", hotel: { ...hotelB, supplier: "B" } });
  });

  // Scenario: A fails twice then succeeds.
  it("retries Supplier A twice and uses its successful third attempt", async () => {
    let attempts = 0;
    const result = await runSearch({
      fetchSupplierA: async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error("Temporary Supplier A failure");
        }
        return [hotelA];
      },
      fetchSupplierB: async () => [hotelB]
    });

    expect(attempts).toBe(3);
    expect(result).toEqual({ status: "ok", hotel: { ...hotelA, supplier: "A" } });
  });

  // Scenario: user cancels mid-way.
  it("ends as cancelled when the workflow is cancelled while activities are running", async () => {
    const aStarted = createDeferred();
    const bStarted = createDeferred();
    const releaseActivities: Array<() => void> = [];
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowsPath: require.resolve("../src/workflows"),
      activities: {
        fetchSupplierA: async () => {
          aStarted.resolve();
          return new Promise<SupplierHotel[]>((resolve) => {
            releaseActivities.push(() => resolve([hotelA]));
          });
        },
        fetchSupplierB: async () => {
          bStarted.resolve();
          return new Promise<SupplierHotel[]>((resolve) => {
            releaseActivities.push(() => resolve([hotelB]));
          });
        }
      } satisfies SupplierActivities
    });

    const cancellationError = await worker.runUntil(async () => {
      const handle = await testEnv.client.workflow.start(searchHotels, {
        args: [searchInput],
        taskQueue,
        workflowId: `search-hotels-test-${randomUUID()}`
      });

      await Promise.all([aStarted.promise, bStarted.promise]);
      await handle.cancel();
      await testEnv.sleep("100ms");
      releaseActivities.forEach((release) => release());

      try {
        await handle.result();
        return null;
      } catch (error) {
        return error;
      }
    });

    expect(cancellationError).toMatchObject({
      cause: { name: "CancelledFailure" }
    });
  });
});
