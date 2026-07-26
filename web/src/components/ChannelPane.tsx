import { useParams } from "react-router-dom";

export function ChannelPane() {
  const { channelId } = useParams();

  return (
    <div className="pane pane--channel">
      <header className="pane__header">
        <h1 className="pane__title"># {channelId}</h1>
      </header>
      <div className="pane__body">
        <p className="pane__placeholder">Messages coming soon.</p>
      </div>
    </div>
  );
}

export function HomePane() {
  return (
    <div className="pane pane--home">
      <div className="pane__body pane__body--centered">
        <p className="pane__placeholder">Pick a channel to start chatting.</p>
      </div>
    </div>
  );
}
