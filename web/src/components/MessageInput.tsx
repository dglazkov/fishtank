import { useState, type KeyboardEvent } from "react";
import { MESSAGE_MAX_LENGTH } from "../lib/messages";

interface MessageInputProps {
  channelName: string;
  onSend: (text: string) => void;
  disabled?: boolean;
}

export function MessageInput({ channelName, onSend, disabled }: MessageInputProps) {
  const [text, setText] = useState("");
  const trimmed = text.trim();
  const canSend =
    !disabled && trimmed.length > 0 && trimmed.length <= MESSAGE_MAX_LENGTH;

  const send = () => {
    if (!canSend) return;
    onSend(trimmed);
    setText("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter inserts a newline.
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const rows = Math.min(6, text.split("\n").length);

  return (
    <div className="composer">
      <textarea
        className="input composer__input"
        aria-label="Message"
        placeholder={`Message #${channelName}`}
        value={text}
        rows={rows}
        maxLength={MESSAGE_MAX_LENGTH}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button
        className="btn btn--google composer__send"
        type="button"
        onClick={send}
        disabled={!canSend}
      >
        Send
      </button>
    </div>
  );
}
