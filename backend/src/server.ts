import { randomUUID } from "node:crypto";
import cors from "cors";
import express, { type RequestHandler } from "express";
import { ApplicationFailure, CancelledFailure } from "@temporalio/common";
import { Client, Connection } from "@temporalio/client";
import type { SearchInput, SearchResult } from "./types";
import { searchHotels } from "./workflows/searchHotels";

const port = 4000;
const taskQueue = "hotel-search";

interface SearchWorkflowHandle {
  result(): Promise<SearchResult>;
}

export interface SearchWorkflowClient {
  startWorkflow(input: SearchInput, workflowId: string): Promise<SearchWorkflowHandle>;
  getWorkflowHandle(workflowId: string): {
    cancel(): Promise<unknown>;
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseSearchInput = (body: unknown): SearchInput | null => {
  if (!isRecord(body)) {
    return null;
  }

  const { city, checkIn, checkOut } = body;

  if (
    typeof city !== "string" ||
    city.trim().length === 0 ||
    typeof checkIn !== "string" ||
    typeof checkOut !== "string"
  ) {
    return null;
  }

  const checkInTime = Date.parse(checkIn);
  const checkOutTime = Date.parse(checkOut);

  if (
    !Number.isFinite(checkInTime) ||
    !Number.isFinite(checkOutTime) ||
    checkOutTime <= checkInTime
  ) {
    return null;
  }

  return { city: city.trim(), checkIn, checkOut };
};

const hasErrorCause = (error: unknown, matches: (cause: Error) => boolean): boolean => {
  let cause = error;

  while (cause instanceof Error) {
    if (matches(cause)) {
      return true;
    }

    cause = cause.cause;
  }

  return false;
};

const isCancelledWorkflow = (error: unknown): boolean =>
  hasErrorCause(error, (cause) => cause instanceof CancelledFailure);

const isBothSuppliersFailure = (error: unknown): boolean =>
  hasErrorCause(
    error,
    (cause) =>
      cause instanceof ApplicationFailure && cause.message === "Both suppliers failed"
  );

export const createApp = (workflowClient: SearchWorkflowClient): express.Express => {
  const app = express();

  app.use(cors({ origin: "http://localhost:3000" }));
  app.use(express.json());

  const searchHandler: RequestHandler<Record<string, string>, unknown, unknown> = async (
    req,
    res
  ) => {
    const input = parseSearchInput(req.body);

    if (!input) {
      res.status(400).json({
        error: "Provide city, checkIn, and checkOut, with checkOut after checkIn"
      });
      return;
    }

    const workflowId = `search-${randomUUID()}`;

    try {
      const handle = await workflowClient.startWorkflow(input, workflowId);
      const result = await handle.result();
      res.json(result);
    } catch (error) {
      if (isCancelledWorkflow(error)) {
        res.status(409).json({ status: "cancelled" });
        return;
      }

      if (isBothSuppliersFailure(error)) {
        res.status(502).json({ error: "Both suppliers failed" });
        return;
      }

      console.error("Search workflow failed", error);
      res.status(500).json({ error: "Search workflow failed" });
    }
  };

  const cancelHandler: RequestHandler<{ workflowId: string }, unknown, unknown> = async (
    req,
    res
  ) => {
    try {
      await workflowClient.getWorkflowHandle(req.params.workflowId).cancel();
      res.status(202).json({ status: "cancellation_requested" });
    } catch (error) {
      console.error("Workflow cancellation failed", error);
      res.status(500).json({ error: "Failed to cancel workflow" });
    }
  };

  app.post("/api/search-hotels", searchHandler);
  app.post("/api/search-hotels/:workflowId/cancel", cancelHandler);

  return app;
};

const createTemporalWorkflowClient = (client: Client): SearchWorkflowClient => ({
  startWorkflow: (input, workflowId) =>
    client.workflow.start(searchHotels, {
      args: [input],
      taskQueue,
      workflowId
    }),
  getWorkflowHandle: (workflowId) => client.workflow.getHandle(workflowId)
});

const startServer = async (): Promise<void> => {
  const connection = await Connection.connect();
  const client = new Client({ connection });
  const app = createApp(createTemporalWorkflowClient(client));
  const server = app.listen(port, () => {
    console.log(`Search API listening on port ${port}`);
  });

  server.on("error", (error: Error) => {
    console.error("Search API server failed", error);
    process.exitCode = 1;
  });
};

if (require.main === module) {
  void startServer().catch((error: unknown) => {
    console.error("Failed to start search API", error);
    process.exitCode = 1;
  });
}
