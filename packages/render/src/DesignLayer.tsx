import type { CSSProperties } from 'react';
import { fillTokens, type DesignObject, type SlideDesign } from '@churchslide/core';

const JUSTIFY = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const;

export interface TokenValues {
  countdown: string;
  clock: string;
}

function boxStyle(object: DesignObject): CSSProperties {
  return {
    position: 'absolute',
    left: object.x,
    top: object.y,
    width: object.width,
    height: object.height,
  };
}

function DesignObjectView({
  object,
  values,
  resolveMediaUrl,
}: {
  object: DesignObject;
  values: TokenValues;
  resolveMediaUrl: ((mediaId: string) => string) | undefined;
}) {
  if (object.kind === 'image') {
    if (!resolveMediaUrl) {
      return (
        <div data-design-object={object.id} style={{ ...boxStyle(object), background: '#333' }} />
      );
    }
    return (
      <img
        data-design-object={object.id}
        alt=""
        src={resolveMediaUrl(object.mediaId)}
        draggable={false}
        style={{ ...boxStyle(object), objectFit: object.fit }}
      />
    );
  }
  const text = fillTokens(object.text, values);
  return (
    <div
      data-design-object={object.id}
      style={{
        ...boxStyle(object),
        display: 'flex',
        flexDirection: 'column',
        justifyContent: JUSTIFY[object.verticalAlign],
        overflow: 'hidden',
      }}
    >
      <p
        data-design-text={text}
        style={{
          margin: 0,
          fontFamily: `"${object.fontFamily}", "Segoe UI", Arial, sans-serif`,
          fontSize: object.fontSize,
          fontWeight: object.bold ? 700 : 400,
          fontStyle: object.italic ? 'italic' : 'normal',
          color: object.color,
          textAlign: object.align,
          lineHeight: 1.15,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          fontVariantNumeric: 'tabular-nums',
          textShadow: object.shadow ? '0 4px 18px #000000b3' : 'none',
        }}
      >
        {text}
      </p>
    </div>
  );
}

/** A slide made of objects on the 1920×1080 canvas. Pure view: the same on every screen. */
export function DesignLayer({
  design,
  values,
  resolveMediaUrl,
}: {
  design: SlideDesign;
  values: TokenValues;
  resolveMediaUrl?: ((mediaId: string) => string) | undefined;
}) {
  return (
    <div
      data-layer="design"
      style={{ position: 'absolute', inset: 0, background: design.background.color }}
    >
      {design.background.imageId && resolveMediaUrl && (
        <img
          data-layer="design-background"
          alt=""
          src={resolveMediaUrl(design.background.imageId)}
          draggable={false}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      )}
      {design.objects.map((object) => (
        <DesignObjectView
          key={object.id}
          object={object}
          values={values}
          resolveMediaUrl={resolveMediaUrl}
        />
      ))}
    </div>
  );
}
