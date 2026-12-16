// Six boxes for the 6-digit email code, used by the clinic login (clinic-app) and the owner login (src/app/owner-login).
// The two copies must stay byte-identical (tests/unit/otp-parity.test.mjs checks it).
//  - Typing a digit fills the box and moves on; Backspace on an empty box goes back; arrows, Home and End move.
//  - Pasting a code (even "123 456" or "Your code: 123-456") fills every box; so does the browser's one-time-code
//    autofill, which puts the whole code into the first box.
//  - onComplete runs as soon as all six boxes hold digits, so a pasted code is checked straight away.
import { forwardRef, useEffect, useImperativeHandle, useRef, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from "react";
import { OTP_LENGTH, cellsOf, fillFrom, isComplete, valueOf } from "../lib/otp";

export type OtpInputHandle = {
  /** Focuses a box: the given one, else the first empty one. */
  focus: (index?: number) => void;
};

type Props = {
  /** The working value (see valueOf in lib/otp): digits, with blanks for empty boxes. */
  value: string;
  onChange: (value: string) => void;
  /** Runs when the last empty box is filled (by typing, pasting or autofill), with the whole code. */
  onComplete?: (code: string) => void;
  /** id of the visible label of the group. */
  labelledBy: string;
  /** id of the error or hint the boxes refer to. */
  describedBy?: string;
  /** While a code is being checked: the boxes take no input but can still hold the cursor (so it can go back to box 1). */
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
};

const boxClass =
  "h-14 w-full min-w-0 rounded-2xl border-2 border-[#7d8a7f] bg-[#fffdf8] p-0 text-center font-mono text-[26px] font-bold text-[#1b3b2b] " +
  "caret-[#1b3b2b] outline-none transition-[border-color,box-shadow] focus:border-[#1b3b2b] focus:ring-4 focus:ring-[#2c6e49]/25 " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-[invalid=true]:border-[#b42318] sm:h-16 sm:text-[30px]";

export const OtpInput = forwardRef<OtpInputHandle, Props>(function OtpInput(
  { value, onChange, onComplete, labelledBy, describedBy, disabled, invalid, autoFocus },
  ref,
) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const cells = cellsOf(value);

  const focusBox = (index: number) => {
    const el = boxes.current[Math.min(Math.max(index, 0), OTP_LENGTH - 1)];
    el?.focus();
    el?.select();
  };
  const firstEmpty = () => {
    const i = cellsOf(value).findIndex((c) => !c);
    return i < 0 ? OTP_LENGTH - 1 : i;
  };

  useImperativeHandle(ref, () => ({ focus: (index?: number) => focusBox(index ?? firstEmpty()) }));

  useEffect(() => {
    if (autoFocus) focusBox(firstEmpty());
    // Only when the boxes first appear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = (next: string, focus: number) => {
    if (next !== value) {
      onChange(next);
      if (isComplete(next)) onComplete?.(next);
    }
    focusBox(focus);
  };

  const change = (i: number) => (e: ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const text = e.target.value;
    if (text === "") {
      // The digit was deleted: empty this box and stay on it.
      const next = cells.slice();
      next[i] = "";
      return commit(valueOf(next), i);
    }
    // One new digit next to the old one (the caret was not on it): keep the new one.
    let typed = text;
    if (text.length === 2 && cells[i]) typed = text[0] === cells[i] ? text[1] : text[0];
    const r = fillFrom(value, i, typed);
    commit(r.value, r.focus);
  };

  const paste = (i: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (disabled) return;
    const r = fillFrom(value, i, e.clipboardData.getData("text"));
    commit(r.value, r.focus);
  };

  const key = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled && (e.key === "Backspace" || e.key === "Delete")) {
      e.preventDefault();
    } else if (e.key === "Backspace" && !cells[i] && i > 0) {
      e.preventDefault();
      const next = cells.slice();
      next[i - 1] = "";
      commit(valueOf(next), i - 1);
    } else if (e.key === "Delete") {
      e.preventDefault();
      const next = cells.slice();
      next[i] = "";
      commit(valueOf(next), i);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusBox(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusBox(i + 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusBox(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusBox(OTP_LENGTH - 1);
    }
  };

  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={describedBy} className="grid grid-cols-6 gap-2 sm:gap-3">
      {cells.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          type="text"
          name={i === 0 ? "code" : undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          enterKeyHint={i === OTP_LENGTH - 1 ? "done" : "next"}
          aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
          aria-invalid={invalid || undefined}
          readOnly={disabled}
          aria-disabled={disabled || undefined}
          value={digit}
          onChange={change(i)}
          onPaste={paste(i)}
          onKeyDown={key(i)}
          onFocus={(e) => e.target.select()}
          className={boxClass}
        />
      ))}
    </div>
  );
});
