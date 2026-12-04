import { describe, expect, it } from "@jest/globals";
import { ApplicationFailure, CancelledFailure } from "@temporalio/common";
import request from "supertest";
import { createApp, type SearchWorkflowClient } from "../src/server";
import type { SearchInput, SearchResult } from "../src/types";

const validInput: SearchInput = {
  city: "Boston",
  checkIn: "2026-12-10",
  checkOut: "2026-12-12"
};

const createWorkflowClient = (result: () => Promise<SearchResult>) => {
  const calls: {
    started: { input: SearchInput; workflowId: string } | null;
    cancelledWorkflowId: string | null;
  } = {
    started: null,
    cancelledWorkflowId: null
  };

  const client: SearchWorkflowClient = {
    startWorkflow: async (input, workflowId) => {
      calls.started = { input, workflowId };
      return { result };
    },
    getWorkflowHandle: (workflowId) => ({
      cancel: async () => {
        calls.cancelledWorkflowId = workflowId;
      }
    })
  };

  return { client, calls };
};

describe("search API", () => {
  it("validates that checkOut is after checkIn before starting a workflow", async () => {
    const { client, calls } = createWorkflowClient(async () => ({ status: "no_hotels" }));
    const app = createApp(client);

    await request(app)
      .post("/api/search-hotels")
      .send({ ...validInput, checkOut: validInput.checkIn })
      .expect(400);

    expect(calls.started).toBeNull();
  });

  it("starts a workflow and returns its result", async () => {
    const result: SearchResult = {
      status: "ok",
      hotel: {
        hotelId: "a1",
        name: "Boston Plaza Hotel",
        price: 120,
        supplier: "A"
      }
    };
    const { client, calls } = createWorkflowClient(async () => result);
    const app = createApp(client);

    await request(app).post("/api/search-hotels").send(validInput).expect(200, result);

    expect(calls.started?.input).toEqual(validInput);
    expect(calls.started?.workflowId).toMatch(/^search-[0-9a-f-]{36}$/);
  });

  it("maps both supplier failures to HTTP 502", async () => {
    const { client } = createWorkflowClient(async () => {
      throw ApplicationFailure.nonRetryable("Both suppliers failed");
    });

    await request(createApp(client))
      .post("/api/search-hotels")
      .send(validInput)
      .expect(502, { error: "Both suppliers failed" });
  });

  it("maps workflow cancellation to HTTP 409", async () => {
    const { client } = createWorkflowClient(async () => {
      throw new CancelledFailure("Workflow canceled");
    });

    await request(createApp(client))
      .post("/api/search-hotels")
      .send(validInput)
      .expect(409, { status: "cancelled" });
  });

  it("requests cancellation for the requested workflow", async () => {
    const { client, calls } = createWorkflowClient(async () => ({ status: "no_hotels" }));

    await request(createApp(client))
      .post("/api/search-hotels/search-123/cancel")
      .expect(202, { status: "cancellation_requested" });

    expect(calls.cancelledWorkflowId).toBe("search-123");
  });

  it("enables CORS for the frontend origin", async () => {
    const { client } = createWorkflowClient(async () => ({ status: "no_hotels" }));

    await request(createApp(client))
      .options("/api/search-hotels")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "POST")
      .expect("Access-Control-Allow-Origin", "http://localhost:3000");
  });
});
