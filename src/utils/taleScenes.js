// Scene illustration paths for Tales stories.
// Images live in public/tales/{id}.webp (generated via scripts/generate-tale-scenes.mjs).

const SCENE_EXT = '.webp';

export function taleSceneSrc(story) {
  if (!story) return null;
  if (story.sceneImage) return story.sceneImage;
  if (story.id) return `/tales/${story.id}${SCENE_EXT}`;
  return null;
}

export function taleSceneAlt(story) {
  if (!story) return 'Tale scene';
  const en = story.titleEn || story.topic || 'story';
  return `Scene illustration for ${en}`;
}