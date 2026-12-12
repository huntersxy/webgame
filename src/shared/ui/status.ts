export function gameStatus(id: string) {
  return (text: string): void => {
    const status = document.querySelector(`#view-${id} .ai-status`);
    if (status) status.textContent = text;
  };
}
