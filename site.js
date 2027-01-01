import { BRAND } from './brand.js?v=bd4ae841';

for (const element of document.querySelectorAll('[data-brand]')) element.textContent = BRAND.displayName;
document.title = document.body.dataset.page
  ? `${BRAND.displayName} · ${document.body.dataset.page}`
  : BRAND.store.name;

const theme = document.querySelector('.theme');
const system = matchMedia('(prefers-color-scheme: dark)');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', String(dark));
  theme.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
}
setTheme(system.matches);
theme.hidden = false;
system.addEventListener('change', () => setTheme(system.matches));
theme.addEventListener('click', () => setTheme(theme.getAttribute('aria-pressed') !== 'true'));

function enableLink(link, url) {
  if (!url || !/^https:\/\//.test(url)) return false;
  link.href = url;
  link.removeAttribute('aria-disabled');
  return true;
}

const store = document.getElementById('store-link');
if (store && enableLink(store, BRAND.release.storeUrl)) {
  store.querySelector('span').textContent = 'Add to Chrome';
}

function setupDownloads(note) {
  const platforms = [
    { hash: '#macos', id: 'mac', url: BRAND.release.macosUrl },
    { hash: '#windows', id: 'windows', url: BRAND.release.windowsUrl }
  ];
  for (const platform of platforms) {
    const link = document.getElementById(platform.id + '-download');
    if (!enableLink(link, platform.url)) continue;
    note.textContent = `Version ${BRAND.version}`;
    link.addEventListener('click', () => {
      for (const other of platforms) {
        const steps = document.getElementById(other.id + '-steps');
        steps.open = other === platform;
        steps.hidden = other !== platform;
      }
      note.textContent = 'Your download is starting. The steps to open it are below.';
      document.querySelector(`#${platform.id}-steps summary`).focus({ preventScroll: true });
      document.querySelector('.downloads').scrollIntoView();
    });
  }

  // Consume the extension's download request once, including across reloads.
  const requested = platforms.find(platform => platform.hash === location.hash);
  if (requested) {
    history.replaceState(history.state, '', location.pathname + location.search);
    const link = document.getElementById(requested.id + '-download');
    if (link.href) link.click();
    else document.getElementById('companion').scrollIntoView();
  }
}
const releaseNote = document.getElementById('release-note');
if (releaseNote) setupDownloads(releaseNote);
