import { fireEvent } from '@testing-library/react';

export function typeWalletPin(input: HTMLElement, digits: string) {
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('Expected the wallet PIN input');
  }

  for (const digit of digits) {
    fireEvent.input(input, {
      target: { value: input.value + digit },
      inputType: 'insertText',
      data: digit,
    });
  }
}
