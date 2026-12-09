import { type ButtonHTMLAttributes, forwardRef } from "react";

type Variant = "primary" | "outline" | "text";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-display text-[15px] font-bold " +
  "transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed " +
  "outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-[var(--color-surf)]";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white hover:brightness-110 active:brightness-95",
  outline: "border-[1.5px] border-primary text-primary hover:bg-primary-bg",
  text: "text-primary hover:bg-primary-bg",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", className = "", ...props }, ref) => (
    <button
      ref={ref}
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    />
  ),
);
Button.displayName = "Button";
