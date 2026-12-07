// Every test browser goes through this: the user listens to music on the same machine and must never hear the app.
// Board sounds are cut by --mute-audio. The system voice is not part of the browser's audio output, so speechSynthesis
// is replaced: nothing is spoken, and each sentence Galahad would have said is kept in `window.__spoken`.

function silenceVoice() {
  if (!window.speechSynthesis) return;
  window.__spoken = [];
  window.speechSynthesis.speak = (utterance) => {
    window.__spoken.push(utterance.text);
    setTimeout(() => utterance.onend?.(new Event("end")), 50);
  };
}

export async function launchQuietBrowser(chromium, options = {}) {
  const browser = await chromium.launch({ ...options, args: ["--mute-audio", ...(options.args ?? [])] });
  const newContext = browser.newContext.bind(browser);
  // `browser.newPage` creates its context through this method too.
  browser.newContext = async (contextOptions) => {
    const context = await newContext(contextOptions);
    await context.addInitScript(silenceVoice);
    return context;
  };
  return browser;
}
