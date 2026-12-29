import placeJson from './place.json';
import { DataModel } from './datamodel';
import { deserializePlace } from './serializer';

export function loadSamplePlace(): DataModel {
  return deserializePlace(JSON.stringify(placeJson));
}

export function getSamplePlaceRawJson(): string {
  return JSON.stringify(placeJson, null, 2);
}
