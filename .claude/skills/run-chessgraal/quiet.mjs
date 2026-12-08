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

// WebKit and Firefox have no mute flag: the page gets no audio output instead (the app then stays silent).
function silenceAudio() {
  window.AudioContext = undefined;
  window.webkitAudioContext = undefined;
  HTMLMediaElement.prototype.play = () => Promise.resolve();
}

export async function launchQuietBrowser(browserType, options = {}) {
  const chromium = browserType.name() === "chromium";
  const browser = await browserType.launch(chromium ? { ...options, args: ["--mute-audio", ...(options.args ?? [])] } : options);
  const newContext = browser.newContext.bind(browser);
  // `browser.newPage` creates its context through this method too.
  browser.newContext = async (contextOptions) => {
    const context = await newContext(contextOptions);
    await context.addInitScript(silenceVoice);
    if (!chromium) await context.addInitScript(silenceAudio);
    return context;
  };
  return browser;
}
