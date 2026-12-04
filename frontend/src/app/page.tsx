"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  searchHotelsDemo,
  type DemoSearchConfig,
  type DemoSupplierMode
} from "../api";
import type { SearchResult } from "../types";

const demoScenarios = [
  { value: "a-cheaper", label: "Supplier A cheaper" },
  { value: "b-cheaper", label: "Supplier B cheaper" },
  { value: "tie", label: "Same price (Supplier A wins)" },
  { value: "a-empty", label: "Supplier A has no hotels" },
  { value: "both-empty", label: "Both have no hotels" },
  { value: "a-null", label: "Supplier A returns null" },
  { value: "a-timeout", label: "Supplier A times out" },
  { value: "both-fail", label: "Both suppliers fail" }
] as const;

type DemoScenario = (typeof demoScenarios)[number]["value"];

const scenarioConfigs: Record<DemoScenario, DemoSearchConfig> = {
  "a-cheaper": {
    supplierA: { mode: "ok", price: 90 },
    supplierB: { mode: "ok", price: 110 }
  },
  "b-cheaper": {
    supplierA: { mode: "ok", price: 110 },
    supplierB: { mode: "ok", price: 90 }
  },
  tie: {
    supplierA: { mode: "ok", price: 90 },
    supplierB: { mode: "ok", price: 90 }
  },
  "a-empty": {
    supplierA: { mode: "empty", price: 90 },
    supplierB: { mode: "ok", price: 110 }
  },
  "both-empty": {
    supplierA: { mode: "empty", price: 90 },
    supplierB: { mode: "empty", price: 110 }
  },
  "a-null": {
    supplierA: { mode: "null", price: 90 },
    supplierB: { mode: "ok", price: 110 }
  },
  "a-timeout": {
    supplierA: { mode: "timeout", price: 90 },
    supplierB: { mode: "ok", price: 110 }
  },
  "both-fail": {
    supplierA: { mode: "error", price: 90 },
    supplierB: { mode: "error", price: 110 }
  }
};

const demoModes: Array<{ value: DemoSupplierMode; label: string }> = [
  { value: "ok", label: "Offer available" },
  { value: "empty", label: "No hotels (empty list)" },
  { value: "null", label: "Null response (failure)" },
  { value: "timeout", label: "Timeout (5 seconds)" },
  { value: "error", label: "Supplier error" }
];

const isDemoSupplierMode = (value: string): value is DemoSupplierMode =>
  demoModes.some((mode) => mode.value === value);

