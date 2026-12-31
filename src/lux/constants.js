// Everything that depends on the application scope, in one place.
export const SCOPE = 'x_2356682_conflu_0';
export const APP_PATH = '/aiux/confluence-publisher';
export const API_PATH = `/api/${SCOPE}/lux`;

export const ROLES = {
  user: `${SCOPE}.user`,
  admin: `${SCOPE}.admin`
};

export const TABLES = {
  definition: `${SCOPE}_publishing_definition`,
  block: `${SCOPE}_content_block`,
  run: `${SCOPE}_publish_run`
};

export const POLL_INTERVAL_MS = 5000;
