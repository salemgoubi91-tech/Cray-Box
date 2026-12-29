import {
  LightNode,
  PartNode,
  PlaceDocument,
  PlaceDocumentSchema,
  SceneNode,
  SpawnLocationNode,
} from './schema';

export class SceneFormatError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'INVALID_JSON'
      | 'SCHEMA_VALIDATION'
      | 'DUPLICATE_ID'
      | 'MISSING_ROOT'
      | 'INVALID_ROOT_PARENT'
      | 'ORPHAN_NODE'
      | 'CYCLE_DETECTED'
      | 'INVALID_PRIMARY_PART'
      | 'NODE_NOT_FOUND',
  ) {
    super(message);
    this.name = 'SceneFormatError';
  }
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class DataModel {
  public readonly id: string;
  public readonly schemaVersion: 1;
  public name: string;
  public description: string;
  public readonly rootId: string;
  public environment: PlaceDocument['environment'];

  private readonly nodesById: Map<string, SceneNode>;
  private readonly childrenByParent: Map<string, string[]>;

  private constructor(doc: PlaceDocument) {
    this.id = doc.id;
    this.schemaVersion = doc.schemaVersion;
    this.name = doc.name;
    this.description = doc.description;
    this.rootId = doc.rootId;
    this.environment = deepClone(doc.environment);
    this.nodesById = new Map();
    this.childrenByParent = new Map();

    for (const rawNode of doc.nodes) {
      if (this.nodesById.has(rawNode.id)) {
        throw new SceneFormatError(
          `Duplicate node UUID detected: ${rawNode.id}`,
          'DUPLICATE_ID',
        );
      }
      this.nodesById.set(rawNode.id, deepClone(rawNode));
      this.childrenByParent.set(rawNode.id, []);
    }

    const rootNode = this.nodesById.get(this.rootId);
    if (!rootNode) {
      throw new SceneFormatError(
        `Root node UUID not found in nodes list: ${this.rootId}`,
        'MISSING_ROOT',
      );
    }
    if (rootNode.parentId !== null) {
      throw new SceneFormatError(
        `Root node ${this.rootId} must have parentId === null`,
        'INVALID_ROOT_PARENT',
      );
    }

    for (const node of this.nodesById.values()) {
      if (node.id === this.rootId) {
        continue;
      }
      if (node.parentId === null || !this.nodesById.has(node.parentId)) {
        throw new SceneFormatError(
          `Node "${node.name}" (${node.id}) references missing parentId: ${String(node.parentId)}`,
          'ORPHAN_NODE',
        );
      }
      const list = this.childrenByParent.get(node.parentId);
      if (list) {
        list.push(node.id);
      }
    }

    for (const node of this.nodesById.values()) {
      if (node.className === 'Model' && node.primaryPartId !== null) {
        const primary = this.nodesById.get(node.primaryPartId);
        if (!primary || primary.className !== 'Part') {
          throw new SceneFormatError(
            `Model "${node.name}" primaryPartId (${node.primaryPartId}) must reference a Part`,
            'INVALID_PRIMARY_PART',
          );
        }
      }
    }

    this.assertAcyclic();
  }

  public static fromDocument(input: PlaceDocument): DataModel {
    const parsed = PlaceDocumentSchema.safeParse(input);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const path = firstIssue ? firstIssue.path.join('.') : 'root';
      const detail = firstIssue ? firstIssue.message : 'Schema validation failed';
      throw new SceneFormatError(
        `Invalid place document at "${path}": ${detail}`,
        'SCHEMA_VALIDATION',
      );
    }
    return new DataModel(parsed.data);
  }

  private assertAcyclic(): void {
    const visited = new Set<string>();
    const stack: string[] = [this.rootId];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) continue;
      if (visited.has(current)) {
        throw new SceneFormatError(
          `Cycle detected involving node ${current}`,
          'CYCLE_DETECTED',
        );
      }
      visited.add(current);
      const children = this.childrenByParent.get(current) ?? [];
      for (const childId of children) {
        stack.push(childId);
      }
    }

    if (visited.size !== this.nodesById.size) {
      for (const nodeId of this.nodesById.keys()) {
        if (!visited.has(nodeId)) {
          throw new SceneFormatError(
            `Disconnected cycle or unreachable node detected: ${nodeId}`,
            'CYCLE_DETECTED',
          );
        }
      }
    }
  }

  public get size(): number {
    return this.nodesById.size;
  }

  public getNode(id: string): SceneNode | undefined {
    return this.nodesById.get(id);
  }

  public getChildren(parentId: string): SceneNode[] {
    const ids = this.childrenByParent.get(parentId);
    if (!ids) return [];
    const out: SceneNode[] = [];
    for (const id of ids) {
      const node = this.nodesById.get(id);
      if (node) out.push(node);
    }
    return out;
  }

  public getDescendants(parentId: string): SceneNode[] {
    const out: SceneNode[] = [];
    const queue = [...(this.childrenByParent.get(parentId) ?? [])];
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id) continue;
      const node = this.nodesById.get(id);
      if (!node) continue;
      out.push(node);
      const children = this.childrenByParent.get(id);
      if (children) {
        queue.push(...children);
      }
    }
    return out;
  }

  public findFirstChild(parentId: string, name: string): SceneNode | undefined {
    return this.getChildren(parentId).find((child) => child.name === name);
  }

  public getParts(): PartNode[] {
    const out: PartNode[] = [];
    for (const node of this.nodesById.values()) {
      if (node.className === 'Part') out.push(node);
    }
    return out;
  }

  public getSpawnLocations(): SpawnLocationNode[] {
    const out: SpawnLocationNode[] = [];
    for (const node of this.nodesById.values()) {
      if (node.className === 'SpawnLocation') out.push(node);
    }
    return out;
  }

  public getLights(): LightNode[] {
    const out: LightNode[] = [];
    for (const node of this.nodesById.values()) {
      if (node.className === 'Light') out.push(node);
    }
    return out;
  }

  public addNode(node: SceneNode): void {
    if (this.nodesById.has(node.id)) {
      throw new SceneFormatError(`Duplicate node UUID: ${node.id}`, 'DUPLICATE_ID');
    }
    if (node.parentId === null || !this.nodesById.has(node.parentId)) {
      throw new SceneFormatError(
        `Parent node not found for "${node.name}": ${String(node.parentId)}`,
        'ORPHAN_NODE',
      );
    }
    this.nodesById.set(node.id, deepClone(node));
    this.childrenByParent.set(node.id, []);
    const list = this.childrenByParent.get(node.parentId);
    if (list) list.push(node.id);
  }

  public removeNode(id: string): void {
    if (id === this.rootId) {
      throw new SceneFormatError('Cannot remove root Workspace node', 'INVALID_ROOT_PARENT');
    }
    const node = this.nodesById.get(id);
    if (!node) {
      throw new SceneFormatError(`Node not found: ${id}`, 'NODE_NOT_FOUND');
    }
    const descendants = this.getDescendants(id);
    if (node.parentId) {
      const parentList = this.childrenByParent.get(node.parentId);
      if (parentList) {
        const idx = parentList.indexOf(id);
        if (idx >= 0) parentList.splice(idx, 1);
      }
    }
    for (const desc of descendants) {
      this.nodesById.delete(desc.id);
      this.childrenByParent.delete(desc.id);
    }
    this.nodesById.delete(id);
    this.childrenByParent.delete(id);
  }

  public reparentNode(id: string, newParentId: string): void {
    if (id === this.rootId) {
      throw new SceneFormatError('Cannot reparent root node', 'INVALID_ROOT_PARENT');
    }
    const node = this.nodesById.get(id);
    if (!node) {
      throw new SceneFormatError(`Node not found: ${id}`, 'NODE_NOT_FOUND');
    }
    if (!this.nodesById.has(newParentId)) {
      throw new SceneFormatError(`Target parent not found: ${newParentId}`, 'ORPHAN_NODE');
    }
    if (newParentId === id) {
      throw new SceneFormatError('Cannot reparent a node to itself', 'CYCLE_DETECTED');
    }
    const descendants = this.getDescendants(id);
    if (descendants.some((d) => d.id === newParentId)) {
      throw new SceneFormatError('Cannot reparent a node under its own descendant', 'CYCLE_DETECTED');
    }
    if (node.parentId) {
      const oldList = this.childrenByParent.get(node.parentId);
      if (oldList) {
        const idx = oldList.indexOf(id);
        if (idx >= 0) oldList.splice(idx, 1);
      }
    }
    node.parentId = newParentId;
    const newList = this.childrenByParent.get(newParentId);
    if (newList) newList.push(id);
  }

  public toDocument(): PlaceDocument {
    const ordered: SceneNode[] = [];
    const stack: string[] = [this.rootId];
    while (stack.length > 0) {
      const currentId = stack.shift();
      if (!currentId) continue;
      const node = this.nodesById.get(currentId);
      if (!node) continue;
      ordered.push(deepClone(node));
      const children = this.childrenByParent.get(currentId);
      if (children) {
        stack.push(...children);
      }
    }

    return {
      schemaVersion: this.schemaVersion,
      id: this.id,
      name: this.name,
      description: this.description,
      environment: deepClone(this.environment),
      rootId: this.rootId,
      nodes: ordered,
    };
  }
}
