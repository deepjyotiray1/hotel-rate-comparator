import { Worker } from "@temporalio/worker";
import { activities } from "./activities";

const runWorker = async (): Promise<void> => {
  const worker = await Worker.create({
    workflowsPath: require.resolve("./workflows"),
    activities,
    taskQueue: "hotel-search"
  });

  await worker.run();
};

void runWorker().catch((err: unknown) => {
  console.error("Temporal worker failed", err);
  process.exitCode = 1;
});
