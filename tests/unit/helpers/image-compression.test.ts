import { describe, expect, test } from 'vitest';
import {
  compressImageToMaxBytes,
  MAX_STORED_IMAGE_BYTES,
  storedImageBytes,
} from '$app/common/helpers/image-compression';

describe('compressImageToMaxBytes', () => {
  test('keeps a data URL that is already within 32KB', async () => {
    const dataUrl = `data:image/png;base64,${'a'.repeat(100)}`;

    await expect(compressImageToMaxBytes(dataUrl)).resolves.toBe(dataUrl);
    expect(storedImageBytes(dataUrl)).toBeLessThanOrEqual(
      MAX_STORED_IMAGE_BYTES
    );
  });

  test('counts the stored data URL, including the prefix', () => {
    expect(storedImageBytes('abc')).toBe(3);
    expect(MAX_STORED_IMAGE_BYTES).toBe(32 * 1024);
  });
});
