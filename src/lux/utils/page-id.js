/**
 * Get a Confluence page ID from what someone pasted: the ID itself or a link to the page.
 * Anything else is returned unchanged, so the form can say what is wrong with it.
 */
export function parsePageId(text) {
  const value = String(text || '').trim();
  const match = value.match(/\/pages\/(?:edit-v2\/|edit\/)?(\d+)/) || value.match(/[?&]pageId=(\d+)/);
  return match ? match[1] : value;
}

export function isPageId(text) {
  return /^\d*$/.test(String(text || ''));
}
