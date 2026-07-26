import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/context";
import { createChannel } from "../lib/api";

interface NewChannelFormProps {
  /** Called after successfully navigating to the new channel (e.g. to close a mobile sidebar). */
  onCreated?: () => void;
}

export function NewChannelForm({ onCreated }: NewChannelFormProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button className="sidebar__new" onClick={() => setOpen(true)}>
        + New channel
      </button>
    );
  }

  const close = () => {
    setOpen(false);
    setName("");
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || busy) return;
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setError("Please enter a channel name.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await createChannel(trimmed, () => user.getIdToken());
    setBusy(false);
    if (result.ok) {
      close();
      navigate(`/c/${result.id}`);
      onCreated?.();
    } else {
      setError(result.error);
    }
  };

  return (
    <form className="new-channel" onSubmit={(e) => void submit(e)}>
      <input
        className="input new-channel__input"
        aria-label="Channel name"
        placeholder="channel name"
        value={name}
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <div className="new-channel__actions">
        <button className="btn btn--google new-channel__create" type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={close}>
          Cancel
        </button>
      </div>
      {error && (
        <p className="new-channel__error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
