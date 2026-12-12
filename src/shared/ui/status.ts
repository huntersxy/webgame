export function setGlobalStatus(text: string): void {
  const status = document.getElementById('global-status-text');
  if (status) status.textContent = text;
}
