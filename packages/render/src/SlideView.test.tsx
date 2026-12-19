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

  describe('background layer', () => {
    const withVideo = applyCommand(initialLiveState, {
      type: 'background.set',
      background: { kind: 'video', mediaId: 'abc', loop: true },
    });
    const resolve = (id: string) => `csmedia://media/${id}`;

    it('plays a looping, muted video on outputs', () => {
      const html = renderToStaticMarkup(<SlideView state={withVideo} resolveMediaUrl={resolve} />);
      expect(html).toMatch(/<video[^>]*src="csmedia:\/\/media\/abc"/);
      expect(html).toContain('loop=""');
      expect(html).toContain('muted=""');
    });

    it('shows a placeholder without decoding video in previews', () => {
      const html = renderToStaticMarkup(
        <SlideView state={withVideo} resolveMediaUrl={resolve} videoMode="placeholder" />,
      );
      expect(html).not.toContain('<video');
      expect(html).toContain('data-video-placeholder');
    });

    it('renders a color background below the text', () => {
      let state = applyCommand(initialLiveState, {
        type: 'background.set',
        background: { kind: 'color', color: '#00b140' },
      });
      state = applyCommand(state, { type: 'slide.showText', text: 'Lower third' });
      const html = renderToStaticMarkup(<SlideView state={state} />);
      expect(html).toContain('background:#00b140');
      expect(html.indexOf('data-layer="background"')).toBeLessThan(
        html.indexOf('data-layer="slide"'),
      );
    });
  });
});
