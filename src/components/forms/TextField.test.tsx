import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TextField } from "./TextField";

describe("TextField", () => {
  it("associates the label with the input", () => {
    render(<TextField label="Email" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("calls onChange as the user types", () => {
    const onChange = vi.fn();
    render(<TextField label="Email" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "a@b.com" },
    });
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("shows an error message when given one", () => {
    render(
      <TextField label="Email" value="" onChange={() => {}} error="Required" />,
    );
    expect(screen.getByText("Required")).toBeInTheDocument();
  });
});
