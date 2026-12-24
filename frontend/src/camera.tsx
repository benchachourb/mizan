import { useEffect, useRef, useState, type ReactNode } from 'react';
import { makeLook } from './decoder';
import { useI18n } from './i18n';
import { Icon } from './icons';
import { give } from './scanner';
import { Modal } from './ui';

const REST = 1200; // the same barcode counts again only after it has left the picture this long, in ms

/** Reads barcodes with the phone's camera. Pictures stay on the device; each code goes where the handheld reader's codes go. */
export function CameraScan({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null), track = useRef<MediaStreamTrack>(null);
  const [state, setState] = useState<'starting' | 'on' | 'no_camera' | 'camera_denied'>('starting');
  const [torch, setTorch] = useState<boolean | null>(null); // null: this camera has no light
  useEffect(() => {
    let open = true, timer = 0, stream: MediaStream | undefined;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!open) { stream.getTracks().forEach((x) => x.stop()); return; }
      track.current = stream.getVideoTracks()[0] ?? null;
      if ((track.current?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setTorch(false);
      video.current!.srcObject = stream;
      await video.current!.play();
      const look = await makeLook();
      if (!open) return;
      setState('on');
      let seen = '', sent = '', at = 0;
      const next = async () => {
        const code = video.current?.videoWidth ? await look(video.current).catch(() => '') : '', now = performance.now();
        if (!open) return;
        if (code && code === sent) at = now;
        else if (code && code === seen) { sent = code; at = now; navigator.vibrate?.(60); give(code); } // read twice the same: not a misreading
        else if (sent && now - at > REST) sent = '';
        seen = code;
        timer = window.setTimeout(() => void next(), 90);
      };
      void next();
    };
    start().catch((e: unknown) => { if (open) setState(e instanceof DOMException && e.name === 'NotAllowedError' ? 'camera_denied' : 'no_camera'); });
    return () => { open = false; clearTimeout(timer); stream?.getTracks().forEach((x) => x.stop()); };
  }, []);
  const light = () => { const on = !torch; void track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on), () => setTorch(null)); };
  const failed = state === 'no_camera' || state === 'camera_denied';
  return (
    <Modal title={t('camera_scan')} onClose={onClose}>
      {failed ? <p className="alert" role="alert">{t(state)}</p> : <div className="camera"><video ref={video} muted playsInline aria-hidden="true" /><i /></div>}
      <div className="camera-note" role="status">{!failed && (children || <p className="muted">{t(state === 'on' ? 'camera_help' : 'loading')}</p>)}</div>
      <div className="row">{torch !== null && !failed && <button type="button" aria-pressed={torch} onClick={light}><Icon name="sun" /> {t('light')}</button>}
        <button type="button" className="grow" onClick={onClose}>{t('close')}</button></div>
    </Modal>
  );
}

export function CameraButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const { t } = useI18n();
  return <button type="button" className="soft camera-button" aria-label={t('camera_scan')} title={t('camera_scan')} onClick={onClick}><Icon name="camera" /> {label}</button>;
}
