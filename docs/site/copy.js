for (const block of document.querySelectorAll('pre')) {
  const code = block.querySelector('code');
  const bar = document.createElement('div');
  bar.className = 'codebar';
  bar.textContent = code.className.replace('language-', '').toUpperCase();
  const button = document.createElement('button');
  button.textContent = 'Copy';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
  bar.append(button);
  block.before(bar);
}
