import {BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource} from '@zxing/library';
import {validateLabelJob} from '../label-printer';
import {renderLabel} from './supvan-label-render';

describe('Media labels', () => {
  const code = 'VPD-M-00112233445566778899AABBCCDDEEFF';

  it('accepts only internal references without a price', () => {
    expect(validateLabelJob({code, format: 'media', price: null, copies: 1})).toBeNull();
    expect(validateLabelJob({code, format: 'media', price: '2', copies: 1})).not.toBeNull();
    expect(validateLabelJob({code: 'invalid', format: 'media', price: null, copies: 1})).not.toBeNull();
  });

  it('renders a readable QR code and rejects undersized rolls', () => {
    const image = renderLabel({code, format: 'media', price: null, widthMm: 40, heightMm: 30});
    const luminance = new Uint8ClampedArray(image.width * image.height);
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++)
      luminance[y * image.width + x] = image.ink[y * image.width + image.width - 1 - x] ? 0 : 255;
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance, image.width, image.height)));
    expect(new QRCodeReader().decode(bitmap).getText()).toBe(code);
    expect(() => renderLabel({code, format: 'media', price: null, widthMm: 5, heightMm: 5})).toThrow();
  });
});
