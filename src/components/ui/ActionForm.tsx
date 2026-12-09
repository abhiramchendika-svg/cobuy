"use client";

import { createContext, useContext, useTransition, type ComponentProps } from "react";

const PendingContext = createContext<boolean | null>(null);

/** True while the surrounding ActionForm is submitting; null outside one. */
export function useActionFormPending() {
  return useContext(PendingContext);
}

/**
 * A form for server actions that keeps what the person typed when the server returns a
 * validation error. (React resets uncontrolled fields after a plain `action` submission.)
 * Without JavaScript the `action` attribute still submits the form normally.
 */
export function ActionForm({
  action,
  children,
  ...rest
}: { action: (formData: FormData) => void } & Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  const [pending, startTransition] = useTransition();
  return (
    <PendingContext.Provider value={pending}>
      <form
        {...rest}
        action={action}
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
          const data = new FormData(e.currentTarget, submitter);
          startTransition(() => action(data));
        }}
      >
        {children}
      </form>
    </PendingContext.Provider>
  );
}
