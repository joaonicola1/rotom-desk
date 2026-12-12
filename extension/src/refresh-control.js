'use strict';

globalThis.__FeiraLabRefreshControl = (() => {
  const REFRESH_LABEL = /refresh|atualiz|actualiz|actualis|actualiser|aggiorn|aktualis|update|reload|recargar|obnov|обнов|刷新|更新|새로고침/i;

  function identify(documentLike) {
    const nodes = [...(documentLike?.querySelectorAll?.('[id="cm-atualizar"]') ?? [])];
    const visible = nodes.filter(node => node?.getClientRects?.().length > 0);
    if (visible.length !== 1) {
      return { ok: false, reason: visible.length > 1
        ? 'Há mais de um controle #cm-atualizar visível; refresh pausado por ambiguidade.'
        : 'Controle #cm-atualizar ausente ou não visível.' };
    }
    const button = visible[0];
    if (button.tagName !== 'BUTTON' || button.getAttribute?.('type') !== 'button'
      || !button.classList?.contains('cm-atualizar')) {
      return { ok: false, reason: 'O elemento #cm-atualizar não tem o tipo/identificador nativo esperado.' };
    }
    const label = `${button.getAttribute?.('aria-label') ?? ''} ${button.getAttribute?.('title') ?? ''} ${button.textContent ?? ''}`.trim();
    const icon = Boolean(button.querySelector?.('svg'));
    if (!REFRESH_LABEL.test(label) && !icon) {
      return { ok: false, reason: 'O controle #cm-atualizar não tem rótulo de refresh nem ícone nativo.' };
    }
    return { ok: true, button, label, disabled: Boolean(button.disabled)
      || button.getAttribute?.('aria-disabled') === 'true' };
  }

  return { identify, REFRESH_LABEL };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabRefreshControl;
