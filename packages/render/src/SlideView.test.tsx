import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyCommand, initialLiveState } from '@churchslide/core';
import { SlideView } from './SlideView';

describe('SlideView', () => {
  it('renders nothing on the slide layer when it is empty', () => {
    const html = renderToStaticMarkup(<SlideView state={initialLiveState} />);
    expect(html).not.toContain('data-layer="slide"');
  });

  it('renders live text including Slovak diacritics and line breaks', () => {
    const text = 'Svätý, svätý, svätý\nPán Boh všemohúci';
    const state = applyCommand(initialLiveState, { type: 'slide.showText', text });
    const html = renderToStaticMarkup(<SlideView state={state} />);
    expect(html).toContain('data-layer="slide"');
    expect(html).toContain(text);
  });

  it('escapes HTML in text', () => {
    const state = applyCommand(initialLiveState, {
      type: 'slide.showText',
      text: '<script>alert(1)</script>',
    });
    const html = renderToStaticMarkup(<SlideView state={state} />);
    expect(html).not.toContain('<script>');
  });
});
