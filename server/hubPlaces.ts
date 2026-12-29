import type { GameListing } from '../src/shared/hubSchemas.ts';

interface HubGameEntry {
  listing: GameListing;
  placeJson: string;
}

/**
 * In-memory Hub registry. Starts completely empty with zero bundled or demo maps.
 */
export class HubRegistry {
  private readonly entries = new Map<string, HubGameEntry>();

  public hasGame(gameId: string): boolean {
    return this.entries.has(gameId);
  }

  public getListing(gameId: string, livePlayerCount = 0): GameListing | null {
    const entry = this.entries.get(gameId);
    if (!entry) return null;
    return {
      ...entry.listing,
      activePlayers: livePlayerCount,
    };
  }

  public listListings(liveCountsByGame: Map<string, number>): GameListing[] {
    return Array.from(this.entries.values()).map((entry) => ({
      ...entry.listing,
      activePlayers: liveCountsByGame.get(entry.listing.id) ?? 0,
    }));
  }

  public getPlaceJson(gameId: string): string | null {
    return this.entries.get(gameId)?.placeJson ?? null;
  }

  public incrementVisit(gameId: string): number {
    const entry = this.entries.get(gameId);
    if (!entry) return 0;
    entry.listing.visitCount += 1;
    entry.listing.updatedAtMs = Date.now();
    return entry.listing.visitCount;
  }
}
