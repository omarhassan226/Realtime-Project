// Dedicated Button Loader Component
// Shows an inline spinner and disables the target button during async actions.

class ButtonLoader {
  /**
   * Run an async function while showing a loading spinner inside `button`.
   * @param {HTMLButtonElement | null} button
   * @param {() => Promise<any>} asyncFn
   * @param {string} [loadingText]
   */
  async run(button, asyncFn, loadingText = '') {
    if (!button) return asyncFn();

    // Prevent duplicate execution if already loading
    if (button.dataset.loading === 'true') return;

    const originalHtml = button.innerHTML;
    const originalDisabled = button.disabled;

    button.dataset.loading = 'true';
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `<span class="spinner spinner-sm"></span><span>${loadingText || originalHtml}</span>`;

    try {
      return await asyncFn();
    } finally {
      delete button.dataset.loading;
      button.disabled = originalDisabled;
      button.classList.remove('is-loading');
      button.innerHTML = originalHtml;
    }
  }
}

export const buttonLoader = new ButtonLoader();
