/**
 * Get pixel position of a character offset in a textarea (for rendering remote cursors).
 * Uses a mirror div with the same content and styling to measure.
 */
export function getTextareaCaretPixelPosition(
  textarea: HTMLTextAreaElement,
  characterOffset: number
): { top: number; left: number; height: number } | null {
  if (characterOffset < 0) return null;

  const text = textarea.value;
  if (characterOffset > text.length) return null;

  const style = getComputedStyle(textarea);
  const textareaRect = textarea.getBoundingClientRect();
  const mirror = document.createElement('div');
  mirror.style.cssText = `
    position: fixed;
    top: ${textareaRect.top}px;
    left: ${textareaRect.left}px;
    visibility: hidden;
    white-space: pre-wrap;
    word-wrap: break-word;
    overflow: hidden;
    box-sizing: border-box;
    padding: ${style.padding};
    padding-left: ${style.paddingLeft};
    padding-right: ${style.paddingRight};
    padding-top: ${style.paddingTop};
    padding-bottom: ${style.paddingBottom};
    font: ${style.font};
    font-family: ${style.fontFamily};
    font-size: ${style.fontSize};
    font-weight: ${style.fontWeight};
    line-height: ${style.lineHeight};
    letter-spacing: ${style.letterSpacing};
    border: ${style.border};
    width: ${textarea.offsetWidth}px;
    min-height: ${textarea.offsetHeight}px;
    pointer-events: none;
  `;

  const textNode = document.createTextNode(text);
  mirror.appendChild(textNode);
  document.body.appendChild(mirror);

  try {
    const range = document.createRange();
    range.setStart(textNode, Math.min(characterOffset, text.length));
    range.collapse(true);

    const rect =
      typeof range.getBoundingClientRect === 'function'
        ? range.getBoundingClientRect()
        : ({
            top: textareaRect.top,
            left: textareaRect.left,
            height: parseInt(style.lineHeight, 10) || textareaRect.height || 20
          } as DOMRect);
    // Position relative to textarea's visible viewport (mirror is aligned with textarea; subtract scroll)
    return {
      top: rect.top - textareaRect.top - textarea.scrollTop,
      left: rect.left - textareaRect.left - textarea.scrollLeft,
      height: rect.height || parseInt(style.lineHeight, 10) || 20
    };
  } finally {
    document.body.removeChild(mirror);
  }
}

/**
 * Get pixel position of a character offset in an input (for rendering remote cursors).
 * Uses a mirror div with the same font to measure horizontal position.
 */
export function getInputCaretPixelPosition(
  input: HTMLInputElement,
  characterOffset: number
): { top: number; left: number; height: number } | null {
  if (characterOffset < 0) return null;
  const text = input.value;
  if (characterOffset > text.length) return null;

  const style = getComputedStyle(input);
  const mirror = document.createElement('div');
  mirror.style.cssText = `
    position: absolute;
    visibility: hidden;
    white-space: nowrap;
    overflow: hidden;
    box-sizing: border-box;
    padding: ${style.padding};
    font: ${style.font};
    font-family: ${style.fontFamily};
    font-size: ${style.fontSize};
    font-weight: ${style.fontWeight};
    letter-spacing: ${style.letterSpacing};
  `;
  mirror.textContent = text.substring(0, characterOffset);
  document.body.appendChild(mirror);

  try {
    const paddingLeft = parseFloat(style.paddingLeft) || 0;
    const paddingRight = parseFloat(style.paddingRight) || 0;
    const textWidth = mirror.offsetWidth - paddingLeft - paddingRight;
    const left = paddingLeft + textWidth;
    const height = input.offsetHeight;
    return { top: 0, left, height };
  } finally {
    document.body.removeChild(mirror);
  }
}
