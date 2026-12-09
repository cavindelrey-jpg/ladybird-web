import { type InputHTMLAttributes, forwardRef } from "react";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, error, id, className = "", ...props }, ref) => {
    const inputId = id ?? label.toLowerCase().replace(/\s+/g, "-");
    return (
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={inputId}
          className="font-body text-[13px] font-semibold text-txt-2"
        >
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          className={`rounded-xl border bg-surf-3 px-3.5 py-3.5 font-body text-[15px] text-txt outline-none
            transition-colors focus:border-primary
            ${error ? "border-red" : "border-border"} ${className}`}
          {...props}
        />
        {error && (
          <span className="font-body text-[13px] text-red">{error}</span>
        )}
      </div>
    );
  },
);
TextField.displayName = "TextField";
