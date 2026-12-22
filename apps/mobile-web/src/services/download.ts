import { Share } from 'react-native';

/** Phones: the share sheet. The browser version is download.web.ts. */
export async function saveTextFile(_name: string, text: string): Promise<void> {
  await Share.share({ message: text });
}
