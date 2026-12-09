import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ToastProvider, useToast } from "./Toast";

function TriggerButton() {
  const { show } = useToast();
  return (
    <button onClick={() => show("Saved successfully", "success")}>
      Trigger
    </button>
  );
}

describe("Toast", () => {
  it("shows a toast message when show() is called", () => {
    render(
      <ToastProvider>
        <TriggerButton />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Trigger" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved successfully");
  });

  it("throws when useToast is used outside a ToastProvider", () => {
    function Unwrapped() {
      useToast();
      return null;
    }
    expect(() => render(<Unwrapped />)).toThrow(
      "useToast must be used within a ToastProvider",
    );
  });
});
