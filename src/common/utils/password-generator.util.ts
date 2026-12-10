import * as crypto from 'crypto';

export function generateTemporaryPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';

  // Ensure at least one character from each set
  let password =
    upper[crypto.randomInt(0, upper.length)] +
    lower[crypto.randomInt(0, lower.length)] +
    digits[crypto.randomInt(0, digits.length)] +
    special[crypto.randomInt(0, special.length)];

  const allChars = upper + lower + digits + special;
  for (let i = password.length; i < length; i++) {
    password += allChars[crypto.randomInt(0, allChars.length)];
  }

  // Shuffle the password characters using Fisher-Yates
  const arr = password.split('');
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  return arr.join('');
}
