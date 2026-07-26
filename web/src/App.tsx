import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { AuthGate } from "./components/AuthGate";
import { ChannelPane, HomePane } from "./components/ChannelPane";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/Toast";

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AuthGate>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Shell />}>
                <Route index element={<HomePane />} />
                <Route path="c/:channelId" element={<ChannelPane />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthGate>
      </AuthProvider>
    </ToastProvider>
  );
}
