import { DataModel, SceneFormatError } from './datamodel';
import { PlaceDocumentSchema } from './schema';

export function serializePlace(model: DataModel, pretty = true): string {
  const doc = model.toDocument();
  return JSON.stringify(doc, null, pretty ? 2 : undefined);
}

export function deserializePlace(json: string): DataModel {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Malformed JSON';
    throw new SceneFormatError(`Failed to parse place JSON: ${reason}`, 'INVALID_JSON');
  }

  const parsed = PlaceDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue ? firstIssue.path.join('.') : 'root';
    const message = firstIssue ? firstIssue.message : 'Schema mismatch';
    throw new SceneFormatError(`Place validation failed at "${path}": ${message}`, 'SCHEMA_VALIDATION');
  }

  return DataModel.fromDocument(parsed.data);
}
