/**
@license
©2023 Hyland Software, Inc. and its affiliates. All rights reserved. 
All Hyland product names are registered or unregistered trademarks of Hyland Software, Inc. or its affiliates.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/
import page from '@nuxeo/page/page.mjs';
import { restoreQueryDelimiter } from './routing-url.js';

const { app } = Nuxeo.UI;

// strip final /
page.base(app.baseUrl.replace(/\/$/, ''));

// Middleware
function scrollToTop(ctx, next) {
  next();
}

function createUrlFromString(str) {
  const httpRegex = /^https?:\/\//;
  const wwwRegex = /www\./;
  str = httpRegex.test(str) ? str : `http://${str}`;
  str = wwwRegex.test(str) ? str : str.replace(/^(https?:\/\/)?/, '$1www.');
  return str;
}

function isTrustedDomain(path) {
  const trustedDomains = Nuxeo && Nuxeo.UI && Nuxeo.UI.config && Nuxeo.UI.config.trustedDomains;
  if (!trustedDomains) return true;
  const modifiedPathUrl = createUrlFromString(path);
  const pathUrl = new URL(modifiedPathUrl);
  const { hostname: userHostName } = pathUrl;
  const trustedDomainList = trustedDomains.split(',');
  const isValidUrl = trustedDomainList.some((url) => {
    const updatedUrl = createUrlFromString(url);
    const { hostname: currentUrlHostName } = new URL(updatedUrl);
    return currentUrlHostName && userHostName && currentUrlHostName.toLowerCase() === userHostName.toLowerCase();
  });
  return isValidUrl;
}

function encodeQueryParams(path) {
  const pathUrl = new URL(path);
  const queryParams = pathUrl.search.split('?')[1];
  const encodepath = queryParams ? `${pathUrl.origin}?${encodeURIComponent(queryParams)}` : path;
  return encodepath;
}

// Returns the name of the repository whose UI context a given pathname is browsing.
// In a multi-repository instance the active context is encoded in the path
// (`.../repo/<name>/ui/`); the default repository is also served from the bare
// Web UI base path (`.../ui/`), in which case we fall back to the repository
// flagged as default — but only when the path is actually under that base, so an
// arbitrary same-origin URL is not misclassified as the default repository.
function repositoryNameForPath(pathname) {
  const repositories = (Nuxeo && Nuxeo.UI && Nuxeo.UI.repositories) || [];
  const current = repositories.find((repo) => repo.href && pathname.startsWith(repo.href));
  if (current) {
    return current.name;
  }
  const base = (app.baseUrl || '').replace(/\/$/, '');
  const underBase = !base || pathname === base || pathname.startsWith(`${base}/`);
  if (!underBase) {
    return undefined;
  }
  const defaultRepository = repositories.find((repo) => repo.isDefault);
  return defaultRepository != null ? defaultRepository.name : undefined;
}

// Convenience wrapper for the pathname currently being browsed.
function currentRepositoryName() {
  return repositoryNameForPath(globalThis.location.pathname);
}

// When reverse routing produces an absolute URL for a document (which happens in
// multi-repository instances), navigating to it would trigger a full page reload.
// If that URL targets the repository we are already browsing, return the client-side
// route (the part after the hashbang) so we can navigate without losing the current
// search drawer/queue state. Returns null when the URL is external, points to a
// different repository, or carries no hashbang route, where a full navigation is
// still required.
function sameRepositoryClientPath(path) {
  const url = new URL(path);
  if (url.origin !== globalThis.location.origin) {
    return null;
  }
  // Resolve the target path's repository the same way as the current one, so the default
  // repository served from the bare `.../ui/` path (no `/repo/<name>/`) is matched too.
  if (repositoryNameForPath(url.pathname) !== currentRepositoryName()) {
    return null;
  }
  const route = url.hash.replace(/^#!?/, '');
  if (!route) {
    return null;
  }
  // page() expects an app route starting with '/'; guard against hashes without one.
  return route.startsWith('/') ? route : `/${route}`;
}

function _routeAdmin(selectedAdminTab, errorPath, routeData) {
  const hasPermission =
    app.currentUser.isAdministrator || app.currentUser.extendedGroups.find((grp) => grp.name === 'powerusers');
  if (hasPermission) {
    app.selectedAdminTab = selectedAdminTab;
    app.show('admin', routeData);
  } else {
    app.showError(404, '', errorPath);
  }
}
// Routes
page('*', scrollToTop, (ctx, next) => {
  next();
});

page('/', () => {
  page.redirect('/home');
});

page('/home', () => {
  app.show('home');
});

page('/browse', () => {
  app.load('browse', '', '/', 'view');
});

// /browse/<path>@<action>
// Anchored so that `/browse/` is only recognised at the start of the route, matching the
// other regex route below. Unanchored, a path such as `/admin/browse/x` matched here and
// was loaded as a browse path, because page() tries routes in registration order.
page(/^\/browse\/([\s\S]*)/, (data) => {
  const restoredPath = app.restoredPathFor(`/${data.params[0]}`);
  if (restoredPath) {
    // a URL of a trashed document, or of one below a trashed folder, that has since been restored, left in the browser
    // history (WEBUI-2345, WEBUI-2549)
    const query = data.querystring ? `?${data.querystring}` : '';
    page.redirect(app.router.browse(restoredPath) + query);
    return;
  }
  if (!data.state.contentView) {
    app.currentContentView = null;
  }
  const searchParams = new URLSearchParams(data.querystring);
  app.load('browse', '', `/${data.params[0]}`, searchParams.get('p') || 'view');
});

page('/search/:searchName', (data) => {
  // trigger search when navigating to it directly
  if (page.len === 0) {
    app._searchOnLoad = true;
  }
  app.searchName = data.params.searchName;
  app.show('search');
});

page('/doc/:repo?/:id/', (data) => {
  if (!data.state.contentView) {
    app.currentContentView = null;
  }
  const searchParams = new URLSearchParams(data.querystring);
  app.load('browse', data.params.id, '', searchParams.get('p') || 'view');
});

page('/admin/:tab?', (data) => {
  app.$.nxcon.connect().then(() => {
    _routeAdmin(data.params.tab ? data.params.tab : '', data.path);
  });
});

page('/admin/user-group-management/:type', (data) => {
  app.$.nxcon.connect().then(() => {
    _routeAdmin('user-group-management', data.path, [data.params.type]);
  });
});

page('/admin/user-group-management/:type/:id(.*)', (data) => {
  app.$.nxcon.connect().then(() => {
    _routeAdmin('user-group-management', data.path, [data.params.type, data.params.id]);
  });
});

page('/user/:id', (data) => {
  page.redirect(`/admin/user-group-management/user/${encodeURIComponent(data.params.id)}`);
});

page('/group/:id(.*)', (data) => {
  page.redirect(`/admin/user-group-management/group/${encodeURIComponent(data.params.id)}`);
});

page('/tasks/:repo?/:id/', (data) => {
  app.loadTask(data.params.id);
});

page('/tasks', () => {
  app.loadTask();
});

page('/diff/:id1/:id2', (data) => {
  app.showDiff(data.params.id2, data.params.id1);
});

// use two capture groups, a first one for the page name, and a second for the page route (optional)
page(/^\/([^/]*)(?:\/(.*))?/, (ctx) => {
  app.show(ctx.params[0], ctx.params[1] && ctx.params[1].split('/'));
});

page('*', (ctx) => {
  app.showError(404, '', ctx.path);
});

app.router = {
  baseUrl: app.baseUrl,

  useHashbang: true,

  browse(path, subPage) {
    const encodedPath = path
      ? path
          .split('/')
          .map((n) => encodeURIComponent(n))
          .join('/')
      : '';
    const query = subPage ? `?p=${encodeURIComponent(subPage)}` : '';
    return `/browse${encodedPath}${query}`;
  },

  document(idOrPath, subPage) {
    const isId = idOrPath && !idOrPath.startsWith('/');
    if (isId) {
      const query = subPage ? `?p=${encodeURIComponent(subPage)}` : '';
      return `/doc/${idOrPath}${query}`;
    }
    return app.router.browse(idOrPath, subPage);
  },

  home() {
    return '/home';
  },

  search(searchId) {
    return `/search/${searchId}`;
  },

  queue(searchId) {
    return `/queue/${searchId}`;
  },

  tasks(id) {
    const suffix = id === undefined ? '' : `/${id}`;
    return `/tasks${suffix}`;
  },

  administration(tab) {
    return `/admin/${tab}`;
  },

  user(name) {
    return `/user/${encodeURIComponent(name)}`;
  },

  group(name) {
    return `/group/${encodeURIComponent(name)}`;
  },

  diff(id1, id2) {
    return `/diff/${id1}/${id2}`;
  },

  page(name) {
    return `/${name}`;
  },

  // The route being shown. page.js sets it synchronously whenever a route is dispatched (documents, tasks, home...),
  // before whatever that route loads has arrived, unlike the app's displayed page and document.
  currentPath: () => page.current,

  // `options.replace` swaps the current history entry instead of adding one, for when the current URL
  // is about to stop resolving and browser Back must not return to it.
  navigate: (path, options) => {
    if (path == null) {
      return;
    }
    const replace = !!(options && options.replace);
    const show = (route) => {
      if (!replace) {
        page(route);
        return;
      }
      // page.js only counts pushed entries, and the search route reads `page.len === 0` as "opened directly".
      // A replace is still an in-app navigation, so count it to keep that check unchanged.
      page.len += 1;
      page.replace(route);
    };
    const isFullpath = /^http(s)?:\/\//.test(path);
    if (isFullpath) {
      const clientPath = sameRepositoryClientPath(path);
      if (clientPath != null) {
        show(clientPath);
        return;
      }
      const isValidUrl = isTrustedDomain(path);
      if (isValidUrl) {
        const encodepath = encodeQueryParams(path);
        if (replace) {
          globalThis.location.replace(encodepath);
          return;
        }
        const link = document.createElement('a');
        link.setAttribute('href', encodepath);
        link.click();
      }
    } else {
      show(path);
    }
  },
};

// WEBUI-2376: a route restored by Nuxeo after authentication comes back with its `?` encoded as
// `%3F`. Put the delimiter back before page.js dispatches, otherwise the initial route resolves to a
// document path that does not exist. replaceState (not a hash assignment) so the corrected URL does
// not add a history entry the user can go "back" into.
const restoredHash = restoreQueryDelimiter(globalThis.location.hash);
if (restoredHash) {
  const { pathname, search } = globalThis.location;
  globalThis.history.replaceState(globalThis.history.state, '', `${pathname}${search}${restoredHash}`);
}

// Register the router (above) before starting page.js. Starting page.js dispatches the initial
// route, which triggers the first document fetch and renders the first page. `navigateTo`/`urlFor`
// (RoutingBehavior) are only available once `app.router` is set, so it must be registered before
// this initial dispatch, otherwise elements rendered by the first route can hit
// "navigateTo is not a function" (WEBUI-1715).
//
// The URL page.js dispatches from has already been normalized at module scope in index.js — see
// `elements/entry-url.js` for why that matters in hashbang mode (WEBUI-2316).
// add #! before urls
page({ hashbang: true, click: false, decodeURLComponents: false });
