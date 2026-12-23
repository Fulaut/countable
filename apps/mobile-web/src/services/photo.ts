import { PhotoError, type PickedPhoto } from '@countable/recipes';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Large enough to read labels on a shelf, small enough to send on a phone connection. */
const LONG_EDGE = 1800;

/** Makes a photo smaller and saves it as JPEG, whatever the camera produced. */
async function shrink({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<PickedPhoto> {
  try {
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > LONG_EDGE) context.resize(width >= height ? { width: LONG_EDGE } : { height: LONG_EDGE });
    const saved = await (await context.renderAsync()).saveAsync({ base64: true, compress: 0.75, format: SaveFormat.JPEG });
    // In a browser the result can come with a data: prefix.
    const base64 = saved.base64?.replace(/^data:[^,]*,/, '');
    if (!base64) throw new PhotoError('unreadable');
    return { uri: saved.uri, base64, mediaType: 'image/jpeg' };
  } catch {
    throw new PhotoError('unreadable');
  }
}

const first = (result: ImagePicker.ImagePickerResult) => (result.canceled || !result.assets[0] ? null : shrink(result.assets[0]));

export const choosePhoto = async () => first(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] }));

async function camera() {
  if (Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new PhotoError('camera_blocked');
  return first(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }));
}

/** Computers get only the file picker: a browser there has no camera screen to open. */
const hasCamera = Platform.OS !== 'web' || !!globalThis.matchMedia?.('(pointer: coarse)').matches;
export const takePhoto = hasCamera ? camera : undefined;
