import crypto from 'node:crypto';
import type { GameGenre, GameListing } from '../src/shared/hubSchemas.ts';
import type { PlaceDocument } from '../src/scene-format/schema.ts';
import {
  buildSlugFromTitle,
  createStarterStudioPlace,
  sanitizeAndStripPlaceDocument,
  type CreateStudioPlaceRequest,
  type PublishPlaceRequest,
  type PublishedVersion,
  type SaveDraftRequest,
  type StudioPlaceBundle,
  type StudioPlaceMeta,
} from '../src/shared/studioSchemas.ts';
import type { HubRegistry } from './hubPlaces.ts';

const GENRE_LABELS_AR: Record<GameGenre, string> = {
  hangout: 'تجمع اجتماعي',
  obby: 'باركور وأوبي',
  showcase: 'استكشاف وعرض',
  arena: 'حلبة تفاعلية',
};

export class StudioError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'StudioError';
  }
}

interface StoredPlaceRecord {
  meta: StudioPlaceMeta;
  draft: PlaceDocument;
  versions: PublishedVersion[];
  versionPayloads: Map<number, string>;
}

export interface PublishPlaceResult {
  version: PublishedVersion;
  listing: GameListing;
  strippedKeys: string[];
}

export interface IStudioStore {
  listPlacesByOwner(ownerId: string): StudioPlaceMeta[];
  createPlace(req: CreateStudioPlaceRequest): StudioPlaceBundle;
  getBundle(placeId: string, requesterId: string): StudioPlaceBundle;
  saveDraft(placeId: string, req: SaveDraftRequest): StudioPlaceBundle;
  publishPlace(placeId: string, req: PublishPlaceRequest): PublishPlaceResult;
  listVersions(placeId: string, requesterId: string): PublishedVersion[];
  getPublishedVersionPayload(placeId: string, versionNumber: number): string | null;
}

