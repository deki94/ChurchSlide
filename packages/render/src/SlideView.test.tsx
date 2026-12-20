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

  describe('screen mode', () => {
    const shown = applyCommand(initialLiveState, { type: 'slide.showText', text: 'Visible?' });
    const resolve = (id: string) => `csmedia://media/${id}`;

    it('hides all layers in black mode without removing them', () => {
      const black = applyCommand(shown, { type: 'screen.setMode', mode: 'black' });
      const html = renderToStaticMarkup(<SlideView state={black} resolveMediaUrl={resolve} />);
      expect(html).toContain('visibility:hidden');
      expect(html).toContain('Visible?');
      expect(html).not.toContain('data-layer="logo"');
    });

    it('shows the logo on top in logo mode', () => {
      let state = applyCommand(shown, { type: 'logo.set', mediaId: 'logo-1' });
      state = applyCommand(state, { type: 'screen.setMode', mode: 'logo' });
      const html = renderToStaticMarkup(<SlideView state={state} resolveMediaUrl={resolve} />);
      expect(html).toContain('visibility:hidden');
      expect(html).toMatch(/<img[^>]*data-layer="logo"[^>]*src="csmedia:\/\/media\/logo-1"/);
    });

    it('falls back to black in logo mode when no logo is set', () => {
      const state = applyCommand(shown, { type: 'screen.setMode', mode: 'logo' });
      const html = renderToStaticMarkup(<SlideView state={state} resolveMediaUrl={resolve} />);
      expect(html).toContain('visibility:hidden');
      expect(html).not.toContain('<img');
    });

    it('shows layers in normal mode', () => {
      const html = renderToStaticMarkup(<SlideView state={shown} />);
      expect(html).toContain('visibility:visible');
    });
  });
});

describe('image background', () => {
  it('renders the picture through the media URL resolver', () => {
    const state = applyCommand(initialLiveState, {
      type: 'background.set',
      background: { kind: 'image', mediaId: 'pic' },
    });
    const html = renderToStaticMarkup(
      <SlideView state={state} resolveMediaUrl={(id) => `csmedia://media/${id}`} />,
    );
    expect(html).toContain('src="csmedia://media/pic"');
  });
});

describe('video in front (6.3)', () => {
  const state = applyCommand(initialLiveState, {
    type: 'presentation.show',
    source: { kind: 'video', id: 'clip', title: 'Clip', loop: false, audio: true },
    slides: [{ label: 'Video', text: 'Clip' }],
    index: 0,
  });
  const resolve = (id: string) => `csmedia://media/${id}`;

  it('plays the video on outputs, with sound only where allowed', () => {
    const main = renderToStaticMarkup(
      <SlideView state={state} resolveMediaUrl={resolve} allowAudio />,
    );
    expect(main).toMatch(/<video[^>]*data-layer="video"[^>]*src="csmedia:\/\/media\/clip"/);
    expect(main).not.toContain('muted=""');
    const stage = renderToStaticMarkup(<SlideView state={state} resolveMediaUrl={resolve} />);
    expect(stage).toContain('muted=""');
    expect(main).not.toContain('data-layer="slide"');
  });

  it('is silent while the screen is black', () => {
    const black = applyCommand(state, { type: 'screen.setMode', mode: 'black' });
    const html = renderToStaticMarkup(
      <SlideView state={black} resolveMediaUrl={resolve} allowAudio />,
    );
    expect(html).toContain('muted=""');
  });

  it('shows the thumbnail in previews instead of decoding the video', () => {
    const html = renderToStaticMarkup(
      <SlideView
        state={state}
        resolveMediaUrl={resolve}
        videoMode="placeholder"
        resolveThumbnailUrl={(id) => `csmedia://thumb/${id}`}
      />,
    );
    expect(html).not.toContain('<video');
    expect(html).toContain('src="csmedia://thumb/clip"');
  });
});

describe('announcement slide with a picture (6.4)', () => {
  it('draws the picture under the text', () => {
    const state = applyCommand(initialLiveState, {
      type: 'presentation.show',
      source: { kind: 'slides', id: 'item', title: 'Announcements' },
      slides: [{ label: 'Slide 1', text: 'Welcome', imageId: 'poster' }],
      index: 0,
    });
    const html = renderToStaticMarkup(
      <SlideView state={state} resolveMediaUrl={(id) => `csmedia://media/${id}`} />,
    );
    expect(html).toMatch(/data-layer="slide-image"[^>]*src="csmedia:\/\/media\/poster"/);
    expect(html.indexOf('slide-image')).toBeLessThan(html.indexOf('Welcome'));
  });
});
