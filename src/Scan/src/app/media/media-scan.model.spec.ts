import {mediaCode, orderMediaOutbox, MediaOutboxEntry} from './media-scan.model';

describe('media scan', () => {
  it('normalizes UPC and preserves references while leaving ISBN and member cards to their routes', () => {
    expect(mediaCode('012345678905')).toBe('0012345678905');
    expect(mediaCode('0012345678905')).toBe('0012345678905');
    expect(mediaCode('VPD-M-00000000000000000000000000000001')).toBe('VPD-M-00000000000000000000000000000001');
    expect(mediaCode('9782070363735')).toBeNull();
    expect(mediaCode('VPDC1.payload.signature')).toBeNull();
    expect(mediaCode('4006381333932')).toBeNull();
  });

  it('sends creations before dependent gestures and voids after sales', () => {
    const entry = (action: number, time: string) => ({
      request: {action}, queuedAt: time,
    }) as MediaOutboxEntry;
    const entries = [entry(5, '1'), entry(2, '2'), entry(1, '3'), entry(4, '4')];
    expect(orderMediaOutbox(entries).map(e => e.request.action)).toEqual([1, 2, 4, 5]);
  });
});
