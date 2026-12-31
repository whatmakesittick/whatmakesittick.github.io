const STORAGE_KEY = 'wmit-character-keys';
const TURNED_OFF = 'off';

let turnedOn: boolean | undefined;

function storedChoice(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== TURNED_OFF;
  } catch {
    return true;
  }
}

export function characterKeysOn(): boolean {
  turnedOn ??= storedChoice();
  return turnedOn;
}

export function setCharacterKeys(on: boolean): void {
  turnedOn = on;
  try {
    if (on) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, TURNED_OFF);
  } catch {
    return;
  }
}