export default function Home() {
  const [city, setCity] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [demoScenario, setDemoScenario] = useState<DemoScenario | "custom">("a-cheaper");
  const [supplierAPrice, setSupplierAPrice] = useState("90");
  const [supplierBPrice, setSupplierBPrice] = useState("110");
  const [supplierAMode, setSupplierAMode] = useState<DemoSupplierMode>("ok");
  const [supplierBMode, setSupplierBMode] = useState<DemoSupplierMode>("ok");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const applyScenario = (scenario: DemoScenario) => {
    const config = scenarioConfigs[scenario];
    setDemoScenario(scenario);
    setSupplierAPrice(String(config.supplierA.price));
    setSupplierBPrice(String(config.supplierB.price));
    setSupplierAMode(config.supplierA.mode);
    setSupplierBMode(config.supplierB.mode);
  };

  const markScenarioCustom = () => setDemoScenario("custom");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setResult(null);

    const checkInTime = Date.parse(checkIn);
    const checkOutTime = Date.parse(checkOut);

    if (!city.trim()) {
      setError("Enter a city to search.");
      return;
    }

    if (
      !checkIn ||
      !checkOut ||
      !Number.isFinite(checkInTime) ||
      !Number.isFinite(checkOutTime)
    ) {
      setError("Enter valid check-in and check-out dates.");
      return;
    }

    if (checkOutTime <= checkInTime) {
      setError("Check-out must be after check-in.");
      return;
    }

    const supplierAPriceValue = Number(supplierAPrice);
    const supplierBPriceValue = Number(supplierBPrice);

    if (
      !supplierAPrice.trim() ||
      !supplierBPrice.trim() ||
      !Number.isFinite(supplierAPriceValue) ||
      !Number.isFinite(supplierBPriceValue) ||
      supplierAPriceValue < 0 ||
      supplierBPriceValue < 0
    ) {
      setError("Enter valid non-negative prices for both demo suppliers.");
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);

    try {
      const input = { city: city.trim(), checkIn, checkOut };
      const searchResult = await searchHotelsDemo(
        input,
        {
          supplierA: { mode: supplierAMode, price: supplierAPriceValue },
          supplierB: { mode: supplierBMode, price: supplierBPriceValue }
        },
        controller.signal
      );
      setResult(searchResult);
    } catch (requestError) {
      if (controller.signal.aborted) {
        return;
      }

      setError(
        requestError instanceof Error
          ? requestError.message
          : "The hotel search could not be completed."
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
    setError("Search cancelled.");
  };

  return (
    <main className="page">
      <section className="search-panel" aria-labelledby="page-title">
        <h1 id="page-title">Hotel Rate Comparator</h1>
        <p>Find the best available hotel rate for your trip.</p>

        <form className="search-form" onSubmit={handleSubmit}>
          <label>
            City
            <input
              autoComplete="address-level2"
              name="city"
              onChange={(event) => setCity(event.target.value)}
              placeholder="e.g. Boston"
              required
              value={city}
            />
          </label>

          <label>
            Check-in
            <input
              name="checkIn"
              onChange={(event) => setCheckIn(event.target.value)}
              required
              type="date"
              value={checkIn}
            />
          </label>

          <label>
            Check-out
            <input
              name="checkOut"
              min={checkIn || undefined}
              onChange={(event) => setCheckOut(event.target.value)}
              required
              type="date"
              value={checkOut}
            />
          </label>

          <fieldset className="demo-controls">
            <legend>Demo scenarios</legend>
            <label>
              Quick scenario
              <select
                onChange={(event) => {
                  if (event.target.value === "custom") {
                    setDemoScenario("custom");
                    return;
                  }

                  const scenario = demoScenarios.find(
                    (option) => option.value === event.target.value
                  );
                  if (scenario) {
                    applyScenario(scenario.value);
                  }
                }}
                value={demoScenario}
              >
                {demoScenarios.map((scenario) => (
                  <option key={scenario.value} value={scenario.value}>
                    {scenario.label}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </label>

            <div className="supplier-controls">
              <div>
                <h2>Supplier A</h2>
                <label>
                  Sample price
                  <input
                    min="0"
                    onChange={(event) => {
                      setSupplierAPrice(event.target.value);
                      markScenarioCustom();
                    }}
                    required
                    step="0.01"
                    type="number"
                    value={supplierAPrice}
                  />
                </label>
                <label>
                  Response
                  <select
                    onChange={(event) => {
                      const mode = event.target.value;
                      if (isDemoSupplierMode(mode)) {
                        setSupplierAMode(mode);
                        markScenarioCustom();
                      }
                    }}
                    value={supplierAMode}
                  >
                    {demoModes.map((mode) => (
                      <option key={mode.value} value={mode.value}>
                        {mode.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <h2>Supplier B</h2>
                <label>
                  Sample price
                  <input
                    min="0"
                    onChange={(event) => {
                      setSupplierBPrice(event.target.value);
                      markScenarioCustom();
                    }}
                    required
                    step="0.01"
                    type="number"
                    value={supplierBPrice}
                  />
                </label>
                <label>
                  Response
                  <select
                    onChange={(event) => {
                      const mode = event.target.value;
                      if (isDemoSupplierMode(mode)) {
                        setSupplierBMode(mode);
                        markScenarioCustom();
                      }
                    }}
                    value={supplierBMode}
                  >
                    {demoModes.map((mode) => (
                      <option key={mode.value} value={mode.value}>
                        {mode.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <p className="demo-note">Demo mode runs locally and does not call the backend.</p>
          </fieldset>

          <div className="form-actions">
            <button disabled={isLoading} type="submit">
              {isLoading ? "Searching..." : "Run demo search"}
            </button>
            {isLoading && (
              <button className="cancel-button" onClick={handleCancel} type="button">
                Cancel
              </button>
            )}
          </div>
        </form>

        {isLoading && (
          <p aria-live="polite" className="status-message">
            Searching suppliers...
          </p>
        )}
        {error && (
          <p aria-live="assertive" className="error-message" role="alert">
            {error}
          </p>
        )}
        {result?.status === "no_hotels" && (
          <p aria-live="polite" className="result-message">
            No hotels found
          </p>
        )}
        {result?.status === "ok" && (
          <section aria-label="Best hotel" className="result-card">
            <h2>{result.hotel.name}</h2>
            <p>Price: {result.hotel.price}</p>
            <p>Supplier {result.hotel.supplier}</p>
          </section>
        )}
      </section>
    </main>
  );
}
