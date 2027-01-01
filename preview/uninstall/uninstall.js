import { BRAND } from '../brand.js?v=658385de';
for (const element of document.querySelectorAll('[data-brand]')) element.textContent = BRAND.displayName;
document.title = `${BRAND.displayName} · Uninstall companion app`;
const button = document.getElementById('remove');
button.href = `${BRAND.technical.protocol}://uninstall`;
button.addEventListener('click', () => {
  document.getElementById('removal-status').textContent = 'Confirm removal in the app window. If nothing opens, use the removal options below.';
  // The OS owns confirmation and completion. Never claim success from a link click.
});
const offline = () => { document.getElementById('offline').hidden = navigator.onLine; };
window.addEventListener('online', offline); window.addEventListener('offline', offline); offline();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
