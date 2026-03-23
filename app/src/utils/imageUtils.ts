/**
 * Navratna — Image Utilities
 * Compress photos after capture to keep upload sizes manageable.
 */
import * as ImageManipulator from 'expo-image-manipulator';

const TARGET_WIDTH = 1280;   // Max width in pixels
const JPEG_QUALITY = 0.75;   // 75% quality

/**
 * Compresses a photo URI to a max of ~500 KB.
 * - Resizes to max 1280px wide (maintains aspect ratio)
 * - Converts to JPEG at 75% quality
 * Returns the compressed file URI.
 */
export async function compressPhoto(uri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: TARGET_WIDTH } }],
    {
      compress: JPEG_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );
  return result.uri;
}
