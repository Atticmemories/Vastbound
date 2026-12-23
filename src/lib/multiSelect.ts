import type React from 'react';

export interface SelectionEventModifiers {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

export interface SelectionUpdate {
  selected: Set<string>;
  anchorId: string | null;
}

/**
 * Computes Windows Explorer-style multi-selection state.
 * - Shift+Click: selects the contiguous range from anchorId to clickedId (inclusive).
 *   If Ctrl/Cmd is also held, unions that range with the existing selection.
 * - Ctrl/Cmd+Click: toggles clickedId without disturbing other selected items.
 * - Plain toggle (used by checkboxes): toggles clickedId and updates anchorId.
 */
export function computeExplorerSelection(params: {
  orderedIds: string[];
  currentSelected: Set<string>;
  anchorId: string | null;
  clickedId: string;
  modifiers: SelectionEventModifiers;
  mode?: 'modifier' | 'toggle';
}): SelectionUpdate {
  const { orderedIds, currentSelected, anchorId, clickedId, modifiers, mode = 'modifier' } = params;
  const hasCtrl = modifiers.ctrlKey || modifiers.metaKey;
  const hasShift = modifiers.shiftKey;

  if (hasShift && anchorId && orderedIds.includes(anchorId)) {
    const startIdx = orderedIds.indexOf(anchorId);
    const endIdx = orderedIds.indexOf(clickedId);
    if (startIdx !== -1 && endIdx !== -1) {
      const from = Math.min(startIdx, endIdx);
      const to = Math.max(startIdx, endIdx);
      const next = hasCtrl ? new Set(currentSelected) : new Set<string>();
      for (let i = from; i <= to; i++) {
        next.add(orderedIds[i]);
      }
      return { selected: next, anchorId };
    }
  }

  if (hasCtrl || mode === 'toggle') {
    const next = new Set(currentSelected);
    if (next.has(clickedId)) {
      next.delete(clickedId);
    } else {
      next.add(clickedId);
    }
    return { selected: next, anchorId: clickedId };
  }

  return { selected: new Set([clickedId]), anchorId: clickedId };
}

export function isSelectionModifierEvent(
  e: Pick<React.MouseEvent | MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>
): boolean {
  return e.ctrlKey || e.metaKey || e.shiftKey;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}
