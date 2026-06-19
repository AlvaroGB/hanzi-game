// Scene illustration paths for Tales stories.
// Images live in public/tales/{id}.webp (generated via scripts/generate-tale-scenes.mjs).
// Bump TALE_SCENE_VERSION when assets change so browsers pick up new art.
export const TALE_SCENE_VERSION = 7;

const SCENE_EXT = '.webp';

export function taleSceneSrc(story) {
  if (!story) return null;
  const base = story.sceneImage || (story.id ? `/tales/${story.id}${SCENE_EXT}` : null);
  if (!base) return null;
  return `${base}?v=${TALE_SCENE_VERSION}`;
}

export function taleSceneAlt(story) {
  if (!story) return 'Tale scene';
  const en = story.titleEn || story.topic || 'story';
  return `Scene illustration for ${en}`;
}