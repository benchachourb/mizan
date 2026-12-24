/** Finds product barcodes in camera pictures. Android's own reader is used where there is one;
    elsewhere (iPhone, Firefox, Windows) ZXing is loaded, only when the camera is opened. */
export type Look = (video: HTMLVideoElement) => Promise<string>;

type Native = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type NativeClass = { new (options: { formats: string[] }): Native; getSupportedFormats(): Promise<string[]> };
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'];

export async function makeLook(): Promise<Look> {
  const Detector = (globalThis as { BarcodeDetector?: NativeClass }).BarcodeDetector;
  const known = await Detector?.getSupportedFormats().catch(() => []) ?? [];
  if (Detector && known.includes('ean_13')) {
    const detector = new Detector({ formats: FORMATS.filter((f) => known.includes(f)) });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? '';
  }
  const { BarcodeFormat: F, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatOneDReader, RGBLuminanceSource } = await import('@zxing/library');
  const hints = new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39]], [DecodeHintType.TRY_HARDER, true]]);
  const reader = new MultiFormatOneDReader(hints), canvas = document.createElement('canvas'), draw = canvas.getContext('2d', { willReadFrequently: true })!;
  return async (video) => {
    // Only the band inside the frame on the screen, at a size that is quick to read.
    const w = video.videoWidth * 0.9, h = video.videoHeight * 0.5, scale = Math.min(1, 900 / w);
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    draw.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
    const { data } = draw.getImageData(0, 0, canvas.width, canvas.height), grey = new Uint8ClampedArray(canvas.width * canvas.height);
    for (let i = 0; i < grey.length; i++) grey[i] = (data[i * 4]! + data[i * 4 + 1]! * 2 + data[i * 4 + 2]!) >> 2;
    try { return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grey, canvas.width, canvas.height))), hints as never).getText(); } catch { return ''; }
  };
}
