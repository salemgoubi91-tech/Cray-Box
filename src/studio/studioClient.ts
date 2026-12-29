import type { GameListing } from '../shared/hubSchemas';
import type {
  CreateStudioPlaceRequest,
  PublishPlaceRequest,
  PublishedVersion,
  SaveDraftRequest,
  StudioPlaceBundle,
  StudioPlaceMeta,
} from '../shared/studioSchemas';

export interface PublishPlaceApiResult {
  version: PublishedVersion;
  listing: GameListing;
  strippedKeys: string[];
}

async function readJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `خطأ من الخادم (${res.status})`);
  }
  return data;
}

export async function listMyStudioPlaces(ownerId: string): Promise<StudioPlaceMeta[]> {
  const url = `/api/studio/places?ownerId=${encodeURIComponent(ownerId)}`;
  const res = await fetch(url);
  const data = await readJsonOrThrow<{ places: StudioPlaceMeta[] }>(res);
  return data.places;
}

export async function createStudioPlace(
  req: CreateStudioPlaceRequest,
): Promise<StudioPlaceBundle> {
  const res = await fetch('/api/studio/places', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  return readJsonOrThrow<StudioPlaceBundle>(res);
}

export async function fetchStudioPlaceBundle(
  placeId: string,
  ownerId: string,
): Promise<StudioPlaceBundle> {
  const url = `/api/studio/places/${encodeURIComponent(placeId)}?ownerId=${encodeURIComponent(ownerId)}`;
  const res = await fetch(url);
  return readJsonOrThrow<StudioPlaceBundle>(res);
}

export async function saveStudioDraft(
  placeId: string,
  req: SaveDraftRequest,
): Promise<StudioPlaceBundle> {
  const res = await fetch(`/api/studio/places/${encodeURIComponent(placeId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  return readJsonOrThrow<StudioPlaceBundle>(res);
}

export async function publishStudioPlace(
  placeId: string,
  req: PublishPlaceRequest,
): Promise<PublishPlaceApiResult> {
  const res = await fetch(`/api/studio/places/${encodeURIComponent(placeId)}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  return readJsonOrThrow<PublishPlaceApiResult>(res);
}

export async function fetchPlaceVersions(
  placeId: string,
  ownerId: string,
): Promise<PublishedVersion[]> {
  const url = `/api/studio/places/${encodeURIComponent(placeId)}/versions?ownerId=${encodeURIComponent(ownerId)}`;
  const res = await fetch(url);
  const data = await readJsonOrThrow<{ versions: PublishedVersion[] }>(res);
  return data.versions;
}

export async function runStudioScriptOnServer(
  placeId: string,
  req: {
    ownerId: string;
    scriptName: string;
    source: string;
    rawDocument?: unknown;
  },
): Promise<import('../script-vm/types').SandboxExecResult> {
  const res = await fetch(`/api/studio/places/${encodeURIComponent(placeId)}/run-script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  return readJsonOrThrow<import('../script-vm/types').SandboxExecResult>(res);
}
