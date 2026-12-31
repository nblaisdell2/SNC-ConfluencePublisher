import {isServer} from 'lit';
import {userContext} from '@servicenow/aiux/aiux-components-core';
import {triggerTransientToast} from '@servicenow/aiux/aiux-components-toast';
import {AriaLiveController} from '@servicenow/aiux/aiux-controller-aria-live';
import {APP_PATH, ROLES} from '../constants.js';

export function isAppAdmin() {
  const roles = userContext.get()?.roles || [];
  return roles.includes(ROLES.admin) || roles.includes('admin');
}

/**
 * Shared behavior of this app's pages and components. A mixin, because the build only recognizes
 * pages that name AIUXElement themselves.
 */
export const withPublisher = Base => class extends Base {
  static contexts = [userContext];

  _live = new AriaLiveController(this);

  get isAdmin() {
    return isAppAdmin();
  }

  get locale() {
    if (isServer) {
      return 'en';
    }
    try {
      return Intl.getCanonicalLocales(
        (document.documentElement.lang || 'en').replace('_', '-')
      )[0];
    } catch {
      return 'en';
    }
  }

  formatNumber(value) {
    return new Intl.NumberFormat(this.locale).format(value);
  }

  /** Links must include the app's base path. The router turns them into in-app navigation. */
  link(path) {
    return `${APP_PATH}${path}`;
  }

  notify(message, type = 'success') {
    triggerTransientToast(message, type);
    this._live.announce(message);
  }
};
