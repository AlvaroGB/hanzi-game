// Scene illustration paths for Tales stories.
// Images live in public/tales/{id}.webp (generated via scripts/generate-tale-scenes.mjs).
// Bump TALE_SCENE_VERSION when assets change so browsers pick up new art.
export const TALE_SCENE_VERSION = 8;

import { mediaUrl } from './mediaHost.js';

const SCENE_EXT = '.webp';

// Same-origin app path (e.g. /tales/x.webp?v=8); used for the fallback retry.
export function taleSceneAppSrc(story) {
  if (!story) return null;
  const base = story.sceneImage || (story.id ? `/tales/${story.id}${SCENE_EXT}` : null);
  if (!base) return null;
  return `${base}?v=${TALE_SCENE_VERSION}`;
}

// URL the <img> loads: the pinned media host when remote media is on.
export function taleSceneSrc(story) {
  const p = taleSceneAppSrc(story);
  return p ? mediaUrl(p) : null;
}

export function taleSceneAlt(story) {
  if (!story) return 'Tale scene';
  const en = story.titleEn || story.topic || 'story';
  return `Scene illustration for ${en}`;
}