/** Whether the items of a list are typed in, rather than taken from records. */
export function isPlainList(block) {
  return Boolean(block.static_value);
}
