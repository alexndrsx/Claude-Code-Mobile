import type { Valuation, Vehicle } from "../types";

/**
 * Price provider abstraction. The UI and store only talk to this interface,
 * so automated sources (marketplace APIs, auction data, collector databases)
 * can be added later without touching screens. No scraping hacks belong here.
 */

export interface PriceEstimate {
  value: number;
  currency: string;
  source: string;
  recordedAt: string;
}

export interface RecentSale {
  title: string;
  price: number;
  currency: string;
  soldAt: string;
  url?: string;
}

export interface Listing {
  title: string;
  price: number;
  currency: string;
  url?: string;
}

export interface PriceProvider {
  readonly id: string;
  readonly label: string;
  /** Latest known value for a vehicle, or null if unknown. */
  getCurrentValue(vehicle: Vehicle): Promise<PriceEstimate | null>;
  /** Recent comparable sales, if the source supports it. */
  getRecentSales(vehicle: Vehicle): Promise<RecentSale[]>;
  /** Live listings matching a query, if the source supports it. */
  searchListings(query: string): Promise<Listing[]>;
}

/**
 * v1 provider: values are whatever the user recorded by hand. It reads from
 * the valuation history the store maintains.
 */
export class ManualPriceProvider implements PriceProvider {
  readonly id = "manual";
  readonly label = "Manual valuations";

  constructor(private readonly getValuations: (vehicleId: string) => Valuation[]) {}

  async getCurrentValue(vehicle: Vehicle): Promise<PriceEstimate | null> {
    const history = this.getValuations(vehicle.id).sort((a, b) =>
      a.recorded_at.localeCompare(b.recorded_at),
    );
    const latest = history[history.length - 1];
    if (!latest) return null;
    return {
      value: latest.value,
      currency: latest.currency,
      source: this.id,
      recordedAt: latest.recorded_at,
    };
  }

  async getRecentSales(): Promise<RecentSale[]> {
    return [];
  }

  async searchListings(): Promise<Listing[]> {
    return [];
  }
}
