import { type ReactNode, StrictMode } from "react";
import { ConfirmProvider } from "./ui/Confirm";

// What stands around the router of the editor entry. The landing page is rendered at build time
// under the same component (prerender.tsx), so what the browser takes over is what it would render.
export function EditorRoot({ children }: { readonly children: ReactNode }) {
  return (
    <StrictMode>
      <ConfirmProvider>{children}</ConfirmProvider>
    </StrictMode>
  );
}
