import { startTransition, type FormEvent } from "react";

/**
 * React resets a <form action={...}> after the action finishes, which wipes what the user typed when the
 * server returns a validation error. Submitting through onSubmit keeps the fields.
 */
export function noReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
