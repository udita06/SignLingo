// Opens SignSense as a full tab (gives full camera access)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'OPEN_CAMERA_TAB') {
    chrome.tabs.create({ url: chrome.runtime.getURL('camera.html') });
    sendResponse({ ok: true });
  }
  if (msg.type === 'TOGGLE_OVERLAY') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, msg, (res) => sendResponse(res));
    });
    return true;
  }
});
