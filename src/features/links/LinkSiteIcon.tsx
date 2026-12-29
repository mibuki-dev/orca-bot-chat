import {useState} from 'react';
import {Globe} from 'lucide-react';
import {linkIconSrc} from './linkSite';

type IconState = 'loading' | 'loaded' | 'failed';

export function LinkSiteIcon({href}: {href: string}) {
  const src = linkIconSrc(href);
  const [state, setState] = useState<IconState>(src ? 'loading' : 'failed');

  return (
    <span className="context-link-icon" aria-hidden="true">
      {src && state !== 'failed' ? (
        <img
          src={src}
          alt=""
          decoding="async"
          className={
            state === 'loaded'
              ? 'context-link-icon-img'
              : 'context-link-icon-img context-link-icon-img-pending'
          }
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
        />
      ) : (
        <Globe className="context-link-icon-fallback" size={12} strokeWidth={2} aria-hidden="true" />
      )}
    </span>
  );
}
