import express from "express";

export function createApp(): express.Express {
  const app = express();
  app.use(express.json());

  const api = express.Router();

  api.get("/healthz", (_req, res) => {
    res.json({ ok: true });
  });

  // Mounted at both / and /api: Firebase Hosting's `/api/**` rewrite (and the
  // Vite dev proxy) forward the full path including the /api prefix, while
  // direct probes (e.g. Cloud Run health checks) hit the bare path.
  app.use("/", api);
  app.use("/api", api);

  return app;
}
