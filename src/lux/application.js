import {navLayoutContext} from '@servicenow/aiux/aiux-components-nav';
import {i18n} from '@servicenow/aiux/aiux-services';
import {AppTheme} from './theme.js';
import {isAppAdmin} from './utils/publisher-element.js';

function getItems() {
  const items = [
    {
      icon: 'home',
      title: i18n.getMessage('Overview'),
      action: {type: 'navigate', path: '/home'}
    },
    {
      icon: 'documents',
      title: i18n.getMessage('Definitions'),
      action: {type: 'navigate', path: '/definitions'},
      activePath: '/definitions'
    }
  ];
  // Hiding an item is a convenience. The pages and the API check the role.
  if (isAppAdmin()) {
    items.push({
      icon: 'document-template',
      title: i18n.getMessage('Page Designer'),
      action: {type: 'navigate', path: '/designer'},
      activePath: '/designer'
    });
  }
  items.push({
    icon: 'history',
    title: i18n.getMessage('Audit'),
    action: {type: 'navigate', path: '/audit'},
    activePath: '/audit'
  });
  if (isAppAdmin()) {
    items.push({
      icon: 'plug',
      title: i18n.getMessage('Connections'),
      action: {type: 'navigate', path: '/connections'},
      activePath: '/connections'
    });
  }
  return items;
}

export default {
  appTheme: AppTheme,
  applicationLayout: 'aiux-nav-layout',

  setup(ctx) {
    const path = ctx.pagePath || ctx.app?.routes?.find(r => r.active)?.route || '';
    const items = getItems().map(item => ({
      ...item,
      // The pages have their own headings
      hideToolbar: true,
      ...((path === item.action.path || path.startsWith(`${item.action.path}/`)) && {active: true})
    }));

    navLayoutContext.set({
      ...navLayoutContext.get(),
      appTitle: i18n.getMessage('Confluence Publisher'),
      features: {
        unifiedExperience: true
      },
      items,
      defaultLogoFull: 'servicenow',
      defaultLogoIcon: 'servicenow'
    });
  },

  teardown() {}
};
