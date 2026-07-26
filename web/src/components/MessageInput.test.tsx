import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { MESSAGE_MAX_LENGTH } from "../lib/messages";
import { MessageInput } from "./MessageInput";

afterEach(cleanup);

function renderInput(onSend = vi.fn()) {
  render(<MessageInput channelName="general" onSend={onSend} />);
  return { onSend, box: screen.getByLabelText("Message") as HTMLTextAreaElement };
}

test("Enter sends the trimmed message and clears the box", () => {
  const { onSend, box } = renderInput();
  fireEvent.change(box, { target: { value: "  hello  " } });
  fireEvent.keyDown(box, { key: "Enter" });

  expect(onSend).toHaveBeenCalledTimes(1);
  expect(onSend).toHaveBeenCalledWith("hello");
  expect(box.value).toBe("");
});

test("Shift+Enter does not send", () => {
  const { onSend, box } = renderInput();
  fireEvent.change(box, { target: { value: "hello" } });
  fireEvent.keyDown(box, { key: "Enter", shiftKey: true });

  expect(onSend).not.toHaveBeenCalled();
  expect(box.value).toBe("hello");
});

test("empty or whitespace-only input cannot be sent", () => {
  const { onSend, box } = renderInput();
  const send = screen.getByText("Send") as HTMLButtonElement;

  expect(send.disabled).toBe(true);
  fireEvent.keyDown(box, { key: "Enter" });

  fireEvent.change(box, { target: { value: "   " } });
  expect(send.disabled).toBe(true);
  fireEvent.keyDown(box, { key: "Enter" });
  fireEvent.click(send);

  expect(onSend).not.toHaveBeenCalled();
});

test("send button sends the message", () => {
  const { onSend, box } = renderInput();
  fireEvent.change(box, { target: { value: "hi there" } });
  fireEvent.click(screen.getByText("Send"));

  expect(onSend).toHaveBeenCalledTimes(1);
  expect(onSend).toHaveBeenCalledWith("hi there");
  expect(box.value).toBe("");
});

test("textarea enforces the 2000-char max", () => {
  const { box } = renderInput();
  expect(box.maxLength).toBe(MESSAGE_MAX_LENGTH);
});

test("disabled input cannot send", () => {
  const onSend = vi.fn();
  render(<MessageInput channelName="general" onSend={onSend} disabled />);
  const box = screen.getByLabelText("Message") as HTMLTextAreaElement;

  expect(box.disabled).toBe(true);
  expect((screen.getByText("Send") as HTMLButtonElement).disabled).toBe(true);
});
