import { createFileRoute } from "@tanstack/react-router";
import { siteName, siteTagline } from "../lib/site";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <main>
      <h1>{siteName}</h1>
      <p>{siteTagline}</p>
    </main>
  );
}