function clone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export class InMemoryStudioStore implements IStudioStore {
  private readonly places = new Map<string, StoredPlaceRecord>();
  private placeSeq = 1;

  constructor(private readonly hubRegistry: HubRegistry) {}

  public listPlacesByOwner(ownerId: string): StudioPlaceMeta[] {
    const list: StudioPlaceMeta[] = [];
    for (const rec of this.places.values()) {
      if (rec.meta.ownerId === ownerId) {
        list.push(clone(rec.meta));
      }
    }
    return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  public createPlace(req: CreateStudioPlaceRequest): StudioPlaceBundle {
    const now = Date.now();
    const seqHex = this.placeSeq.toString(16).padStart(8, '0');
    this.placeSeq += 1;

    const shortRand = crypto.randomBytes(3).toString('hex');
    const placeId = `place_${shortRand}_${seqHex.slice(-4)}`;
    const titleEn = req.titleEn?.trim() || `Creator Place ${this.placeSeq - 1}`;
    const descriptionAr =
      req.descriptionAr?.trim() || 'عالم ثلاثي الأبعاد جديد من إنشاء استوديو Cray Box.';
    let slug = buildSlugFromTitle(titleEn, shortRand);
    while (this.hubRegistry.hasGame(slug)) {
      slug = buildSlugFromTitle(titleEn, crypto.randomBytes(3).toString('hex'));
    }

    const starter = createStarterStudioPlace(seqHex, titleEn, descriptionAr);
    const meta: StudioPlaceMeta = {
      placeId,
      slug,
      titleAr: req.titleAr.trim(),
      titleEn,
      descriptionAr,
      genre: req.genre,
      maxPlayers: req.maxPlayers,
      visibility: req.visibility,
      accentHex: req.accentHex,
      ownerId: req.ownerId,
      ownerName: req.ownerName.trim(),
      latestVersionNumber: 0,
      latestVersionLabel: null,
      publishedGameId: null,
      createdAtMs: now,
      updatedAtMs: now,
    };

    const record: StoredPlaceRecord = {
      meta,
      draft: starter,
      versions: [],
      versionPayloads: new Map(),
    };
    this.places.set(placeId, record);

    return {
      meta: clone(record.meta),
      draft: clone(record.draft),
      versions: [],
    };
  }

  public getBundle(placeId: string, requesterId: string): StudioPlaceBundle {
    const rec = this.requireOwnedRecord(placeId, requesterId);
    return {
      meta: clone(rec.meta),
      draft: clone(rec.draft),
      versions: clone(rec.versions),
    };
  }

  public saveDraft(placeId: string, req: SaveDraftRequest): StudioPlaceBundle {
    const rec = this.requireOwnedRecord(placeId, req.ownerId);
    const sanitized = sanitizeAndStripPlaceDocument(req.rawDocument);
    if (!sanitized.ok) {
      throw new StudioError(sanitized.error, 400, sanitized.code);
    }

    const now = Date.now();
    rec.draft = sanitized.doc;
    if (req.titleAr !== undefined) rec.meta.titleAr = req.titleAr;
    if (req.titleEn !== undefined) rec.meta.titleEn = req.titleEn;
    if (req.descriptionAr !== undefined) rec.meta.descriptionAr = req.descriptionAr;
    if (req.genre !== undefined) rec.meta.genre = req.genre;
    if (req.maxPlayers !== undefined) rec.meta.maxPlayers = req.maxPlayers;
    if (req.visibility !== undefined) rec.meta.visibility = req.visibility;
    if (req.accentHex !== undefined) rec.meta.accentHex = req.accentHex;
    rec.meta.updatedAtMs = now;

    return {
      meta: clone(rec.meta),
      draft: clone(rec.draft),
      versions: clone(rec.versions),
    };
  }

  public publishPlace(placeId: string, req: PublishPlaceRequest): PublishPlaceResult {
    const rec = this.requireOwnedRecord(placeId, req.ownerId);
    const sanitized = sanitizeAndStripPlaceDocument(req.rawDocument);
    if (!sanitized.ok) {
      throw new StudioError(sanitized.error, 400, sanitized.code);
    }

    const nextNumber = rec.meta.latestVersionNumber + 1;
    const versionLabel = `v${nextNumber}.0.0`;
    const sha256 = crypto.createHash('sha256').update(sanitized.canonicalJson, 'utf8').digest('hex');
    const now = Date.now();

    const version: PublishedVersion = {
      versionNumber: nextNumber,
      versionLabel,
      sha256,
      nodeCount: sanitized.nodeCount,
      partCount: sanitized.partCount,
      scriptCount: sanitized.scriptCount,
      strippedPropertiesCount: sanitized.strippedCount,
      changelogAr: req.changelogAr.trim() || `الإصدار ${versionLabel}`,
      publishedBy: req.ownerId,
      publishedAtMs: now,
    };

    // Immutable snapshot stored separately from mutable draft
    rec.versionPayloads.set(nextNumber, sanitized.canonicalJson);
    rec.versions.unshift(version);

    rec.draft = clone(sanitized.doc);
    rec.meta.latestVersionNumber = nextNumber;
    rec.meta.latestVersionLabel = versionLabel;
    rec.meta.publishedGameId = rec.meta.slug;
    if (req.visibility !== undefined) {
      rec.meta.visibility = req.visibility;
    }
    rec.meta.updatedAtMs = now;

    const listing: GameListing = {
      id: rec.meta.slug,
      titleAr: rec.meta.titleAr,
      titleEn: rec.meta.titleEn,
      descriptionAr: rec.meta.descriptionAr,
      genre: rec.meta.genre,
      genreLabelAr: GENRE_LABELS_AR[rec.meta.genre],
      creatorId: rec.meta.ownerId,
      creatorName: rec.meta.ownerName,
      maxPlayers: rec.meta.maxPlayers,
      visibility: rec.meta.visibility,
      visitCount: 0,
      activePlayers: 0,
      version: versionLabel,
      thumbnailTheme: 'studio',
      accentHex: rec.meta.accentHex,
      gamePassIds: [],
      tags: ['استوديو', 'studio', rec.meta.genre],
      updatedAtMs: now,
    };

    this.hubRegistry.upsertPublishedGame(listing, sanitized.canonicalJson);

    return {
      version: clone(version),
      listing: clone(listing),
      strippedKeys: sanitized.strippedKeys,
    };
  }

  public listVersions(placeId: string, requesterId: string): PublishedVersion[] {
    const rec = this.requireOwnedRecord(placeId, requesterId);
    return clone(rec.versions);
  }

  public getPublishedVersionPayload(placeId: string, versionNumber: number): string | null {
    return this.places.get(placeId)?.versionPayloads.get(versionNumber) ?? null;
  }

  private requireOwnedRecord(placeId: string, requesterId: string): StoredPlaceRecord {
    const rec = this.places.get(placeId);
    if (!rec) {
      throw new StudioError('المكان غير موجود في الاستوديو.', 404, 'PLACE_NOT_FOUND');
    }
    if (rec.meta.ownerId !== requesterId) {
      throw new StudioError('فقط مالك المكان يملك صلاحية التعديل أو النشر.', 403, 'NOT_OWNER');
    }
    return rec;
  }
}
