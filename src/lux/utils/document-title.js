import {setHorizontalNavTitle} from '@servicenow/aiux/aiux-components-nav';

/** Set the title of the browser tab. The app shell would otherwise replace it with the menu item's name. */
export function setDocumentTitle(host, title) {
  setHorizontalNavTitle(host, title);
}
