// Switch between light and dark mode without external libraries.
const themeButton = document.getElementById('theme');
const root = document.documentElement;
const preference = window.matchMedia('(prefers-color-scheme: dark)');
function currentTheme() {
  return root.dataset.theme || (preference.matches ? 'dark' : 'light');
}
function updateButton() {
  const dark = currentTheme() === 'dark';
  themeButton.textContent = dark ? 'Light mode' : 'Dark mode';
  themeButton.setAttribute('aria-pressed', String(dark));
}
themeButton.addEventListener('click', () => {
  root.dataset.theme = currentTheme() === 'dark' ? 'light' : 'dark';
  updateButton();
});
preference.addEventListener('change', updateButton);
updateButton();
