/** What a photograph needs on screen besides its signed record. Plain data, so that a client component never loads the whole library. */
export type RenditionFile = { path: string; type: 'image/webp' | 'image/avif'; width: number; height: number; sha256: string };
export type Later = 'before_career' | 'after_career' | 'modern_run' | 'exhibit' | 'replica';
export type PhotoView = { focus: readonly [number, number]; files: readonly Pick<RenditionFile, 'path' | 'type' | 'width'>[]; later: Later | null };
