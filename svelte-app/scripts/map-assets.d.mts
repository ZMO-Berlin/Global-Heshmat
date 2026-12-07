type Manifest = Record<string, { name?: string; file: string; css?: string[]; assets?: string[] }>;
export function mapRendererAssets(manifest: Manifest): Set<string>;
export function optionalMapAssets(manifest: Manifest): Set<string>;
export function readManifest(): Manifest;
export function readMapAssets(): Set<string>;
