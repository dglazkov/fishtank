import { useState } from "react";
import { formatCount } from "./lib";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main>
      <h1>Fishbowl</h1>
      <button onClick={() => setCount((c) => c + 1)}>{formatCount(count)}</button>
    </main>
  );
}
