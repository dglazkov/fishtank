import {
  formatRelativeTime,
  groupMessages,
  type Message,
} from "../lib/messages";
import { Avatar } from "./Avatar";

interface MessageListProps {
  messages: Message[];
  currentUid: string | null;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onDelete: (messageId: string) => void;
}

export function MessageList({
  messages,
  currentUid,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onDelete,
}: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="messages messages--empty">
        <p className="pane__placeholder">No messages yet — say hi 👋</p>
      </div>
    );
  }

  const confirmDelete = (messageId: string) => {
    if (window.confirm("Delete this message?")) {
      onDelete(messageId);
    }
  };

  return (
    <div className="messages">
      {hasOlder && (
        <button
          className="btn btn--guest messages__load-older"
          onClick={onLoadOlder}
          disabled={loadingOlder}
        >
          {loadingOlder ? "Loading…" : "Load older messages"}
        </button>
      )}
      <ol className="messages__list">
        {groupMessages(messages).map((group) => (
          <li key={group.messages[0].id} className="msg-group">
            <div className="msg-group__gutter">
              <Avatar
                uid={group.authorId}
                displayName={group.authorName}
                size={32}
              />
            </div>
            <div className="msg-group__body">
              <div className="msg-group__meta">
                <span className="msg-group__author">{group.authorName}</span>
                <time
                  className="msg-group__time"
                  dateTime={group.messages[0].createdAt.toISOString()}
                  title={group.messages[0].createdAt.toLocaleString()}
                >
                  {formatRelativeTime(group.messages[0].createdAt)}
                </time>
              </div>
              {group.messages.map((message) => (
                <div
                  key={message.id}
                  className={`msg${message.pending ? " msg--pending" : ""}`}
                >
                  <p className="msg__text">{message.text}</p>
                  {message.authorId === currentUid && (
                    <button
                      className="msg__delete"
                      aria-label="Delete message"
                      title="Delete message"
                      onClick={() => confirmDelete(message.id)}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
