// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContinueIcon, LastTrickIcon } from '../../src/ui/CoachIcon';
import { IconButton, LONG_PRESS_MS, TIP_LINGER_MS } from '../../src/ui/IconButton';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const setup = (props: { disabled?: boolean } = {}) => {
  const onClick = vi.fn();
  render(
    <IconButton label="Dernier pli" hint="Revoir les cartes du dernier pli." shortcut="D" keys="D" icon={<LastTrickIcon />} onClick={onClick} {...props} />,
  );
  const button = screen.getByRole('button', { name: 'Dernier pli' }) as HTMLButtonElement;
  const tip = screen.getByRole('tooltip');
  return { onClick, button, tip, host: button.parentElement! };
};
const touch = { pointerType: 'touch' };

describe('IconButton', () => {
  it('shows only an icon, with an accessible name, a description and its keyboard shortcut', () => {
    const { button, tip } = setup();
    expect(button.textContent).toBe(''); // icon only
    expect(button.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(button.getAttribute('aria-keyshortcuts')).toBe('D');
    const described = document.getElementById(button.getAttribute('aria-describedby')!)!;
    expect(described.textContent).toBe('Revoir les cartes du dernier pli.');
    // The tooltip (hover and keyboard focus, in CSS) carries the full label, the shortcut and the description.
    expect(tip.textContent).toContain('Dernier pli');
    expect(tip.querySelector('kbd')!.textContent).toBe('D');
    expect(tip.contains(described)).toBe(true);
    expect(tip.nextElementSibling).toBeNull();
    expect(button.nextElementSibling).toBe(tip); // `.iconbtn:focus-visible + .tip`
  });

  it('a tap activates the button', () => {
    const { button, host, onClick, tip } = setup();
    fireEvent.pointerDown(host, touch);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS - 100));
    fireEvent.pointerUp(host, touch);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(tip.classList.contains('tip--open')).toBe(false);
  });

  it('a long press shows the label and does not activate the button; the label then goes away', () => {
    const { button, host, onClick, tip } = setup();
    fireEvent.pointerDown(host, touch);
    expect(tip.classList.contains('tip--open')).toBe(false);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    expect(tip.classList.contains('tip--open')).toBe(true);
    fireEvent.pointerUp(host, touch);
    fireEvent.click(button); // the click a browser sends when the finger lifts
    expect(onClick).not.toHaveBeenCalled();
    expect(tip.classList.contains('tip--open')).toBe(true);
    act(() => void vi.advanceTimersByTime(TIP_LINGER_MS));
    expect(tip.classList.contains('tip--open')).toBe(false);
    // The next tap works as usual.
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('a mouse press never opens the touch label (the mouse has hover)', () => {
    const { host, tip } = setup();
    fireEvent.pointerDown(host, { pointerType: 'mouse' });
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS * 2));
    expect(tip.classList.contains('tip--open')).toBe(false);
  });

  it('a disabled button says why on a simple tap', () => {
    const { button, host, onClick, tip } = setup({ disabled: true });
    expect(button.disabled).toBe(true);
    fireEvent.pointerDown(host, touch);
    expect(tip.classList.contains('tip--open')).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('"Continuer" announces Space and Enter', () => {
    render(<IconButton label="Continuer" hint="Ramasser le pli et poursuivre." shortcut="Espace" keys="Space Enter" icon={<ContinueIcon />} />);
    expect(screen.getByRole('button', { name: 'Continuer' }).getAttribute('aria-keyshortcuts')).toBe('Space Enter');
  });
});
