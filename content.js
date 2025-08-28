// --- EmailReply-EXT: content.js ---
(() => {
  console.log("✅ EmailReply Generator: content script loaded");

  function qs(scope, sel) {
    try { return scope.querySelector(sel); } catch { return null; }
  }
  function qsa(scope, sel) {
    try { return scope.querySelectorAll(sel); } catch { return []; }
  }

  function findComposeBody(compose) {
    return (
      qs(compose, 'div[aria-label="Message Body"][role="textbox"]') ||
      qs(compose, '.Am.Al.editable[role="textbox"]')
    );
  }

  function findToolbarContainer(compose) {
    const sendBtn =
      qs(compose, 'div[role="button"][data-tooltip^="Send"]') ||
      qs(compose, 'div[role="button"][data-tooltip*="Send"]');
    if (sendBtn && sendBtn.parentElement) return sendBtn.parentElement;

    const toolbars = qsa(compose, '[role="toolbar"]');
    if (toolbars.length) return toolbars[toolbars.length - 1];

    return qs(compose, '.aDh,.btC,.gU.Up') || null;
  }

  function createAIButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ai-reply-button';
    btn.textContent = 'AI Reply';
    btn.setAttribute('aria-label', 'Generate AI Reply');
    btn.dataset.aiReplyBtn = 'true';
    return btn;
  }

  function getThreadContext(compose) {
    const nearestThread =
      qs(compose.parentElement || document, '.a3s.aiL') ||
      qs(document, '.a3s.aiL') ||
      qs(document, '.h7') ||
      qs(document, '.gmail_quote');
    return nearestThread ? (nearestThread.innerText || '').trim() : '';
  }

  // Subject only for compose window
  function findComposeSubject(compose) {
    return qs(compose, 'input[name="subjectbox"]');
  }

  function insertTextIntoCompose(composeBody, text) {
    composeBody.focus();
    const sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount > 0) {
      try {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      } catch (_) {}
    }
    composeBody.textContent = text;
  }

  async function handleAIReplyClick(btn, compose) {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Generating…';

    const composeBody = findComposeBody(compose);
    if (!composeBody) {
      console.warn('⚠️ No compose body found');
      btn.textContent = 'AI Reply';
      btn.disabled = false;
      return;
    }

    const draftText = (composeBody.innerText || '').trim();
    const context = getThreadContext(compose);
    const emailContent = draftText || context || '';

    let subject = '';
    const subjectEl = findComposeSubject(compose);
    if (subjectEl) {
      subject = subjectEl.value || '';
    }

    try {
      const res = await fetch('http://localhost:9093/api/email/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailContent, subject, tone: 'professional' })
      });

      if (!res.ok) throw new Error(`API failed: ${res.status}`);
      const generated = await res.text();

      insertTextIntoCompose(composeBody, generated || '(No text generated)');
    } catch (err) {
      console.error('❌ AI Reply error:', err);
      alert('Failed to generate reply. See console for details.');
    } finally {
      btn.textContent = 'AI Reply';
      btn.disabled = false;
    }
  }

  function injectIntoCompose(compose) {
    if (!compose || compose.nodeType !== 1) return;
    if (qs(compose, '[data-ai-reply-btn="true"], .ai-reply-button')) return;

    const container = findToolbarContainer(compose);
    const body = findComposeBody(compose);
    if (!container || !body) {
      setTimeout(() => injectIntoCompose(compose), 500);
      return;
    }

    const btn = createAIButton();
    btn.addEventListener('click', () => handleAIReplyClick(btn, compose));

    try {
      container.insertBefore(btn, container.firstChild || null);
      console.log('✅ AI Reply button injected');
    } catch (e) {
      console.warn('⚠️ Could not insert button here, appending instead', e);
      container.appendChild(btn);
    }
  }

  // 🔥 NEW: inject into Gmail inline reply
  function injectIntoReplyBoxes() {
    const replyBoxes = qsa(document, '.AD'); // inline reply wrappers
    replyBoxes.forEach((box) => {
      if (qs(box, '[data-ai-reply-btn="true"], .ai-reply-button')) return;

      const sendBtn =
        qs(box, 'div[role="button"][data-tooltip^="Send"]') ||
        qs(box, 'div[role="button"][data-tooltip*="Send"]');

      if (sendBtn && sendBtn.parentElement) {
        const btn = createAIButton();
        btn.addEventListener('click', () => handleAIReplyClick(btn, box));
        sendBtn.parentElement.insertBefore(btn, sendBtn);
        console.log('✅ AI Reply button injected in Reply');
      }
    });
  }

  function scanAndInjectAll() {
    const dialogs = qsa(document, '[role="dialog"]');
    dialogs.forEach(injectIntoCompose);

    injectIntoReplyBoxes(); // also handle replies
  }

  const observer = new MutationObserver(() => {
    scanAndInjectAll();
  });

  observer.observe(document.body, { childList: true, subtree: true });
  const intervalId = setInterval(scanAndInjectAll, 1500);
  setTimeout(() => clearInterval(intervalId), 30000);

  scanAndInjectAll();
})();
