import { startTransition, type FormEvent } from "react";

/**
 * React resets a <form action={...}> after the action finishes, which wipes what the user typed when the
 * server returns a validation error. Submitting through onSubmit keeps the fields.
 */
export function noReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Keep the clicked button's name/value (e.g. "approve") like a normal submit does.
    const by = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget, by && by.name ? by : undefined);
    startTransition(() => action(fd));
  };
}
