import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/lib/auth";
import { Header } from "@/components/Header";
import { Toaster } from "sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-8xl text-primary">404</h1>
        <p className="mt-2 text-muted-foreground">This page is left unsaid.</p>
        <a href="/" className="btn-primary inline-block mt-6">Go home</a>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Something slipped</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong on our end. Please try again.</p>
        <button
          onClick={() => { router.invalidate(); reset(); }}
          className="btn-primary mt-6"
        >Try again</button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Unsaid — A Safe Corner of the Internet" },
      { name: "description", content: "Unsaid is an anonymous community where students and teens share thoughts, poetry, problems and essays — and meet each other in the comments." },
      { property: "og:title", content: "Unsaid — A Safe Corner of the Internet" },
      { property: "og:description", content: "Unsaid is an anonymous community where students and teens share thoughts, poetry, problems and essays — and meet each other in the comments." },
      { property: "og:type", content: "website" },
      { name: "twitter:title", content: "Unsaid — A Safe Corner of the Internet" },
      { name: "twitter:description", content: "Unsaid is an anonymous community where students and teens share thoughts, poetry, problems and essays — and meet each other in the comments." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/c4zE3XhnPidvhAR9D03jaKq3bxS2/social-images/social-1778911941375-Gemini_Generated_Image_fqjr7rfqjr7rfqjr.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/c4zE3XhnPidvhAR9D03jaKq3bxS2/social-images/social-1778911941375-Gemini_Generated_Image_fqjr7rfqjr7rfqjr.webp" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "google-site-verification", content: "Lrvu4jD9Dki7UqTkBV_B4dMRB5oARFtKqw7mpCALYks" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Header />
        <Outlet />
        <Toaster theme="dark" position="top-center" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
}
