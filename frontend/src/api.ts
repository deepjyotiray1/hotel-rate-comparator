import type { BestHotel, SearchInput, SearchResult, SupplierHotel } from "./types";

export type DemoSupplierMode = "ok" | "empty" | "null" | "timeout" | "error";

export interface DemoSupplierConfig {
  mode: DemoSupplierMode;
  price: number;
}

export interface DemoSearchConfig {
  supplierA: DemoSupplierConfig;
  supplierB: DemoSupplierConfig;
}

const waitForDemoTimeout = (supplier: "A" | "B", signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    const onAbort = () => {
      clearTimeout(timeoutId);
      reject(signal.reason);
    };
    const timeoutId = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      reject(new Error(`Supplier ${supplier} timed out after five seconds.`));
    }, 5000);

    signal.addEventListener("abort", onAbort, { once: true });
  });

const simulateSupplier = async (
  city: string,
  supplier: "A" | "B",
  config: DemoSupplierConfig,
  signal: AbortSignal
): Promise<SupplierHotel[]> => {
  if (config.mode === "empty") {
    return [];
  }

  if (config.mode === "null") {
    throw new Error(`Supplier ${supplier} returned a null response.`);
  }

  if (config.mode === "error") {
    throw new Error(`Supplier ${supplier} failed.`);
  }

  if (config.mode === "timeout") {
    return waitForDemoTimeout(supplier, signal);
  }

  const citySlug = city.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const name = supplier === "A" ? `${city} Plaza Hotel` : `${city} Garden Inn`;

  return [
    {
      hotelId: `demo-${supplier.toLowerCase()}-${citySlug}`,
      name,
      price: config.price
    }
  ];
};

export const searchHotelsDemo = async (
  input: SearchInput,
  config: DemoSearchConfig,
  signal: AbortSignal
): Promise<SearchResult> => {
  const [aResult, bResult] = await Promise.allSettled([
    simulateSupplier(input.city, "A", config.supplierA, signal),
    simulateSupplier(input.city, "B", config.supplierB, signal)
  ]);

  if (signal.aborted) {
    throw signal.reason;
  }

  if (aResult.status === "rejected" && bResult.status === "rejected") {
    throw new Error("Both suppliers failed.");
  }

  const aHotels = aResult.status === "fulfilled" ? aResult.value : [];
  const bHotels = bResult.status === "fulfilled" ? bResult.value : [];
  let best: BestHotel | null = null;

  for (const [supplier, hotels] of [
    ["A", aHotels],
    ["B", bHotels]
  ] as const) {
    for (const hotel of hotels) {
      if (best === null || hotel.price < best.price) {
        best = { ...hotel, supplier };
      }
    }
  }

  return best === null ? { status: "no_hotels" } : { status: "ok", hotel: best };
};
