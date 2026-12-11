import React, { useState } from 'react';
import { Icon } from './ui/Icon';
import { useUI } from '../context/UIContext';

export function Gallery({ images, title }) {
  const { t } = useUI();
  const [i, setI] = useState(0);
  if (!images.length) return <div className="gallery"><div className="stage"><div className="placeholder"><Icon name="building" size={48} /></div></div></div>;
  const go = (d) => setI((x) => (x + d + images.length) % images.length);
  return (
    <div className="gallery" onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      <div className="stage">
        <img src={images[i].file_path} alt={`${title} ${i + 1}/${images.length}`} />
        {images.length > 1 && (
          <>
            <button className="nav-btn prev" onClick={() => go(-1)} aria-label={t.prev}><Icon name="chevL" /></button>
            <button className="nav-btn next" onClick={() => go(1)} aria-label={t.next}><Icon name="chevR" /></button>
            <span className="count">{i + 1} / {images.length}</span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="thumbs">
          {images.map((im, k) => (
            <button key={im.id} className={k === i ? 'sel' : ''} onClick={() => setI(k)} aria-label={`${t.photo} ${k + 1}`} aria-current={k === i}>
              <img src={im.file_path} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
